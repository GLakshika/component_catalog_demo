import assert from 'node:assert/strict';
import test from 'node:test';
import type { AgentRequest, IntegrationConfigurationState } from '../../src/types/AgentTypes.ts';
import type { WorkflowSimulationResult } from '../../src/types/ComponentTypes.ts';
import { runWorkflowSimulation } from '../../src/services/workflowSimulation.ts';
import { getGitHubIssuesFormDefaults } from '../../src/components/github/githubIssuesFormDefaults.ts';
import { createAgentProvider } from './providerFactory.ts';
import { MockAgentProvider } from './MockAgentProvider.ts';

function createRoutingRequest(
  message: string,
  options: {
    githubConnection?: boolean;
    githubIssues?: boolean;
    sheetsConnection?: boolean;
    sheetsDestination?: boolean;
  } = {},
): AgentRequest {
  const request: AgentRequest = {
    history: [{ role: 'user', content: message }],
    configurations: { github: {}, googleSheets: {} },
    integrationContext: { github: {}, googleSheets: {} },
  };
  if (options.githubConnection) {
    const connection = {
      connectionName: 'Demo GitHub',
      account: 'demo-user',
      authMethod: 'personal-access-token',
      token: 'sample-token',
    };
    request.configurations.github.connection = connection;
    request.integrationContext.github.connection = connection;
    request.githubTokenConfigured = true;
  }
  if (options.githubIssues) {
    const issues = {
      repository: 'owner/repo',
      state: 'open' as const,
      labels: '',
      assignee: '',
      limit: 20,
    };
    request.configurations.github.issues = issues;
    request.integrationContext.github = {
      ...request.integrationContext.github,
      repository: issues.repository,
      issueState: issues.state,
      labels: issues.labels,
      assignee: issues.assignee,
      limit: issues.limit,
    };
  }
  if (options.sheetsConnection) {
    const connection = {
      connectionName: 'Demo Sheets',
      email: 'demo@example.com',
      authMethod: 'oauth',
      spreadsheet: 'sheet-issues',
      worksheet: 'Issues',
      status: 'mock-connected' as const,
    };
    request.configurations.googleSheets.connection = connection;
    request.integrationContext.googleSheets = {
      ...request.integrationContext.googleSheets,
      connection,
      spreadsheet: connection.spreadsheet,
      worksheet: connection.worksheet,
    };
  }
  if (options.sheetsDestination) {
    const destination = {
      spreadsheet: 'sheet-issues',
      worksheet: 'Issues',
      range: '',
      writeMode: 'append' as const,
    };
    request.configurations.googleSheets.destination = destination;
    request.integrationContext.googleSheets = {
      ...request.integrationContext.googleSheets,
      ...destination,
    };
  }
  return request;
}

function createCompletedRequest(message: string): AgentRequest {
  const githubConnection = {
    connectionName: 'Demo GitHub',
    account: 'demo-user',
    authMethod: 'personal-access-token',
    token: 'sample-token',
  };
  const githubIssues = {
    repository: 'owner/repo',
    state: 'open' as const,
    labels: 'bug',
    assignee: '',
    limit: 20,
  };
  const googleConnection = {
    connectionName: 'Demo Sheets',
    email: 'demo@example.com',
    authMethod: 'oauth',
    spreadsheet: 'sheet-issues',
    worksheet: 'Issues',
    status: 'mock-connected' as const,
  };
  const destination = {
    spreadsheet: 'sheet-issues',
    worksheet: 'Issues',
    range: '',
    writeMode: 'append' as const,
  };
  const fieldMapping = {
    mappings: [{ sourceField: 'title' as const, destinationColumn: 'Title' }],
    suggestedMappings: [{ sourceField: 'title' as const, destinationColumn: 'Title' }],
    confirmed: true,
  };
  const workflowExecution: WorkflowSimulationResult = {
    repository: githubIssues.repository,
    spreadsheet: destination.spreadsheet,
    worksheet: destination.worksheet,
    columns: ['Title'],
    issueCount: 1,
    rowCount: 1,
    issues: [],
    rows: [{ Title: 'Example issue' }],
    stages: [],
    completedAt: '2025-01-01T00:00:00.000Z',
  };

  return {
    history: [
      { role: 'user', content: 'Retrieve GitHub issues and save them in Google Sheets' },
      { role: 'assistant', content: 'Configuration complete.' },
      { role: 'assistant', content: 'Simulation completed. No data was transferred.' },
      { role: 'user', content: message },
    ],
    configurations: {
      github: { connection: githubConnection, issues: githubIssues },
      googleSheets: {
        connection: googleConnection,
        destination,
        fieldMapping,
      },
      workflowReview: { ready: true },
      workflowExecution: { result: workflowExecution },
    },
    integrationContext: {
      goal: 'github-issues-to-google-sheets',
      workflowReady: true,
      workflowExecution,
      github: {
        connection: githubConnection,
        repository: githubIssues.repository,
        issueState: githubIssues.state,
        labels: githubIssues.labels,
        assignee: githubIssues.assignee,
        limit: githubIssues.limit,
      },
      googleSheets: {
        connection: googleConnection,
        spreadsheet: destination.spreadsheet,
        worksheet: destination.worksheet,
        range: destination.range,
        writeMode: destination.writeMode,
        fieldMappings: fieldMapping.mappings,
        suggestedFieldMappings: fieldMapping.suggestedMappings,
        fieldMappingsConfirmed: true,
      },
    },
    componentStatuses: {
      'github-connection': 'completed',
      'github-issues': 'completed',
      'google-sheets-connection': 'completed',
      'sheets-destination': 'completed',
      'sheets-field-mapping': 'completed',
      'workflow-review': 'completed',
      'workflow-execution': 'completed',
    },
    githubTokenConfigured: true,
  };
}

