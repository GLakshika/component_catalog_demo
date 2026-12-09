import { useRef, useState } from 'react';
import { ChatComposer } from './components/chat/ChatComposer';
import { ChatMessage } from './components/chat/ChatMessage';
import { WorkflowProgress } from './components/workflow/WorkflowProgress';
import { githubIssueSourceFields } from './data/mockData';
import { requestAgent } from './services/agentApiClient';
import { saveComponentConfiguration } from './services/configurationSubmission';
import {
  getConfigurationsFromIntegrationContext,
  mergeConfigurationsIntoIntegrationContext,
} from './services/integrationContext';
import { submitConfigurationWithWorkflowExecutionState } from './services/workflowExecutionState';
import {
  getWorkflowExecutionData,
  getWorkflowSimulationValidationErrors,
  runWorkflowSimulation,
} from './services/workflowSimulation';
import type {
  AgentContext,
  AgentRequest,
  ChatMessage as ChatMessageData,
  ConversationTurn,
  IntegrationContext,
  IntegrationConfigurationState,
  IntegrationWorkflowState,
} from './types/AgentTypes';
import type {
  ComponentFormValues,
  ComponentId,
  ComponentLifecycleStatus,
  WorkflowSimulationResult,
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

const editPrompts: Record<ComponentId, string> = {
  'github-connection': 'Edit the GitHub connection settings.',
  'github-issues': 'Edit the GitHub issue filters.',
  'google-sheets-connection': 'Edit the Google Sheets connection.',
  'sheets-destination': 'Edit the Sheets destination.',
  'sheets-field-mapping': 'Edit the Google Sheets field mappings.',
  'workflow-review': 'Edit the workflow review.',
  'workflow-execution': 'Run the simulation again.',
};

function emptyIntegrationContext(): IntegrationContext {
  return { github: {}, googleSheets: {} };
}

function summarizeConfigurationChanges(
  previous: IntegrationConfigurationState,
  next: IntegrationConfigurationState,
  componentId: ComponentId,
): string | undefined {
  const changes: string[] = [];
  if (componentId === 'github-connection') {
    const before = previous.github.connection;
    const after = next.github.connection;
    if (!before || !after) return undefined;
    if (before.connectionName !== after.connectionName) changes.push(`connection name: ${after.connectionName}`);
    if (before.account !== after.account) changes.push(`GitHub account: ${after.account}`);
    if (before.authMethod !== after.authMethod) changes.push(`authentication method: ${after.authMethod}`);
    if (before.token !== after.token) changes.push('personal access token updated');
  } else if (componentId === 'github-issues') {
    const before = previous.github.issues;
    const after = next.github.issues;
    if (!before || !after) return undefined;
    if (before.repository !== after.repository) changes.push(`repository: ${after.repository}`);
    if (before.state !== after.state) changes.push(`issue state: ${after.state}`);
    if (before.labels !== after.labels) changes.push(`labels: ${after.labels || 'removed'}`);
    if (before.assignee !== after.assignee) changes.push(`assignee: ${after.assignee || 'any assignee'}`);
    if (before.limit !== after.limit) changes.push(`maximum issues: ${after.limit}`);
  } else if (componentId === 'sheets-destination') {
    const before = previous.googleSheets.destination;
    const after = next.googleSheets.destination;
    if (!before || !after) return undefined;
    if (before.spreadsheet !== after.spreadsheet) changes.push(`spreadsheet: ${after.spreadsheet}`);
    if (before.worksheet !== after.worksheet) changes.push(`worksheet: ${after.worksheet}`);
    if (before.range !== after.range) changes.push(`range: ${after.range || 'default'}`);
    if (before.writeMode !== after.writeMode) changes.push(`write behavior: ${after.writeMode}`);
  } else if (componentId === 'google-sheets-connection') {
    const before = previous.googleSheets.connection;
    const after = next.googleSheets.connection;
    if (!before || !after) return undefined;
    if (before.connectionName !== after.connectionName) changes.push(`connection name: ${after.connectionName}`);
    if (before.email !== after.email) changes.push(`Google account: ${after.email}`);
    if (before.authMethod !== after.authMethod) changes.push(`authentication method: ${after.authMethod}`);
    if (before.spreadsheet !== after.spreadsheet) changes.push(`spreadsheet: ${after.spreadsheet}`);
    if (before.worksheet !== after.worksheet) changes.push(`worksheet: ${after.worksheet}`);
  } else if (componentId === 'sheets-field-mapping') {
    const before = previous.googleSheets.fieldMapping?.mappings ?? [];
    const after = next.googleSheets.fieldMapping?.mappings ?? [];
    const sourceFields = new Set([...before, ...after].map((mapping) => mapping.sourceField));
    sourceFields.forEach((sourceField) => {
      const oldColumn = before.find((mapping) => mapping.sourceField === sourceField)?.destinationColumn;
      const newColumn = after.find((mapping) => mapping.sourceField === sourceField)?.destinationColumn;
      if (oldColumn !== newColumn) {
        const label = githubIssueSourceFields.find((field) => field.value === sourceField)?.label
          ?? sourceField;
        changes.push(`${label}: ${newColumn ?? 'mapping removed'}`);
      }
    });
  }
  if (changes.length === 0) return `Updated ${componentId.replace(/-/g, ' ')}; no field values changed.`;
  return `Updated ${componentId.replace(/-/g, ' ')}: ${changes.join('; ')}.`;
}

function toConversationHistory(messages: ChatMessageData[]): ConversationTurn[] {
  return messages.map(({ role, content }) => ({ role, content }));
}

function getPendingComponents(messages: ChatMessageData[]): ComponentId[] {
  return [...new Set(messages.flatMap((message) => (
    message.component && message.componentStatus !== 'completed' ? [message.component.componentId] : []
  )))];
}

function getComponentStatuses(messages: ChatMessageData[]): Partial<Record<ComponentId, ComponentLifecycleStatus>> {
  const statuses: Partial<Record<ComponentId, ComponentLifecycleStatus>> = {};
  messages.forEach((message) => {
    if (message.component) {
      statuses[message.component.componentId] = message.componentStatus ?? 'pending';
    }
  });
  return statuses;
}

function createAgentContext(
  messages: ChatMessageData[],
  integrationContext: IntegrationContext,
  latestSubmission?: AgentContext['latestSubmission'],
): AgentRequest {
  return {
    history: toConversationHistory(messages),
    configurations: getConfigurationsFromIntegrationContext(integrationContext),
    integrationContext,
    pendingComponents: getPendingComponents(messages),
    componentStatuses: getComponentStatuses(messages),
    ...(latestSubmission ? { latestSubmission } : {}),
  };
}

function createMessageId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export default function App() {
  const [messages, setMessages] = useState<ChatMessageData[]>([welcomeMessage]);
  const [integrationContext, setIntegrationContext] = useState<IntegrationContext>(emptyIntegrationContext);
  const [workflowState, setWorkflowState] = useState<IntegrationWorkflowState>({ steps: [], complete: false });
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
      const response = await requestAgent(context);
      if (response.conversationState) setIntegrationContext(response.conversationState);
      if (response.workflow) setWorkflowState(response.workflow);
      const executionStep = response.workflow?.steps.find((step) => step.componentId === 'workflow-execution');
      const executionData = response.conversationState
        ? getWorkflowExecutionData(
          getConfigurationsFromIntegrationContext(response.conversationState),
          response.conversationState.workflowReady ?? false,
          response.conversationState.workflowExecution,
        )
        : undefined;
      const messagesWithSyncedExecution = currentMessages.map((message) => (
        message.component?.componentId === 'workflow-execution' && executionData
          ? {
            ...message,
            componentStatus: executionStep?.status ?? 'needs_update',
            component: {
              ...message.component,
              props: { ...message.component.props, workflowExecution: executionData },
            },
          }
          : message
      ));
      const existingForm = response.component && [...currentMessages].reverse().find((message) => (
        message.component?.componentId === response.component?.componentId
      ));
      const messagesWithUpdatedForm = existingForm
        ? messagesWithSyncedExecution.map((message) => (
          message.id === existingForm.id
            ? {
              ...message,
              component: response.component,
              componentStatus: response.componentStatus ?? message.componentStatus,
            }
            : message
        ))
        : messagesWithSyncedExecution;
      setMessages([
        ...messagesWithUpdatedForm,
        {
          id: createMessageId(),
          role: 'assistant',
          content: response.message,
          component: existingForm ? undefined : response.component,
          componentStatus: response.component && !existingForm
            ? response.componentStatus ?? 'pending'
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

  function sendMessage(text: string, messageBase: ChatMessageData[] = messages) {
    if (isLoading) return;
    const userMessage: ChatMessageData = {
      id: createMessageId(),
      role: 'user',
      content: text,
    };
    const nextMessages = [...messageBase, userMessage];
    setMessages(nextMessages);
    void askAgent(createAgentContext(nextMessages, integrationContext), nextMessages);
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
      || (submittedMessage.componentStatus === 'completed' && componentId !== 'workflow-execution')
    ) {
      setAgentError('This form is no longer active. Reopen it before submitting changes.');
      return;
    }
    if (componentId === 'workflow-execution') {
      if (values.runSimulation !== 'true') {
        setAgentError('Choose Run Simulation to start the local preview.');
        return;
      }
      const validationErrors = getWorkflowSimulationValidationErrors(
        configurations,
        integrationContext.workflowReady ?? false,
      );
      if (validationErrors.length > 0) {
        setAgentError(validationErrors.join(' '));
        return;
      }

      let result: WorkflowSimulationResult;
      try {
        result = runWorkflowSimulation(configurations, integrationContext.workflowReady ?? false);
      } catch (error) {
        setAgentError(error instanceof Error ? error.message : 'The workflow simulation could not run.');
        return;
      }

      submissionInFlightRef.current = true;
      const nextIntegrationContext = { ...integrationContext, workflowExecution: result };
      const nextMessages = messages.map((message) => (
        message.id === messageId && message.component
          ? {
            ...message,
            componentStatus: 'completed' as const,
            component: {
              ...message.component,
              props: {
                ...message.component.props,
                workflowExecution: getWorkflowExecutionData(
                  configurations,
                  nextIntegrationContext.workflowReady ?? false,
                  result,
                ),
              },
            },
          }
          : message
      ));
      setMessages(nextMessages);
      setIntegrationContext(nextIntegrationContext);
      void askAgent(
        createAgentContext(nextMessages, nextIntegrationContext, { componentId, values }),
        nextMessages,
      ).finally(() => {
        submissionInFlightRef.current = false;
      });
      scrollToLatestMessage();
      return;
    }
    if (componentId === 'workflow-review') {
      const requiredSteps = workflowState.steps.filter((step) => (
        step.componentId !== 'workflow-review' && step.componentId !== 'workflow-execution'
      ));
      if (requiredSteps.length === 0 || requiredSteps.some((step) => step.status !== 'completed')) {
        setAgentError('Complete and validate every required configuration step before confirming.');
        return;
      }
    }
    submissionInFlightRef.current = true;
    let agentRequest: Promise<void>;
    try {
      agentRequest = submitConfigurationWithWorkflowExecutionState(
        messages.map((message) => (
          message.id === messageId ? { ...message, componentStatus: 'completed' as const } : message
        )),
        () => {
          const nextConfigurations = saveComponentConfiguration(configurations, componentId, values);
          const nextIntegrationContext = mergeConfigurationsIntoIntegrationContext(
            integrationContext,
            nextConfigurations,
            componentId,
          );
          return {
            configurations: nextConfigurations,
            workflowReady: nextIntegrationContext.workflowReady ?? false,
            invalidateExecution: componentId !== 'workflow-review',
            context: nextIntegrationContext,
            summary: summarizeConfigurationChanges(configurations, nextConfigurations, componentId),
          };
        },
        (nextMessages, state) => {
          setMessages(nextMessages);
          setIntegrationContext(state.context);
        },
        (nextMessages, state) => askAgent(
          createAgentContext(nextMessages, state.context, {
            componentId,
            values,
            ...(state.summary ? { summary: state.summary } : {}),
          }),
          nextMessages,
        ),
      );
    } catch (error) {
      submissionInFlightRef.current = false;
      setAgentError(error instanceof Error ? error.message : 'The submitted configuration is incomplete.');
      return;
    }
    void agentRequest.finally(() => {
      submissionInFlightRef.current = false;
    });
    scrollToLatestMessage();
  }

  function updateComponentStatus(messageId: string, status: ComponentLifecycleStatus) {
    const componentId = messages.find((message) => (
      message.id === messageId && message.componentStatus === 'pending'
    ))?.component?.componentId;
    if (componentId) {
      setWorkflowState((currentWorkflow) => ({
        ...currentWorkflow,
        steps: currentWorkflow.steps.map((step) => (
          step.componentId === componentId ? { ...step, status } : step
        )),
      }));
    }
    setMessages((currentMessages) => currentMessages.map((message) => (
      message.id === messageId && message.componentStatus === 'pending'
        ? { ...message, componentStatus: status }
        : message
    )));
  }

  function startNewConversation() {
    if (isLoading) return;
    setMessages([welcomeMessage]);
    setIntegrationContext(emptyIntegrationContext());
    setWorkflowState({ steps: [], complete: false });
    setAgentError('');
  }

  function editComponent(componentId: ComponentId) {
    sendMessage(editPrompts[componentId]);
  }

  function editReviewSection(messageId: string, componentId: ComponentId) {
    if (isLoading) return;
    const messagesWithReviewClosed = messages.map((message) => (
      message.id === messageId && message.component?.componentId === 'workflow-review'
        ? { ...message, componentStatus: 'completed' as const }
        : message
    ));
    setMessages(messagesWithReviewClosed);
    sendMessage(editPrompts[componentId], messagesWithReviewClosed);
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
          <span><strong>Integration assistant</strong></span>
        </div>
        <div className="sidebar-spacer" />
        <div className="agent-mode-card">
          <span className="mode-indicator" />
          <div><strong>MOCK AGENT</strong><span>Local rules-based provider</span></div>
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
          <div className="agent-status"><span /> MOCK AGENT <span className="status-caret" aria-hidden="true">⌄</span></div>
        </header>

        <section className="conversation-stage" aria-label="Conversation">
          <div className="chat-scroll-area">
            <div className="chat-thread">
              <div className="thread-date">TODAY</div>
              <WorkflowProgress workflow={workflowState} />
              {messages.map((message) => (
                <ChatMessage
                  key={message.id}
                  message={message}
                  onFormSubmit={submitComponent}
                  onComponentStatusChange={updateComponentStatus}
                  onEditComponent={editComponent}
                  onEditReviewSection={editReviewSection}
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
