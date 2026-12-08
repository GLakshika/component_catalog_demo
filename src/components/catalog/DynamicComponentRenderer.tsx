import { useEffect } from 'react';
import { getComponentById } from '../../registry/componentRegistry';
import { githubIssueSourceFields } from '../../data/mockData';
import type {
  CatalogFormInitialValues,
  ComponentFormValues,
  ComponentId,
  ComponentLifecycleStatus,
  GoogleSheetsFieldMapping,
  MockGitHubIssue,
  WorkflowExecutionData,
  WorkflowReviewData,
  WorkflowSimulationResult,
  WorkflowSimulationStage,
  WorkflowSimulationRow,
} from '../../types/ComponentTypes';

const initialValueFields: (keyof CatalogFormInitialValues)[] = [
  'connectionName',
  'account',
  'authMethod',
  'token',
  'repository',
  'issueState',
  'state',
  'labels',
  'assignee',
  'limit',
  'email',
  'spreadsheet',
  'worksheet',
  'status',
  'range',
  'writeMode',
];

function isWorkflowReviewData(value: unknown): value is WorkflowReviewData {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  if (!isRecord(value)) return false;
  const data = value;
  const optionalStringFields = [
    'githubAccount',
    'repository',
    'issueState',
    'labels',
    'assignee',
    'googleAccount',
    'spreadsheet',
    'worksheet',
    'writeMode',
    'range',
  ];
  return optionalStringFields.every((field) => data[field] === undefined || typeof data[field] === 'string')
    && (data.limit === undefined || typeof data.limit === 'number')
    && Array.isArray(data.fieldMappings)
    && data.fieldMappings.every(isGoogleSheetsFieldMapping)
    && Array.isArray(data.missingInformation)
    && data.missingInformation.every((item) => typeof item === 'string')
    && typeof data.requiredComponentsComplete === 'boolean';
}

function isWorkflowExecutionData(value: unknown): value is WorkflowExecutionData {
  if (!isRecord(value)
    || !Array.isArray(value.validationErrors)
    || !value.validationErrors.every((item) => typeof item === 'string')) {
    return false;
  }
  const optionalStringFields = [
    'repository',
    'issueState',
    'labels',
    'assignee',
    'spreadsheet',
    'worksheet',
  ];
  return optionalStringFields.every((field) => value[field] === undefined || typeof value[field] === 'string')
    && (value.limit === undefined || typeof value.limit === 'number')
    && (value.result === undefined || isWorkflowSimulationResult(value.result));
}

function isWorkflowSimulationResult(value: unknown): value is WorkflowSimulationResult {
  return isRecord(value)
    && typeof value.repository === 'string'
    && typeof value.spreadsheet === 'string'
    && typeof value.worksheet === 'string'
    && Array.isArray(value.columns)
    && value.columns.every((column) => typeof column === 'string')
    && typeof value.issueCount === 'number'
    && typeof value.rowCount === 'number'
    && Array.isArray(value.issues)
    && value.issues.every(isMockGitHubIssue)
    && Array.isArray(value.rows)
    && value.rows.every(isWorkflowSimulationRow)
    && Array.isArray(value.stages)
    && value.stages.every(isWorkflowSimulationStage)
    && typeof value.completedAt === 'string';
}

function isMockGitHubIssue(value: unknown): value is MockGitHubIssue {
  return isRecord(value)
    && typeof value.repository === 'string'
    && typeof value.title === 'string'
    && typeof value.number === 'number'
    && (value.state === 'open' || value.state === 'closed')
    && Array.isArray(value.labels)
    && value.labels.every((label) => typeof label === 'string')
    && (typeof value.assignee === 'string' || value.assignee === null)
    && typeof value.html_url === 'string'
    && typeof value.created_at === 'string'
    && typeof value.updated_at === 'string';
}

function isWorkflowSimulationRow(value: unknown): value is WorkflowSimulationRow {
  return isRecord(value) && Object.values(value).every((cell) => (
    typeof cell === 'string'
    || typeof cell === 'number'
    || (Array.isArray(cell) && cell.every((item) => typeof item === 'string'))
  ));
}