test('the application factory always uses the mock agent', () => {
  assert.ok(createAgentProvider() instanceof MockAgentProvider);
});

test('routes explicit component requests to the right step and prerequisite', async () => {
  const cases = [
    {
      message: 'Choose a spreadsheet destination',
      target: 'sheets-destination',
      expected: 'google-sheets-connection',
      options: {},
    },
    {
      message: 'Choose a spreadsheet destination',
      target: 'sheets-destination',
      expected: 'sheets-destination',
      options: { sheetsConnection: true },
    },
    {
      message: 'Configure Google Sheets',
      target: 'google-sheets-connection',
      expected: 'google-sheets-connection',
      options: {},
      sheetsOnly: true,
    },
    {
      message: 'Select a GitHub repository',
      target: 'github-issues',
      expected: 'github-issues',
      options: { githubConnection: true },
    },
    {
      message: 'Select a GitHub repository',
      target: 'github-issues',
      expected: 'github-connection',
      options: {},
    },
    {
      message: 'Connect GitHub',
      target: 'github-connection',
      expected: 'github-connection',
      options: {},
    },
    {
      message: 'Configure field mapping',
      target: 'sheets-field-mapping',
      expected: 'sheets-field-mapping',
      options: {
        githubConnection: true,
        githubIssues: true,
        sheetsConnection: true,
        sheetsDestination: true,
      },
    },
    {
      message: 'Retrieve GitHub issues and save them in Google Sheets',
      target: 'github-connection',
      expected: 'github-connection',
      options: {},
    },
  ] as const;

  for (const scenario of cases) {
    const response = await new MockAgentProvider().respond(
      createRoutingRequest(scenario.message, scenario.options),
    );
    assert.equal(response.component?.componentId, scenario.expected, scenario.message);
    assert.ok(
      response.workflow.steps.some((step) => step.componentId === scenario.target),
      `workflow should retain requested target ${scenario.target}`,
    );
    if ('sheetsOnly' in scenario) {
      assert.equal(response.workflow.steps.some((step) => step.componentId === 'github-connection'), false);
      assert.equal(response.workflow.steps.some((step) => step.componentId === 'github-issues'), false);
    }
  }
});

test('opens GitHub Connection for explicit connection requests', async () => {
  const requests = [
    'Set up a GitHub connection',
    'Connect GitHub',
    'Configure GitHub connection',
    'I want to connect my GitHub account',
  ];

  for (const message of requests) {
    const response = await new MockAgentProvider().respond(createRoutingRequest(message));

    assert.equal(response.component?.componentId, 'github-connection', message);
    assert.doesNotMatch(response.message, /which would you like to set up/i, message);
  }
});

