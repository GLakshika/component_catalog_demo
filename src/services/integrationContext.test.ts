import assert from 'node:assert/strict';
import test from 'node:test';
import type { AgentContext, IntegrationContext } from '../types/AgentTypes.ts';
import { getConfigurationsFromIntegrationContext, mergeConfigurationsIntoIntegrationContext } from './integrationContext.ts';
import { saveComponentConfiguration } from './configurationSubmission.ts';
import { respondToConversation } from './mockAgentService.ts';

const emptyContext: IntegrationContext = {
  goal: 'github-issues-to-google-sheets',
  github: {},
  googleSheets: {},
};

const submissions = [
  {
    componentId: 'github-connection',
    values: {
      connectionName: 'Product GitHub',
      account: 'product-team',
      authMethod: 'personal-access-token',
      token: 'sample-token',
    },
  },
  {
    componentId: 'github-issues',
    values: {
      repository: 'owner/issues',
      state: 'closed',
      labels: 'bug',
      assignee: '',
      limit: '25',
    },
  },
  {
    componentId: 'google-sheets-connection',
    values: {
      connectionName: 'Team Sheets',
      email: 'team@example.com',
      authMethod: 'oauth',
      spreadsheet: 'sheet-issues',
      worksheet: 'Open Issues',
      status: 'connected',
    },
  },
  {
    componentId: 'sheets-destination',
    values: {
      spreadsheet: 'sheet-issues',
      worksheet: 'Open Issues',
      range: 'A1:D25',
      writeMode: 'append',
    },
  },
  {
    componentId: 'sheets-field-mapping',
    values: {
      mappingCount: '1',
      mapping0Source: 'title',
      mapping0Destination: 'Issue Title',
    },
  },
] as const;

function completeConfigurationContext() {
  let context = emptyContext;
  for (const { componentId, values } of submissions) {
    const current = getConfigurationsFromIntegrationContext(context);
    const next = saveComponentConfiguration(current, componentId, values);
    context = mergeConfigurationsIntoIntegrationContext(context, next, componentId);
  }
  return context;
}

test('submitted configurations persist in shared state when moving between components', () => {
  const context = completeConfigurationContext();
  const configuration = getConfigurationsFromIntegrationContext(context);

  assert.equal(configuration.github.connection?.account, 'product-team');
  assert.deepEqual(configuration.github.issues, {
    repository: 'owner/issues',
    state: 'closed',
    labels: 'bug',
    assignee: '',
    limit: 25,
  });
  assert.equal(configuration.googleSheets.connection?.email, 'team@example.com');
  assert.deepEqual(configuration.googleSheets.destination, {
    spreadsheet: 'sheet-issues',
    worksheet: 'Open Issues',
    range: 'A1:D25',
    writeMode: 'append',
  });
  assert.deepEqual(configuration.googleSheets.fieldMapping?.mappings, [
    { sourceField: 'title', destinationColumn: 'Issue Title' },
  ]);
});

test('editing GitHub Connection marks dependent issue configuration for revalidation and preserves Sheets values', () => {
  const context = completeConfigurationContext();
  const previous = getConfigurationsFromIntegrationContext(context);
  const updated = saveComponentConfiguration(previous, 'github-connection', {
    connectionName: 'Updated GitHub',
    account: 'updated-team',
    authMethod: 'personal-access-token',
    token: 'updated-token',
  });
  const merged = mergeConfigurationsIntoIntegrationContext(context, updated, 'github-connection');
  const saved = getConfigurationsFromIntegrationContext(merged);

  assert.ok(merged.needsRevalidation?.includes('github-issues'));
  assert.equal(saved.github.issues?.repository, previous.github.issues?.repository);
  assert.deepEqual(saved.googleSheets.connection, previous.googleSheets.connection);
  assert.deepEqual(saved.googleSheets.destination, previous.googleSheets.destination);
  assert.deepEqual(saved.googleSheets.fieldMapping, previous.googleSheets.fieldMapping);
});

test('reopening a completed component provides its saved values to the form', async () => {
  const integrationContext = completeConfigurationContext();
  const configurations = getConfigurationsFromIntegrationContext(integrationContext);
  const context: AgentContext = {
    history: [
      { role: 'user', content: 'Retrieve GitHub issues and save them in Google Sheets.' },
      { role: 'assistant', content: 'Configuration is complete.' },
      { role: 'user', content: 'Edit the GitHub issue filters.' },
    ],
    configurations,
    integrationContext,
    componentStatuses: {
      'github-connection': 'completed',
      'github-issues': 'completed',
      'google-sheets-connection': 'completed',
      'sheets-destination': 'completed',
      'sheets-field-mapping': 'completed',
    },
    pendingComponents: [],
  };

  const response = await respondToConversation(context);

  assert.equal(response.component?.componentId, 'github-issues');
  assert.equal(response.component?.props?.repository, 'owner/issues');
  assert.equal(response.component?.props?.issueState, 'closed');
  assert.equal(response.component?.props?.limit, '25');
});
