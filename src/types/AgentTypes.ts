import type { ComponentFormValues, ComponentId } from './ComponentTypes';

export interface ConversationTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface AgentComponentRequest {
  componentId: ComponentId;
  props?: Record<string, unknown>;
}

export interface AgentResponse {
  message: string;
  component?: AgentComponentRequest;
  conversationComplete: boolean;
}

export interface AgentContext {
  history: ConversationTurn[];
  configurations: Partial<Record<ComponentId, ComponentFormValues>>;
  pendingComponents?: ComponentId[];
  latestSubmission?: {
    componentId: ComponentId;
    values: ComponentFormValues;
  };
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  component?: AgentComponentRequest;
  componentStatus?: 'pending' | 'submitted';
  conversationComplete?: boolean;
}
