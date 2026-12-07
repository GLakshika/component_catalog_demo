import type { ChatMessage as ChatMessageData } from '../../types/AgentTypes';
import type { ComponentFormValues } from '../../types/ComponentTypes';
import { DynamicComponentRenderer } from '../catalog/DynamicComponentRenderer';

interface ChatMessageProps {
  message: ChatMessageData;
  onFormSubmit: (messageId: string, componentId: NonNullable<ChatMessageData['component']>['componentId'], values: ComponentFormValues) => void;
}

export function ChatMessage({ message, onFormSubmit }: ChatMessageProps) {
  const isAssistant = message.role === 'assistant';

  return (
    <article className={`chat-message ${message.role}`}>
      <div className={`message-avatar ${isAssistant ? 'agent-avatar' : 'user-avatar'}`} aria-hidden="true">
        {isAssistant ? <span className="agent-glyph">✳</span> : 'L'}
      </div>
      <div className="message-content">
        <div className="message-byline">
          <strong>{isAssistant ? 'Relay assistant' : 'You'}</strong>
          {isAssistant && <span className="mock-tag">MOCK AGENT</span>}
        </div>
        <p className="message-text">{message.content}</p>
        {message.conversationComplete && (
          <div className="completion-note"><span>✓</span> Configuration complete · preview only</div>
        )}
        {message.component && message.componentStatus !== 'submitted' && (
          <DynamicComponentRenderer
            key={`${message.id}-${JSON.stringify(message.component.props ?? {})}`}
            request={message.component}
            onSubmit={(componentId, values) => onFormSubmit(message.id, componentId, values)}
          />
        )}
        {message.component && message.componentStatus === 'submitted' && (
          <div className="submitted-component"><span>✓</span> {message.component.componentId.replace(/-/g, ' ')} submitted</div>
        )}
      </div>
    </article>
  );
}
