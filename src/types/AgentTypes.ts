import type {
  ComponentFormValues,
  ComponentId,
  ComponentLifecycleStatus,
} from './ComponentTypes';

export interface GitHubConnectionConfiguration {
  connectionName: string;
  account: string;
  authMethod: string;
  token: string;
}

export interface GitHubIssuesConfiguration {
  repository: string;
  state: 'open' | 'closed' | 'all';
  labels: string;
  assignee: string;
  limit: number;
}

export interface GoogleConnectionConfiguration {
  connectionName: string;
  email: string;
  authMethod: string;
  status: 'mock-connected';
}

export interface SheetsDestinationConfiguration {
  spreadsheet: string;
  worksheet: string;
  range: string;
  writeMode: 'append' | 'update';
}

export interface IntegrationConfigurationState {
  github: {
    connection?: GitHubConnectionConfiguration;
    issues?: GitHubIssuesConfiguration;
  };
  googleSheets: {
    connection?: GoogleConnectionConfiguration;
    destination?: SheetsDestinationConfiguration;
  };
}

export interface IntegrationContext {
  goal?: 'github-issues-to-google-sheets' | 'github-issues' | 'google-sheets';
  github: {
    connection?: GitHubConnectionConfiguration;
    repository?: string;
    issueState?: GitHubIssuesConfiguration['state'];
    labels?: string;
    assignee?: string;
    limit?: number;
  };
  googleSheets: {
    connection?: GoogleConnectionConfiguration;
    spreadsheet?: string;
    worksheet?: string;
    range?: string;
    writeMode?: SheetsDestinationConfiguration['writeMode'];
  };
}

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
  componentStatus?: ComponentLifecycleStatus;
  conversationComplete: boolean;
}

export interface AgentContext {
  history: ConversationTurn[];
  configurations: IntegrationConfigurationState;
  integrationContext: IntegrationContext;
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
  componentStatus?: ComponentLifecycleStatus;
  conversationComplete?: boolean;
}
