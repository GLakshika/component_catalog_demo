import { GitHubConnection } from '../components/github/GitHubConnection';
import { GitHubIssues } from '../components/github/GitHubIssues';
import { GoogleConnection } from '../components/google-sheets/GoogleConnection';
import { SheetsDestination } from '../components/google-sheets/SheetsDestination';
import type { ComponentMetadata } from '../types/ComponentTypes';

export const componentRegistry = [
  {
    id: 'github-connection',
    name: 'GitHub connection',
    description: 'Configure a mock GitHub account connection and authentication method.',
    category: 'GitHub',
    requiredFields: ['Connection name', 'GitHub account', 'Personal access token'],
    componentType: 'form',
    component: GitHubConnection,
  },
  {
    id: 'github-issues',
    name: 'GitHub issues',
    description: 'Choose a repository, issue state, labels, assignee, and retrieval limit.',
    category: 'GitHub',
    requiredFields: ['Repository', 'Issue state', 'Maximum issues'],
    componentType: 'form',
    component: GitHubIssues,
  },
  {
    id: 'google-sheets-connection',
    name: 'Google Sheets connection',
    description: 'Set up a mock Google account connection and view its status.',
    category: 'Google Sheets',
    requiredFields: ['Connection name', 'Google account email', 'Authentication method'],
    componentType: 'form',
    component: GoogleConnection,
  },
  {
    id: 'sheets-destination',
    name: 'Sheets destination',
    description: 'Select a sample spreadsheet, worksheet, range, and write behavior.',
    category: 'Google Sheets',
    requiredFields: ['Spreadsheet', 'Worksheet name', 'Write behavior'],
    componentType: 'form',
    component: SheetsDestination,
  },
] satisfies ComponentMetadata[];

export function getComponentById(componentId: string) {
  return componentRegistry.find((item) => item.id === componentId);
}
