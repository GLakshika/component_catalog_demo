import { githubIssueSourceFields } from '../data/mockData.ts';
import type { IntegrationConfigurationState } from '../types/AgentTypes.ts';
import type {
  MockGitHubIssue,
  WorkflowExecutionData,
  WorkflowSimulationRow,
  WorkflowSimulationResult,
} from '../types/ComponentTypes.ts';

const mockIssues: Omit<MockGitHubIssue, 'repository'>[] = [
  {
    title: 'Handle null responses in the issue importer',
    number: 743,
    state: 'open',
    labels: ['bug', 'enhancement'],
    assignee: 'octocat',
    html_url: 'https://github.com/mock/repository/issues/743',
    created_at: '2026-03-14T09:30:00Z',
    updated_at: '2026-04-02T11:15:00Z',
  },
  {
    title: 'Document repository setup',
    number: 744,
    state: 'closed',
    labels: ['documentation'],
    assignee: 'hubot',
    html_url: 'https://github.com/mock/repository/issues/744',
    created_at: '2026-02-18T08:10:00Z',
    updated_at: '2026-03-01T14:45:00Z',
  },
  {
    title: 'Add pagination to issue search',
    number: 745,
    state: 'open',
    labels: ['enhancement'],
    assignee: null,
    html_url: 'https://github.com/mock/repository/issues/745',
    created_at: '2026-03-21T12:05:00Z',
    updated_at: '2026-04-04T16:20:00Z',
  },
  {
    title: 'Clarify the validation error message',
    number: 746,
    state: 'closed',
    labels: ['good first issue', 'documentation'],
    assignee: 'octocat',
    html_url: 'https://github.com/mock/repository/issues/746',
    created_at: '2026-01-30T10:00:00Z',
    updated_at: '2026-02-12T13:25:00Z',
  },
  {
    title: 'Avoid duplicate rows on retry',
    number: 747,
    state: 'open',
    labels: ['bug'],
    assignee: 'hubot',
    html_url: 'https://github.com/mock/repository/issues/747',
    created_at: '2026-04-01T07:40:00Z',
    updated_at: '2026-04-05T18:00:00Z',
  },
  {
    title: 'Improve the issue list empty state',
    number: 748,
    state: 'open',
    labels: ['enhancement', 'good first issue'],
    assignee: null,
    html_url: 'https://github.com/mock/repository/issues/748',
    created_at: '2026-04-03T15:15:00Z',
    updated_at: '2026-04-06T09:05:00Z',
  },
  {
    title: 'Repair stale issue timestamps',
    number: 749,
    state: 'closed',
    labels: ['bug', 'enhancement'],
    assignee: 'octocat',
    html_url: 'https://github.com/mock/repository/issues/749',
    created_at: '2025-12-10T11:30:00Z',
    updated_at: '2026-01-05T17:50:00Z',
  },
  {
    title: 'Add examples for custom labels',
    number: 750,
    state: 'open',
    labels: [],
    assignee: null,
    html_url: 'https://github.com/mock/repository/issues/750',
    created_at: '2026-04-07T08:00:00Z',
    updated_at: '2026-04-07T08:00:00Z',
  },
  {
    title: 'Document supported fields in the issue export',
    number: 751,
    state: 'open',
    labels: ['documentation', 'good first issue'],
    assignee: 'monalisa',
    html_url: 'https://github.com/mock/repository/issues/751',
    created_at: '2025-11-18T10:20:00Z',
    updated_at: '2026-01-21T15:40:00Z',
  },
  {
    title: 'Handle unassigned issues in the Sheets preview',
    number: 752,
    state: 'closed',
    labels: ['bug', 'enhancement'],
    assignee: null,
    html_url: 'https://github.com/mock/repository/issues/752',
    created_at: '2026-05-12T13:05:00Z',
    updated_at: '2026-06-03T09:30:00Z',
  },
];

export function getMockIssuePreview(repository: string, limit = 3): MockGitHubIssue[] {
  return mockIssues.slice(0, limit).map((issue) => ({
    ...issue,
    repository,
    html_url: `https://github.com/${repository}/issues/${issue.number}`,
  }));
}

