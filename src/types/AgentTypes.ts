import type {
  ComponentFormValues,
  ComponentId,
  ComponentLifecycleStatus,
  GoogleSheetsFieldMapping,
  WorkflowSimulationResult,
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
  spreadsheet: string;
  worksheet: string;
  status: 'mock-connected';
}

export interface SheetsDestinationConfiguration {
  spreadsheet: string;
  worksheet: string;
  range: string;
  writeMode: 'append' | 'update';
}

export interface SheetsFieldMappingConfiguration {
  mappings: GoogleSheetsFieldMapping[];
  suggestedMappings: GoogleSheetsFieldMapping[];
  confirmed: boolean;
}

export interface WorkflowReviewConfiguration {
  ready: boolean;
}

export interface WorkflowExecutionConfiguration {
  result: WorkflowSimulationResult;
}

export interface IntegrationConfigurationState {
  github: {
    connection?: GitHubConnectionConfiguration;
    issues?: GitHubIssuesConfiguration;
  };
  googleSheets: {
    connection?: GoogleConnectionConfiguration;
    destination?: SheetsDestinationConfiguration;
    fieldMapping?: SheetsFieldMappingConfiguration;
  };
  workflowReview?: WorkflowReviewConfiguration;
  workflowExecution?: WorkflowExecutionConfiguration;
}

export interface IntegrationContext {
  goal?: 'github-issues-to-google-sheets' | 'github-issues' | 'google-sheets';
  needsRevalidation?: ComponentId[];
  workflowReady?: boolean;
  workflowExecution?: WorkflowSimulationResult;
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
    fieldMappings?: GoogleSheetsFieldMapping[];
    suggestedFieldMappings?: GoogleSheetsFieldMapping[];
    fieldMappingsConfirmed?: boolean;
  };
}

export type WorkflowConfiguration =
  | GitHubConnectionConfiguration
  | GitHubIssuesConfiguration
  | GoogleConnectionConfiguration
  | SheetsDestinationConfiguration
  | SheetsFieldMappingConfiguration
  | WorkflowReviewConfiguration
  | WorkflowExecutionConfiguration;

export interface WorkflowStep {
  componentId: ComponentId;
  status: ComponentLifecycleStatus;
  dependsOn: ComponentId[];
  missingInformation: string[];
  configuration?: WorkflowConfiguration;
}

export interface IntegrationWorkflowState {
  goal?: IntegrationContext['goal'];
  steps: WorkflowStep[];
  complete: boolean;
  readyForExecution?: boolean;
  simulationCompleted?: boolean;
}

export interface ConversationTurn {
  role: 'user' | 'assistant';
  content: string;
}

export type AgentProviderName = 'mock' | 'gemini';

export interface AgentComponentRequest {
  componentId: ComponentId;
  props?: Record<string, unknown>;
  highlightedFields?: string[];
}

export interface AgentResponse {
  message: string;
  component?: AgentComponentRequest;
  componentStatus?: ComponentLifecycleStatus;
  conversationState?: IntegrationContext;
  workflow?: IntegrationWorkflowState;
  missingInformation?: string[];
  clarification?: string;
  conversationComplete: boolean;
}

export interface AgentApiResponse extends AgentResponse {
  provider: AgentProviderName;
  conversationState: IntegrationContext;
  workflow: IntegrationWorkflowState;
  missingInformation: string[];
}

export interface AgentContext {
  history: ConversationTurn[];
  configurations: IntegrationConfigurationState;
  integrationContext: IntegrationContext;
  pendingComponents?: ComponentId[];
  componentStatuses?: Partial<Record<ComponentId, ComponentLifecycleStatus>>;
  latestSubmission?: {
    componentId: ComponentId;
    values: ComponentFormValues;
    summary?: string;
  };
}

export interface AgentRequest extends AgentContext {
  conversationId?: string;
  githubTokenConfigured?: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  component?: AgentComponentRequest;
  componentStatus?: ComponentLifecycleStatus;
  conversationComplete?: boolean;
  agentProvider?: AgentProviderName;
}
