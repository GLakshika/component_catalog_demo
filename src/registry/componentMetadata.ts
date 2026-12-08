import type { ComponentMetadataBase } from '../types/ComponentTypes.ts';

export const componentMetadata = [
  {
    componentId: 'github-connection',
    name: 'GitHub connection',
    description: 'Configure a mock GitHub account connection and authentication method.',
    category: 'GitHub',
    requiredFields: ['Connection name', 'GitHub account', 'Authentication method', 'Personal access token'],
    optionalFields: [],
    dependsOn: [],
    componentType: 'form',
  },
  {
    componentId: 'github-issues',
    name: 'GitHub issues',
    description: 'Choose a repository, issue state, labels, assignee, and retrieval limit.',
    category: 'GitHub',
    requiredFields: ['Repository', 'Issue state', 'Maximum issues'],
    optionalFields: ['Labels', 'Assignee'],
    dependsOn: ['github-connection'],
    componentType: 'form',
  },
  {
    componentId: 'google-sheets-connection',
    name: 'Google Sheets connection',
    description: 'Configure a mock Google account connection and choose a spreadsheet and sheet.',
    category: 'Google Sheets',
    requiredFields: [
      'Connection name',
      'Google account',
      'Authentication method',
      'Spreadsheet',
      'Sheet name',
    ],
    optionalFields: [],
    dependsOn: ['github-issues'],
    componentType: 'form',
  },
  {
    componentId: 'sheets-destination',
    name: 'Sheets destination',
    description: 'Select a sample spreadsheet, worksheet, range, and write behavior.',
    category: 'Google Sheets',
    requiredFields: ['Spreadsheet', 'Worksheet name', 'Write behavior'],
    optionalFields: ['Destination range'],
    dependsOn: ['google-sheets-connection'],
    componentType: 'form',
  },
  {
    componentId: 'sheets-field-mapping',
    name: 'Sheets field mapping',
    description: 'Map GitHub issue fields to unique Google Sheets column names.',
    category: 'Google Sheets',
    requiredFields: ['At least one source field', 'Unique destination column names'],
    optionalFields: [],
    dependsOn: ['sheets-destination'],
    componentType: 'form',
  },
  {
    componentId: 'workflow-review',
    name: 'Workflow review',
    description: 'Review the complete configuration and confirm it is ready for execution.',
    category: 'Workflow',
    requiredFields: ['All configuration steps completed', 'Workflow confirmation'],
    optionalFields: [],
    dependsOn: ['sheets-field-mapping'],
    componentType: 'form',
  },
  {
    componentId: 'workflow-execution',
    name: 'Workflow execution simulation',
    description: 'Simulate issue retrieval and preview the Google Sheets rows without transferring data.',
    category: 'Workflow',
    requiredFields: ['Confirmed workflow configuration', 'Simulation run'],
    optionalFields: [],
    dependsOn: ['workflow-review'],
    componentType: 'form',
  },
] satisfies ComponentMetadataBase[];

export function getComponentMetadataById(componentId: string) {
  return componentMetadata.find((item) => item.componentId === componentId);
}