function isWorkflowSimulationStage(value: unknown): value is WorkflowSimulationStage {
  return isRecord(value)
    && [
      'validate-configuration',
      'retrieve-issues',
      'transform-issues',
      'prepare-sheets-rows',
      'simulation-completed',
    ].includes(String(value.id))
    && typeof value.label === 'string'
    && (value.status === 'pending' || value.status === 'completed')
    && (value.detail === undefined || typeof value.detail === 'string');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getSafeInitialValues(configuration?: Record<string, unknown>): CatalogFormInitialValues {
  const values: CatalogFormInitialValues = {};
  for (const [key, value] of Object.entries(configuration ?? {})) {
    if (key === 'workflowReview' && isWorkflowReviewData(value)) {
      values.workflowReview = {
        ...value,
        fieldMappings: value.fieldMappings.map((mapping) => ({ ...mapping })),
        missingInformation: [...value.missingInformation],
      };
      continue;
    }
    if (key === 'workflowExecution' && isWorkflowExecutionData(value)) {
      values.workflowExecution = {
        ...value,
        validationErrors: [...value.validationErrors],
        ...(value.result
          ? {
            result: {
              ...value.result,
              columns: [...value.result.columns],
              issues: value.result.issues.map((issue) => ({ ...issue, labels: [...issue.labels] })),
              rows: value.result.rows.map((row) => ({ ...row })),
              stages: value.result.stages.map((stage) => ({ ...stage })),
            },
          }
          : {}),
      };
      continue;
    }
    if (
      (key === 'fieldMappings' || key === 'suggestedFieldMappings')
      && Array.isArray(value)
      && value.every(isGoogleSheetsFieldMapping)
    ) {
      values[key] = value.map((mapping) => ({ ...mapping }));
      continue;
    }
    if (initialValueFields.includes(key as keyof CatalogFormInitialValues) && typeof value === 'string') {
      values[key as keyof CatalogFormInitialValues] = value;
    }
  }
  if (typeof values.issueState === 'string') values.state = values.issueState;
  return values;
}

function isGoogleSheetsFieldMapping(value: unknown): value is GoogleSheetsFieldMapping {
  return typeof value === 'object'
    && value !== null
    && 'sourceField' in value
    && typeof value.sourceField === 'string'
    && githubIssueSourceFields.some((field) => field.value === value.sourceField)
    && 'destinationColumn' in value
    && typeof value.destinationColumn === 'string';
}

interface DynamicComponentRendererProps {
  componentId: ComponentId;
  configuration?: Record<string, unknown>;
  lifecycleStatus: ComponentLifecycleStatus;
  highlightedFields?: string[];
  onActivate: () => void;
  onSubmit: (componentId: ComponentId, values: ComponentFormValues) => void;
  onEditComponent: (componentId: ComponentId) => void;
}

export function DynamicComponentRenderer({
  componentId,
  configuration,
  lifecycleStatus,
  highlightedFields,
  onActivate,
  onSubmit,
  onEditComponent,
}: DynamicComponentRendererProps) {
  useEffect(() => {
    if (lifecycleStatus === 'pending') onActivate();
  }, [lifecycleStatus, onActivate]);

  const definition = getComponentById(componentId);
  if (!definition) {
    return <p className="component-render-error">This component is not available in the catalog.</p>;
  }

  const Component = definition.component;
  return (
    <div className="dynamic-component">
      <div className="dynamic-component-heading">
        <span className="dynamic-component-mark">
          {definition.category === 'GitHub' ? 'GH' : definition.category === 'Workflow' ? 'WF' : 'GS'}
        </span>
        <div>
          <strong>{definition.name}</strong>
          <span>{definition.description}</span>
          <small>
            Required: {definition.requiredFields.join(', ')}
            {definition.optionalFields.length > 0 && ` · Optional: ${definition.optionalFields.join(', ')}`}
          </small>
        </div>
      </div>
      <Component
        initialValues={getSafeInitialValues(configuration)}
        highlightedFields={highlightedFields}
        onSubmit={(values) => onSubmit(definition.componentId, values)}
        onEdit={onEditComponent}
      />
    </div>
  );
}