export function getWorkflowSimulationValidationErrors(
  configurations: IntegrationConfigurationState,
  workflowReady: boolean,
): string[] {
  const errors: string[] = [];
  const githubConnection = configurations.github.connection;
  const issues = configurations.github.issues;
  const sheetsConnection = configurations.googleSheets.connection;
  const destination = configurations.googleSheets.destination;
  const mappings = configurations.googleSheets.fieldMapping?.mappings ?? [];

  if (!workflowReady) errors.push('Confirm the workflow configuration before running a simulation.');
  if (!githubConnection?.connectionName.trim()
    || !githubConnection.account.trim()
    || githubConnection.authMethod !== 'personal-access-token'
    || !githubConnection.token.trim()) {
    errors.push('Complete a valid GitHub connection.');
  }
  if (!issues?.repository.trim()
    || !issues.state
    || !['open', 'closed', 'all'].includes(issues.state)
    || !Number.isInteger(issues.limit)
    || issues.limit < 1
    || issues.limit > 1000) {
    errors.push('Complete valid GitHub issue filters.');
  }
  if (!sheetsConnection?.connectionName.trim()
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sheetsConnection.email)
    || !['oauth', 'service-account'].includes(sheetsConnection.authMethod)
    || !sheetsConnection.spreadsheet.trim()
    || !sheetsConnection.worksheet.trim()
    || sheetsConnection.status !== 'mock-connected') {
    errors.push('Complete a valid mock Google Sheets connection.');
  }
  if (!destination?.spreadsheet.trim()
    || !destination.worksheet.trim()
    || !['append', 'update'].includes(destination.writeMode)
    || (destination.range && !/^[A-Za-z]{1,3}\d+(?::[A-Za-z]{1,3}\d+)?$/.test(destination.range))) {
    errors.push('Complete a valid Google Sheets destination.');
  }
  const sources = mappings.map((mapping) => mapping.sourceField);
  const columns = mappings.map((mapping) => mapping.destinationColumn.trim().toLowerCase());
  if (mappings.length === 0
    || mappings.some((mapping) => !githubIssueSourceFields.some((field) => field.value === mapping.sourceField))
    || mappings.some((mapping) => !mapping.destinationColumn.trim())
    || new Set(sources).size !== sources.length
    || new Set(columns).size !== columns.length) {
    errors.push('Add valid mappings with unique source fields and destination columns.');
  }
  return errors;
}

export function getWorkflowExecutionData(
  configurations: IntegrationConfigurationState,
  workflowReady: boolean,
  result?: WorkflowSimulationResult,
): WorkflowExecutionData {
  const issues = configurations.github.issues;
  const destination = configurations.googleSheets.destination;
  return {
    validationErrors: getWorkflowSimulationValidationErrors(configurations, workflowReady),
    ...(issues ? {
      repository: issues.repository,
      issueState: issues.state,
      labels: issues.labels,
      assignee: issues.assignee,
      limit: issues.limit,
    } : {}),
    ...(destination ? {
      spreadsheet: destination.spreadsheet,
      worksheet: destination.worksheet,
    } : {}),
    ...(result ? { result } : {}),
  };
}

export function runWorkflowSimulation(
  configurations: IntegrationConfigurationState,
  workflowReady: boolean,
): WorkflowSimulationResult {
  const errors = getWorkflowSimulationValidationErrors(configurations, workflowReady);
  if (errors.length > 0) throw new Error(errors.join(' '));

  const issueConfiguration = configurations.github.issues;
  const destination = configurations.googleSheets.destination;
  const fieldMapping = configurations.googleSheets.fieldMapping;
  if (!issueConfiguration || !destination || !fieldMapping) {
    throw new Error('Complete the GitHub filters, Sheets destination, and field mappings before simulation.');
  }
  const mappings = fieldMapping.mappings;
  const labels = issueConfiguration.labels
    .split(',')
    .map((label) => label.trim().toLowerCase())
    .filter(Boolean);
  const assignee = issueConfiguration.assignee.trim().toLowerCase();
  const issues = mockIssues
    .map((issue) => ({
      ...issue,
      repository: issueConfiguration.repository,
      html_url: `https://github.com/${issueConfiguration.repository}/issues/${issue.number}`,
    }))
    .filter((issue) => issueConfiguration.state === 'all' || issue.state === issueConfiguration.state)
    .filter((issue) => labels.length === 0 || labels.every((label) => (
      issue.labels.some((issueLabel) => issueLabel.toLowerCase() === label)
    )))
    .filter((issue) => !assignee || issue.assignee?.toLowerCase() === assignee)
    .slice(0, issueConfiguration.limit);
  const rows: WorkflowSimulationRow[] = issues.map((issue) => (
    Object.fromEntries(mappings.map(({ sourceField, destinationColumn }) => [
      destinationColumn,
      issue[sourceField] ?? '',
    ]))
  ));
  const stages = [
    {
      id: 'validate-configuration',
      label: 'Validating workflow configuration',
      status: 'completed',
      detail: 'All required configurations are valid.',
    },
    {
      id: 'retrieve-issues',
      label: 'Retrieving GitHub issues',
      status: 'completed',
      detail: `Retrieved ${issues.length} simulated issues from ${issueConfiguration.repository}.`,
    },
    {
      id: 'transform-issues',
      label: 'Transforming issue data',
      status: 'completed',
      detail: `Applied ${mappings.length} saved field mappings.`,
    },
    {
      id: 'prepare-sheets-rows',
      label: 'Preparing Google Sheets rows',
      status: 'completed',
      detail: `Prepared ${rows.length} preview rows for ${destination.spreadsheet} / ${destination.worksheet}.`,
    },
    {
      id: 'simulation-completed',
      label: 'Simulation completed',
      status: 'completed',
      detail: 'No data was sent to Google Sheets.',
    },
  ] satisfies WorkflowSimulationResult['stages'];

  return {
    repository: issueConfiguration.repository,
    spreadsheet: destination.spreadsheet,
    worksheet: destination.worksheet,
    columns: mappings.map((mapping) => mapping.destinationColumn),
    issueCount: issues.length,
    rowCount: rows.length,
    issues,
    rows,
    stages,
    completedAt: new Date().toISOString(),
  };
}
