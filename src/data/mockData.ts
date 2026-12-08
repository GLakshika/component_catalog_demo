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
  { value: 'title', label: 'Issue Title (title)', defaultColumn: 'Issue Title' },
  { value: 'number', label: 'Issue Number (number)', defaultColumn: 'Issue Number' },
  { value: 'state', label: 'Issue State (state)', defaultColumn: 'Issue State' },
  { value: 'labels', label: 'Labels (labels)', defaultColumn: 'Labels' },
  { value: 'assignee', label: 'Assignee (assignee)', defaultColumn: 'Assignee' },
  { value: 'html_url', label: 'Issue URL (html_url)', defaultColumn: 'Issue URL' },
  { value: 'created_at', label: 'Created Date (created_at)', defaultColumn: 'Created Date' },
  { value: 'updated_at', label: 'Updated Date (updated_at)', defaultColumn: 'Updated Date' },
] as const satisfies readonly {
  value: GitHubIssueSourceField;
  label: string;
  defaultColumn: string;
}[];
