import { useRef, useState } from 'react';
import { ChatComposer } from './components/chat/ChatComposer';
import { ChatMessage } from './components/chat/ChatMessage';
import {
  getConfigurationsFromIntegrationContext,
  mergeConfigurationsIntoIntegrationContext,
  respondToConversation,
  updateIntegrationContext,
} from './services/mockAgentService';
import type {
  AgentContext,
  ChatMessage as ChatMessageData,
  ConversationTurn,
  IntegrationContext,
  IntegrationConfigurationState,
} from './types/AgentTypes';
import type {
  ComponentFormValues,
  ComponentId,
  ComponentLifecycleStatus,
} from './types/ComponentTypes';

const welcomeMessage: ChatMessageData = {
  id: 'welcome',
  role: 'assistant',
  content: 'Hi! Tell me what you’d like to connect, and I’ll help configure the right components.',
};

const suggestions = [
  'Retrieve GitHub issues and save them in Google Sheets',
  'Set up a GitHub connection',
  'Choose a spreadsheet destination',
];

function emptyIntegrationContext(): IntegrationContext {
  return { github: {}, googleSheets: {} };
}

function requiredValue(values: ComponentFormValues, field: string) {
  const value = values[field]?.trim();
  if (!value) throw new Error(`The submitted form is missing ${field}.`);
  return value;
}

function isIssueState(value: string): value is 'open' | 'closed' | 'all' {
  return value === 'open' || value === 'closed' || value === 'all';
}

function saveConfiguration(
  current: IntegrationConfigurationState,
  componentId: ComponentId,
  values: ComponentFormValues,
): IntegrationConfigurationState {
  switch (componentId) {
    case 'github-connection':
      if (values.authMethod !== 'personal-access-token') {
        throw new Error('Choose the supported GitHub personal access token method.');
      }
      return {
        ...current,
        github: {
          ...current.github,
          connection: {
            connectionName: requiredValue(values, 'connectionName'),
            account: requiredValue(values, 'account'),
            authMethod: requiredValue(values, 'authMethod'),
            token: requiredValue(values, 'token'),
          },
        },
      };
    case 'github-issues': {
      const state = requiredValue(values, 'state');
      const limit = Number(requiredValue(values, 'limit'));
      if (!isIssueState(state)) {
        throw new Error('Choose a valid GitHub issue state.');
      }
      if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
        throw new Error('The issue limit must be a whole number from 1 to 1,000.');
      }
      return {
        ...current,
        github: {
          ...current.github,
          issues: {
            repository: requiredValue(values, 'repository'),
            state,
            labels: values.labels?.trim() ?? '',
            assignee: values.assignee?.trim() ?? '',
            limit,
          },
        },
      };
    }
    case 'google-sheets-connection': {
      const email = requiredValue(values, 'email');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error('Enter a valid Google account email address.');
      }
      if (!['oauth', 'service-account'].includes(values.authMethod)) {
        throw new Error('Choose a supported Google authentication method.');
      }
      if (values.status !== 'connected') {
        throw new Error('Submit the mock Google connection form before continuing.');
      }
      return {
        ...current,
        googleSheets: {
          ...current.googleSheets,
          connection: {
            connectionName: requiredValue(values, 'connectionName'),
            email,
            authMethod: requiredValue(values, 'authMethod'),
            status: 'mock-connected',
          },
        },
      };
    }
    case 'sheets-destination': {
      const range = values.range?.trim() ?? '';
      if (range && !/^[A-Za-z]{1,3}\d+(?::[A-Za-z]{1,3}\d+)?$/.test(range)) {
        throw new Error('Use a valid destination range, such as A1 or A1:D100.');
      }
      const writeMode = requiredValue(values, 'writeMode');
      if (writeMode !== 'append' && writeMode !== 'update') {
        throw new Error('Choose whether to append or update rows.');
      }
      return {
        ...current,
        googleSheets: {
          ...current.googleSheets,
          destination: {
            spreadsheet: requiredValue(values, 'spreadsheet'),
            worksheet: requiredValue(values, 'worksheet'),
            range,
            writeMode,
          },
        },
      };
    }
  }
}

