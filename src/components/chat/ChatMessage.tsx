import type { ChatMessage as ChatMessageData } from '../../types/AgentTypes';
import type {
  ComponentFormValues,
  ComponentId,
  ComponentLifecycleStatus,
} from '../../types/ComponentTypes';
import { DynamicComponentRenderer } from '../catalog/DynamicComponentRenderer';

interface ChatMessageProps {
  message: ChatMessageData;
  onFormSubmit: (messageId: string, componentId: ComponentId, values: ComponentFormValues) => void;
  onComponentStatusChange: (messageId: string, status: ComponentLifecycleStatus) => void;
  onEditComponent: (componentId: ComponentId) => void;
  onEditReviewSection: (messageId: string, componentId: ComponentId) => void;
}

export function ChatMessage({
  message,
  onFormSubmit,
  onComponentStatusChange,
  onEditComponent,
  onEditReviewSection,
}: ChatMessageProps) {
  const isAssistant = message.role === 'assistant';
  const completedComponentId = message.componentStatus === 'completed'
    ? message.component?.componentId
    : undefined;
  const isPersistentSimulation = message.component?.componentId === 'workflow-execution';

  return (
    <article className={`chat-message ${message.role}`}>
      <div className={`message-avatar ${isAssistant ? 'agent-avatar' : 'user-avatar'}`} aria-hidden="true">
        {isAssistant ? <span className="agent-glyph">✳</span> : 'L'}
      </div>
      <div className="message-content">
        <div className="message-byline">
          <strong>{isAssistant ? 'Demo assistant' : 'You'}</strong>
          {isAssistant && message.agentProvider && (
            <span className="agent-tag">
              {message.agentProvider === 'gemini' ? 'GEMINI AGENT' : 'MOCK AGENT'}
            </span>
          )}
        </div>
        <p className="message-text">{message.content}</p>
        {message.conversationComplete && (
          <div className="completion-note"><span>✓</span> Configuration complete · preview only</div>
        )}
        {message.component && (message.componentStatus !== 'completed' || isPersistentSimulation) && (
          <DynamicComponentRenderer
            key={`${message.id}-${JSON.stringify(message.component.props ?? {})}`}
            componentId={message.component.componentId}
            configuration={message.component.props}
            lifecycleStatus={message.componentStatus ?? 'active'}
            highlightedFields={message.component.highlightedFields}
            onActivate={() => onComponentStatusChange(message.id, 'active')}
            onSubmit={(componentId, values) => onFormSubmit(message.id, componentId, values)}
            onEditComponent={(componentId) => onEditReviewSection(message.id, componentId)}
          />
        )}
        {completedComponentId && !isPersistentSimulation && (
          <div className="submitted-component">
            <span>✓</span>
            {completedComponentId.replace(/-/g, ' ')} submitted
            <button type="button" className="component-edit-button" onClick={() => onEditComponent(completedComponentId)}>
              Edit configuration
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
