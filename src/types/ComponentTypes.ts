import type { ComponentType } from 'react';

export type ComponentCategory = 'GitHub' | 'Google Sheets' | 'Workflow';
export type ComponentId =
  | 'github-connection'
  | 'github-issues'
  | 'google-sheets-connection'
  | 'sheets-destination'
  | 'sheets-field-mapping'
  | 'workflow-review'
  | 'workflow-execution';

export type GitHubIssueSourceField =
  | 'title'
  | 'number'
  | 'state'
  | 'labels'
  | 'assignee'
  | 'html_url'
  | 'created_at'
  | 'updated_at';

export interface GoogleSheetsFieldMapping {
  sourceField: GitHubIssueSourceField;
  destinationColumn: string;
}

export interface WorkflowReviewData {
  githubAccount?: string;
  repository?: string;
  issueState?: string;
  labels?: string;
  assignee?: string;
  limit?: number;
  googleAccount?: string;
  spreadsheet?: string;
  worksheet?: string;
  writeMode?: string;
  range?: string;
  fieldMappings: GoogleSheetsFieldMapping[];
  missingInformation: string[];
  requiredComponentsComplete: boolean;
}

export type WorkflowSimulationStageId =
  | 'validate-configuration'
  | 'retrieve-issues'
  | 'transform-issues'
  | 'prepare-sheets-rows'
  | 'simulation-completed';

export interface WorkflowSimulationStage {
  id: WorkflowSimulationStageId;
  label: string;
  status: 'pending' | 'completed';
  detail?: string;
}

export interface MockGitHubIssue {
  repository: string;
  title: string;
  number: number;
  state: 'open' | 'closed';
  labels: string[];
  assignee: string | null;
  html_url: string;
  created_at: string;
  updated_at: string;
}

export type WorkflowSimulationCellValue = string | number | string[];
export type WorkflowSimulationRow = Record<string, WorkflowSimulationCellValue>;

export interface WorkflowSimulationResult {
  repository: string;
  spreadsheet: string;
  worksheet: string;
  columns: string[];
  issueCount: number;
  rowCount: number;
  issues: MockGitHubIssue[];
  rows: WorkflowSimulationRow[];
  stages: WorkflowSimulationStage[];
  completedAt: string;
}

export interface WorkflowExecutionData {
  validationErrors: string[];
  repository?: string;
  issueState?: string;
  labels?: string;
  assignee?: string;
  limit?: number;
  spreadsheet?: string;
  worksheet?: string;
  result?: WorkflowSimulationResult;
}

export type ComponentLifecycleStatus = 'pending' | 'active' | 'completed' | 'needs_update';

export type ComponentFormValues = Record<string, string>;

export interface CatalogFormInitialValues extends Record<string, unknown> {
  connectionName?: string;
  account?: string;
  authMethod?: string;
  token?: string;
  repository?: string;
  issueState?: string;
  state?: string;
  labels?: string;
  assignee?: string;
  limit?: string;
  email?: string;
  spreadsheet?: string;
  worksheet?: string;
  status?: string;
  range?: string;
  writeMode?: string;
  fieldMappings?: GoogleSheetsFieldMapping[];
  suggestedFieldMappings?: GoogleSheetsFieldMapping[];
  workflowReview?: WorkflowReviewData;
  workflowExecution?: WorkflowExecutionData;
}

export interface CatalogFormProps {
  initialValues?: CatalogFormInitialValues;
  highlightedFields?: string[];
  onSubmit: (values: ComponentFormValues) => void;
  onEdit?: (componentId: ComponentId) => void;
}

export interface ComponentMetadataBase {
  componentId: ComponentId;
  name: string;
  description: string;
  category: ComponentCategory;
  requiredFields: string[];
  optionalFields: string[];
  supportedIntents: string[];
  outputConfiguration: string[];
  dependsOn: ComponentId[];
  componentType: 'form';
}

export interface ComponentMetadata extends ComponentMetadataBase {
  component: ComponentType<CatalogFormProps>;
}