function toConversationHistory(messages: ChatMessageData[]): ConversationTurn[] {
  return messages.map(({ role, content }) => ({ role, content }));
}

function getPendingComponents(messages: ChatMessageData[]): ComponentId[] {
  return [...new Set(messages.flatMap((message) => (
    message.component && message.componentStatus !== 'completed' ? [message.component.componentId] : []
  )))];
}

function createMessageId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export default function App() {
  const [messages, setMessages] = useState<ChatMessageData[]>([welcomeMessage]);
  const [integrationContext, setIntegrationContext] = useState<IntegrationContext>(emptyIntegrationContext);
  const [isLoading, setIsLoading] = useState(false);
  const [agentError, setAgentError] = useState('');
  const submissionInFlightRef = useRef(false);
  const messageEndRef = useRef<HTMLDivElement>(null);
  const configurations = getConfigurationsFromIntegrationContext(integrationContext);

  function scrollToLatestMessage() {
    requestAnimationFrame(() => messageEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }));
  }

  async function askAgent(context: AgentContext, currentMessages: ChatMessageData[]) {
    setIsLoading(true);
    setAgentError('');
    try {
      const response = await respondToConversation(context);
      const existingForm = response.component && [...currentMessages].reverse().find((message) => (
        message.component?.componentId === response.component?.componentId
      ));
      const messagesWithUpdatedForm = existingForm
        ? currentMessages.map((message) => (
          message.id === existingForm.id
            ? {
              ...message,
              component: response.component,
              componentStatus: response.componentStatus ?? message.componentStatus,
            }
            : message
        ))
        : currentMessages;
      setMessages([
        ...messagesWithUpdatedForm,
        {
          id: createMessageId(),
          role: 'assistant',
          content: response.message,
          component: existingForm ? undefined : response.component,
          componentStatus: response.component && !existingForm
            ? response.componentStatus ?? 'requested'
            : undefined,
          conversationComplete: response.conversationComplete,
        },
      ]);
    } catch (error) {
      setAgentError(error instanceof Error ? error.message : 'The mock agent could not respond. Please try again.');
    } finally {
      setIsLoading(false);
      scrollToLatestMessage();
    }
  }

  function sendMessage(text: string) {
    if (isLoading) return;
    const nextIntegrationContext = updateIntegrationContext(integrationContext, text);
    const nextConfigurations = getConfigurationsFromIntegrationContext(nextIntegrationContext);
    setIntegrationContext(nextIntegrationContext);
    const userMessage: ChatMessageData = {
      id: createMessageId(),
      role: 'user',
      content: text,
    };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    void askAgent({
      history: toConversationHistory(nextMessages),
      configurations: nextConfigurations,
      integrationContext: nextIntegrationContext,
      pendingComponents: getPendingComponents(nextMessages),
    }, nextMessages);
    scrollToLatestMessage();
  }

  function submitComponent(messageId: string, componentId: ComponentId, values: ComponentFormValues) {
    if (submissionInFlightRef.current) {
      setAgentError('That form submission is already being processed.');
      return;
    }
    if (isLoading) {
      setAgentError('Please wait for the assistant to finish before submitting the form.');
      return;
    }
    const submittedMessage = messages.find((message) => message.id === messageId);
    if (
      !submittedMessage?.component
      || submittedMessage.component.componentId !== componentId
      || submittedMessage.componentStatus === 'completed'
    ) {
      setAgentError('This form is no longer active. Reopen it before submitting changes.');
      return;
    }
    submissionInFlightRef.current = true;
    let nextConfigurations: IntegrationConfigurationState;
    try {
      nextConfigurations = saveConfiguration(configurations, componentId, values);
    } catch (error) {
      submissionInFlightRef.current = false;
      setAgentError(error instanceof Error ? error.message : 'The submitted configuration is incomplete.');
      return;
    }
    const nextIntegrationContext = mergeConfigurationsIntoIntegrationContext(integrationContext, nextConfigurations);
    const nextMessages = messages.map((message) => (
      message.id === messageId ? { ...message, componentStatus: 'completed' as const } : message
    ));
    setMessages(nextMessages);
    setIntegrationContext(nextIntegrationContext);
    void askAgent({
      history: toConversationHistory(nextMessages),
      configurations: nextConfigurations,
      integrationContext: nextIntegrationContext,
      pendingComponents: getPendingComponents(nextMessages),
      latestSubmission: { componentId, values },
    }, nextMessages).finally(() => {
      submissionInFlightRef.current = false;
    });
    scrollToLatestMessage();
  }

  function updateComponentStatus(messageId: string, status: ComponentLifecycleStatus) {
    setMessages((currentMessages) => currentMessages.map((message) => (
      message.id === messageId && message.componentStatus === 'requested'
        ? { ...message, componentStatus: status }
        : message
    )));
  }

  function startNewConversation() {
    if (isLoading) return;
    setMessages([welcomeMessage]);
    setIntegrationContext(emptyIntegrationContext());
    setAgentError('');
  }

  function editComponent(componentId: ComponentId) {
    const editPrompts: Record<ComponentId, string> = {
      'github-connection': 'Edit the GitHub connection settings.',
      'github-issues': 'Edit the GitHub issue filters.',
      'google-sheets-connection': 'Edit the Google Sheets connection.',
      'sheets-destination': 'Edit the Sheets destination.',
    };
    sendMessage(editPrompts[componentId]);
  }

  const showSuggestions = messages.length === 1;

  return (
    <div className="conversation-app">
      <aside className="conversation-sidebar">
        <a className="brand" href="#" aria-label="Demo home">
          <span className="brand-mark"><span /><span /><span /></span>
          <span>Demo<span className="brand-dot">.</span></span>
        </a>
        <button className="new-chat-button" type="button" onClick={startNewConversation} disabled={isLoading}>
          <span>＋</span> New conversation
        </button>
        <div className="sidebar-section-label">WORKSPACE</div>
        <div className="sidebar-workspace">
          <span className="workspace-icon">W</span>
          <span><strong>Integration assistant</strong><small>WSO2 Project 743</small></span>
        </div>
        <div className="sidebar-spacer" />
        <div className="agent-mode-card">
          <span className="mode-indicator" />
          <div><strong>Local mock agent</strong><span>LLM not configured</span></div>
        </div>
        <div className="profile">
          <span className="avatar">L</span>
          <span className="profile-copy"><strong>Local preview</strong><small>Demo workspace</small></span>
          <span className="more-button" aria-hidden="true">···</span>
        </div>
      </aside>

      <main className="conversation-main">
        <header className="conversation-topbar">
          <div><span className="topbar-title">Integration assistant</span><span className="topbar-divider">/</span><span className="topbar-subtitle">New conversation</span></div>
          <div className="agent-status"><span /> Rule-based mock <span className="status-caret" aria-hidden="true">⌄</span></div>
        </header>

        <section className="conversation-stage" aria-label="Conversation">
          <div className="chat-scroll-area">
            <div className="chat-thread">
              <div className="thread-date">TODAY</div>
              {messages.map((message) => (
                <ChatMessage
                  key={message.id}
                  message={message}
                  onFormSubmit={submitComponent}
                  onComponentStatusChange={updateComponentStatus}
                  onEditComponent={editComponent}
                />
              ))}
              {isLoading && (
                <div className="typing-indicator" role="status" aria-label="Assistant is thinking">
                  <span className="message-avatar agent-avatar"><span className="agent-glyph">✳</span></span>
                  <div className="typing-content"><strong>Demo assistant</strong><span className="typing-dots"><i /><i /><i /></span></div>
                </div>
              )}
              {agentError && <div className="chat-error" role="alert">{agentError}</div>}
              <div ref={messageEndRef} />
            </div>
          </div>

          <div className="composer-area">
            {showSuggestions && (
              <div className="suggestion-list" aria-label="Example requests">
                {suggestions.map((suggestion) => (
                  <button type="button" key={suggestion} onClick={() => sendMessage(suggestion)}>
                    <span aria-hidden="true">↗</span>{suggestion}
                  </button>
                ))}
              </div>
            )}
            <ChatComposer disabled={isLoading} onSend={sendMessage} />
            <p className="composer-disclaimer">
              Local mock only. No AI model, API, OAuth flow, or integration is contacted.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