test('a Sheets destination request includes GitHub as its required issue source', async () => {
  const response = await new MockAgentProvider().respond(
    createRoutingRequest('Choose a spreadsheet destination'),
  );
  const stepIds = response.workflow.steps.map((step) => step.componentId);

  assert.equal(response.component?.componentId, 'google-sheets-connection');
  assert.ok(stepIds.includes('github-connection'));
  assert.ok(stepIds.includes('github-issues'));
  assert.equal(response.workflow.steps.find((step) => step.componentId === 'github-issues')
    ?.dependsOn.includes('github-connection'), true);
  assert.equal(new Set(stepIds).size, stepIds.length);
  assert.equal(response.workflow.complete, false);
  assert.equal(response.workflow.readyForExecution, false);
  assert.equal(response.conversationState.workflowReady, false);
});

test('after Sheets configuration, the planner requests missing GitHub steps and preserves Sheets values', async () => {
  const request = createRoutingRequest('Choose a spreadsheet destination', {
    sheetsConnection: true,
    sheetsDestination: true,
  });
  request.integrationContext.workflowReady = true;

  const response = await new MockAgentProvider().respond(request);
  const stepIds = response.workflow.steps.map((step) => step.componentId);

  assert.equal(response.component?.componentId, 'github-connection');
  assert.equal(response.conversationState.googleSheets.connection?.spreadsheet, 'sheet-issues');
  assert.equal(response.conversationState.googleSheets.connection?.worksheet, 'Issues');
  assert.equal(response.conversationState.googleSheets.spreadsheet, 'sheet-issues');
  assert.equal(response.conversationState.googleSheets.worksheet, 'Issues');
  assert.equal(response.conversationState.googleSheets.writeMode, 'append');
  assert.equal(response.conversationState.workflowReady, false);
  assert.equal(response.workflow.readyForExecution, false);
  assert.equal(response.workflow.complete, false);
  assert.equal(response.workflow.simulationCompleted, false);
  assert.equal(new Set(stepIds).size, stepIds.length);
});

test('field mapping waits for the GitHub issue source', async () => {
  const response = await new MockAgentProvider().respond(
    createRoutingRequest('Configure field mapping', {
      sheetsConnection: true,
      sheetsDestination: true,
    }),
  );
  const stepIds = response.workflow.steps.map((step) => step.componentId);

  assert.equal(response.component?.componentId, 'github-connection');
  assert.ok(stepIds.includes('github-issues'));
  assert.ok(stepIds.includes('sheets-field-mapping'));
  assert.equal(response.workflow.steps.find((step) => step.componentId === 'sheets-field-mapping')
    ?.dependsOn.includes('github-issues'), true);
  assert.equal(new Set(stepIds).size, stepIds.length);
});

test('the full GitHub Issues to Sheets workflow completes when all required steps are complete', async () => {
  const response = await new MockAgentProvider().respond(
    createCompletedRequest('Retrieve GitHub issues and save them in Google Sheets'),
  );
  const stepIds = response.workflow.steps.map((step) => step.componentId);

  assert.ok(stepIds.includes('github-connection'));
  assert.ok(stepIds.includes('github-issues'));
  assert.ok(stepIds.includes('google-sheets-connection'));
  assert.ok(stepIds.includes('sheets-destination'));
  assert.ok(stepIds.includes('sheets-field-mapping'));
  assert.equal(new Set(stepIds).size, stepIds.length);
  assert.equal(response.workflow.complete, true);
  assert.equal(response.workflow.readyForExecution, true);
  assert.equal(response.conversationState.workflowReady, true);
});

function createSimulationConfigurations(
  state: 'open' | 'closed' | 'all',
  labels = '',
): IntegrationConfigurationState {
  const mappings = [
    { sourceField: 'number' as const, destinationColumn: 'Issue Number' },
    { sourceField: 'title' as const, destinationColumn: 'Title' },
    { sourceField: 'state' as const, destinationColumn: 'State' },
    { sourceField: 'labels' as const, destinationColumn: 'Labels' },
    { sourceField: 'assignee' as const, destinationColumn: 'Assignee' },
    { sourceField: 'html_url' as const, destinationColumn: 'URL' },
    { sourceField: 'created_at' as const, destinationColumn: 'Created At' },
    { sourceField: 'updated_at' as const, destinationColumn: 'Updated At' },
  ];

  return {
    github: {
      connection: {
        connectionName: 'Demo GitHub',
        account: 'demo-user',
        authMethod: 'personal-access-token',
        token: 'sample-token',
      },
      issues: {
        repository: 'owner/repo',
        state,
        labels,
        assignee: '',
        limit: 100,
      },
    },
    googleSheets: {
      connection: {
        connectionName: 'Demo Sheets',
        email: 'demo@example.com',
        authMethod: 'oauth',
        spreadsheet: 'sheet-issues',
        worksheet: 'Issues',
        status: 'mock-connected',
      },
      destination: {
        spreadsheet: 'sheet-issues',
        worksheet: 'Issues',
        range: '',
        writeMode: 'append',
      },
      fieldMapping: {
        mappings,
        suggestedMappings: mappings,
        confirmed: true,
      },
    },
  };
}

