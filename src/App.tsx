import { useRef, useState } from 'react';
import { ChatComposer } from './components/chat/ChatComposer';
import { ChatMessage } from './components/chat/ChatMessage';
import { respondToConversation } from './services/mockAgentService';
import type { AgentContext, ChatMessage as ChatMessageData, ConversationTurn } from './types/AgentTypes';
import type { ComponentFormValues, ComponentId } from './types/ComponentTypes';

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

function toConversationHistory(messages: ChatMessageData[]): ConversationTurn[] {
  return messages.map(({ role, content }) => ({ role, content }));
}

function getPendingComponents(messages: ChatMessageData[]): ComponentId[] {
  return messages.flatMap((message) => (
    message.component && message.componentStatus !== 'submitted' ? [message.component.componentId] : []
  ));
}

function createMessageId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export default function App() {
  const [messages, setMessages] = useState<ChatMessageData[]>([welcomeMessage]);
  const [configurations, setConfigurations] = useState<Partial<Record<ComponentId, ComponentFormValues>>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [agentError, setAgentError] = useState('');
  const messageEndRef = useRef<HTMLDivElement>(null);

  function scrollToLatestMessage() {
    requestAnimationFrame(() => messageEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }));
  }

  async function askAgent(context: AgentContext, currentMessages: ChatMessageData[]) {
    setIsLoading(true);
    setAgentError('');
    try {
      const response = await respondToConversation(context);
      setMessages([
        ...currentMessages,
        {
          id: createMessageId(),
          role: 'assistant',
          content: response.message,
          component: response.component,
          componentStatus: response.component ? 'pending' : undefined,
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
    const userMessage: ChatMessageData = {
      id: createMessageId(),
      role: 'user',
      content: text,
    };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    void askAgent({
      history: toConversationHistory(nextMessages),
      configurations,
      pendingComponents: getPendingComponents(nextMessages),
    }, nextMessages);
    scrollToLatestMessage();
  }

  function submitComponent(messageId: string, componentId: ComponentId, values: ComponentFormValues) {
    if (isLoading) return;
    const nextMessages = messages.map((message) => (
      message.id === messageId ? { ...message, componentStatus: 'submitted' as const } : message
    ));
    const nextConfigurations = { ...configurations, [componentId]: values };
    setMessages(nextMessages);
    setConfigurations(nextConfigurations);
    void askAgent({
      history: toConversationHistory(nextMessages),
      configurations: nextConfigurations,
      pendingComponents: getPendingComponents(nextMessages),
      latestSubmission: { componentId, values },
    }, nextMessages);
    scrollToLatestMessage();
  }

  function startNewConversation() {
    if (isLoading) return;
    setMessages([welcomeMessage]);
    setConfigurations({});
    setAgentError('');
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
                <ChatMessage key={message.id} message={message} onFormSubmit={submitComponent} />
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
