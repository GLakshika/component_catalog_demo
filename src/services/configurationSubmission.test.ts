import assert from 'node:assert/strict';
import test from 'node:test';
import { suggestedGithubIssueMappings } from '../data/mockData.ts';
import type { ComponentFormValues } from '../types/ComponentTypes.ts';
import type { IntegrationConfigurationState } from '../types/AgentTypes.ts';
import { saveComponentConfiguration } from './configurationSubmission.ts';

const emptyConfiguration: IntegrationConfigurationState = {
  github: {},
  googleSheets: {},
};

const githubConnectionValues: ComponentFormValues = {
  connectionName: 'Product GitHub',
  account: 'product-team',
  authMethod: 'personal-access-token',
  token: 'sample-token',
};

const githubIssuesValues: ComponentFormValues = {
  repository: 'owner/issues',
  state: 'closed',
  labels: 'bug, docs',
  assignee: 'octocat',
  limit: '25',
};

const googleConnectionValues: ComponentFormValues = {
  connectionName: 'Team Sheets',
  email: 'team@example.com',
  authMethod: 'oauth',
  spreadsheet: 'sheet-issues',
  worksheet: 'Open Issues',
  status: 'connected',
};

const sheetsDestinationValues: ComponentFormValues = {
  spreadsheet: 'sheet-issues',
  worksheet: 'Open Issues',
  range: 'A1:D25',
  writeMode: 'update',
};

const fieldMappingValues: ComponentFormValues = {
  mappingCount: '2',
  mapping0Source: 'title',
  mapping0Destination: 'Issue Title',
  mapping1Source: 'number',
  mapping1Destination: 'Issue Number',
};

test('submits each of the five workflow configurations into its configuration slot', () => {
  const withGitHubConnection = saveComponentConfiguration(
    emptyConfiguration,
    'github-connection',
    githubConnectionValues,
  );
  const withGitHubIssues = saveComponentConfiguration(
    withGitHubConnection,
    'github-issues',
    githubIssuesValues,
  );
  const withGoogleConnection = saveComponentConfiguration(
    withGitHubIssues,
    'google-sheets-connection',
    googleConnectionValues,
  );
  const withDestination = saveComponentConfiguration(
    withGoogleConnection,
    'sheets-destination',
    sheetsDestinationValues,
  );
  const complete = saveComponentConfiguration(
    withDestination,
    'sheets-field-mapping',
    fieldMappingValues,
  );

  assert.deepEqual(complete.github.connection, githubConnectionValues);
  assert.deepEqual(complete.github.issues, {
    repository: 'owner/issues',
    state: 'closed',
    labels: 'bug, docs',
    assignee: 'octocat',
    limit: 25,
  });
  assert.deepEqual(complete.googleSheets.connection, {
    connectionName: 'Team Sheets',
    email: 'team@example.com',
    authMethod: 'oauth',
    spreadsheet: 'sheet-issues',
    worksheet: 'Open Issues',
    status: 'mock-connected',
  });
  assert.deepEqual(complete.googleSheets.destination, {
    spreadsheet: 'sheet-issues',
    worksheet: 'Open Issues',
    range: 'A1:D25',
    writeMode: 'update',
  });
  assert.deepEqual(complete.googleSheets.fieldMapping, {
    mappings: [
      { sourceField: 'title', destinationColumn: 'Issue Title' },
      { sourceField: 'number', destinationColumn: 'Issue Number' },
    ],
    suggestedMappings: suggestedGithubIssueMappings,
    confirmed: true,
  });
});

test('editing a submitted component replaces its configuration without duplicating it', () => {
  const original = saveComponentConfiguration(
    emptyConfiguration,
    'github-issues',
    githubIssuesValues,
  );
  const updated = saveComponentConfiguration(original, 'github-issues', {
    ...githubIssuesValues,
    repository: 'owner/updated-issues',
    limit: '40',
  });

  assert.deepEqual(updated.github.issues, {
    ...original.github.issues,
    repository: 'owner/updated-issues',
    limit: 40,
  });
  assert.equal(Array.isArray(updated.github.issues), false);
  assert.deepEqual(updated.googleSheets, original.googleSheets);
});

test('required values and component-specific constraints reject incomplete submissions', () => {
  const cases: Array<{
    componentId: Parameters<typeof saveComponentConfiguration>[1];
    values: ComponentFormValues;
    requiredFields: string[];
  }> = [
    {
      componentId: 'github-connection',
      values: githubConnectionValues,
      requiredFields: ['connectionName', 'account', 'authMethod', 'token'],
    },
    {
      componentId: 'github-issues',
      values: githubIssuesValues,
      requiredFields: ['repository', 'state', 'limit'],
    },
    {
      componentId: 'google-sheets-connection',
      values: googleConnectionValues,
      requiredFields: ['connectionName', 'email', 'authMethod', 'spreadsheet', 'worksheet'],
    },
    {
      componentId: 'sheets-destination',
      values: sheetsDestinationValues,
      requiredFields: ['spreadsheet', 'worksheet', 'writeMode'],
    },
    {
      componentId: 'sheets-field-mapping',
      values: fieldMappingValues,
      requiredFields: ['mappingCount', 'mapping0Source', 'mapping0Destination'],
    },
  ];

  for (const { componentId, values, requiredFields } of cases) {
    for (const field of requiredFields) {
      assert.throws(
        () => saveComponentConfiguration(emptyConfiguration, componentId, { ...values, [field]: ' ' }),
        Error,
        `${componentId} should reject a missing ${field}`,
      );
    }
  }

  assert.throws(
    () => saveComponentConfiguration(emptyConfiguration, 'github-issues', {
      ...githubIssuesValues,
      limit: '1001',
    }),
    /1 to 1,000/,
  );
  assert.throws(
    () => saveComponentConfiguration(emptyConfiguration, 'google-sheets-connection', {
      ...googleConnectionValues,
      email: 'not-an-email',
    }),
    /valid Google account email/,
  );
  assert.throws(
    () => saveComponentConfiguration(emptyConfiguration, 'sheets-destination', {
      ...sheetsDestinationValues,
      range: 'not-a-range',
    }),
    /valid destination range/,
  );
  assert.throws(
    () => saveComponentConfiguration(emptyConfiguration, 'sheets-field-mapping', {
      mappingCount: '2',
      mapping0Source: 'title',
      mapping0Destination: 'Issue',
      mapping1Source: 'number',
      mapping1Destination: 'issue',
    }),
    /column names must be unique/,
  );
});