test('closed issues are included when the selected state and default labels match', () => {
  const configurations = createSimulationConfigurations('closed', 'bug, enhancement');

  const result = runWorkflowSimulation(configurations, true);

  assert.ok(result.issues.length > 0);
  assert.ok(result.issues.every((issue) => issue.state === 'closed'));
  assert.ok(result.issues.some((issue) => issue.number === 749));
});

test('open, closed, and all filters return realistic mock issues and mapped fields', () => {
  const openResult = runWorkflowSimulation(createSimulationConfigurations('open'), true);
  const closedResult = runWorkflowSimulation(createSimulationConfigurations('closed'), true);
  const allResult = runWorkflowSimulation(createSimulationConfigurations('all'), true);

  assert.ok(openResult.issues.length > 0);
  assert.ok(openResult.issues.every((issue) => issue.state === 'open'));
  assert.ok(closedResult.issues.length > 0);
  assert.ok(closedResult.issues.every((issue) => issue.state === 'closed'));
  assert.deepEqual(
    new Set(allResult.issues.map((issue) => issue.number)),
    new Set([...openResult.issues, ...closedResult.issues].map((issue) => issue.number)),
  );
  assert.deepEqual(new Set(allResult.issues.map((issue) => issue.state)), new Set(['open', 'closed']));
  assert.ok(new Set(allResult.issues.map((issue) => issue.labels.join(','))).size > 1);
  assert.ok(new Set(allResult.issues.map((issue) => issue.assignee).filter(Boolean)).size > 1);
  assert.ok(new Set(allResult.issues.map((issue) => issue.created_at)).size >= 8);

  allResult.issues.forEach((issue, index) => {
    assert.ok(issue.title.trim());
    assert.ok(Number.isInteger(issue.number) && issue.number > 0);
    assert.ok(Array.isArray(issue.labels));
    assert.ok(issue.assignee === null || issue.assignee.trim().length > 0);
    assert.equal(issue.html_url, `https://github.com/owner/repo/issues/${issue.number}`);
    assert.ok(Number.isFinite(Date.parse(issue.created_at)));
    assert.ok(Date.parse(issue.updated_at) >= Date.parse(issue.created_at));
    assert.deepEqual(allResult.rows[index], {
      'Issue Number': issue.number,
      Title: issue.title,
      State: issue.state,
      Labels: issue.labels,
      Assignee: issue.assignee ?? '',
      URL: issue.html_url,
      'Created At': issue.created_at,
      'Updated At': issue.updated_at,
    });
  });
});

test('GitHub Issues defaults to open issues, no label filter, and a 100-issue maximum', () => {
  const defaults = getGitHubIssuesFormDefaults();
  assert.equal(defaults.state, 'open');
  assert.equal(defaults.labels, '');
  assert.equal(defaults.limit, '100');

  const savedValues = getGitHubIssuesFormDefaults({ labels: 'documentation' });
  assert.equal(savedValues.labels, 'documentation');
});

test('keeps the conversation interactive after completion and proposes issue-state changes', async () => {
  const cases = [
    { message: 'Can you change the issues to all?', expectedState: 'all' },
    { message: 'I need to change the issues type to closed.', expectedState: 'closed' },
  ] as const;

  for (const scenario of cases) {
    const request = createCompletedRequest(scenario.message);
    const previousExecution = structuredClone(request.integrationContext.workflowExecution);
    const response = await new MockAgentProvider().respond(request);

    assert.equal(response.component?.componentId, 'github-issues');
    assert.equal(response.component?.props?.issueState, scenario.expectedState);
    assert.equal(response.component?.props?.repository, 'owner/repo');
    assert.equal(response.component?.props?.labels, 'bug');
    assert.equal(response.componentStatus, 'needs_update');
    assert.equal(response.conversationComplete, false);
    assert.equal(response.conversationState.github.issueState, 'open');
    assert.deepEqual(response.conversationState.workflowExecution, previousExecution);
    assert.equal(response.workflow.simulationCompleted, true);
  }
});
