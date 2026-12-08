import type { GitHubIssueSourceField } from '../types/ComponentTypes';

export const repositories = [
  { value: 'ballerina-platform/ballerina-lang', label: 'ballerina-platform / ballerina-lang' },
  { value: 'wso2/product-is', label: 'wso2 / product-is' },
  { value: 'wso2/carbon-apimgt', label: 'wso2 / carbon-apimgt' },
];

export const issueLabels = ['bug', 'enhancement', 'documentation', 'good first issue'];

export const spreadsheets = [
  { value: 'sheet-roadmap', label: 'Ballerina Project Roadmap' },
  { value: 'sheet-issues', label: 'Engineering Issue Tracker' },
  { value: 'sheet-weekly', label: 'Weekly Triage Notes' },
];

export const githubIssueSourceFields = [
  { value: 'number', label: 'Issue Number (number)', defaultColumn: 'Issue Number' },
  { value: 'title', label: 'Title (title)', defaultColumn: 'Title' },
  { value: 'state', label: 'State (state)', defaultColumn: 'State' },
  { value: 'labels', label: 'Labels (labels)', defaultColumn: 'Labels' },
  { value: 'assignee', label: 'Assignee (assignee)', defaultColumn: 'Assignee' },
  { value: 'html_url', label: 'URL (html_url)', defaultColumn: 'URL' },
  { value: 'created_at', label: 'Created At (created_at)', defaultColumn: 'Created At' },
  { value: 'updated_at', label: 'Updated At (updated_at)', defaultColumn: 'Updated At' },
] as const satisfies readonly {
  value: GitHubIssueSourceField;
  label: string;
  defaultColumn: string;
}[];

export const suggestedGithubIssueMappings = githubIssueSourceFields.map(({ value, defaultColumn }) => ({
  sourceField: value,
  destinationColumn: defaultColumn,
}));
