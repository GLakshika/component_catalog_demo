import assert from 'node:assert/strict';
import test from 'node:test';
import { createAgentHttpServer } from '../httpServer.ts';
import { getConfigurationsFromIntegrationContext } from '../../src/services/integrationContext.ts';
import type { AgentRequest } from '../../src/types/AgentTypes.ts';
import type { WorkflowSimulationResult } from '../../src/types/ComponentTypes.ts';
import { MockAgentProvider } from './MockAgentProvider.ts';
import {
  GeminiAgentProvider,
  InvalidGeminiDecisionError,
  parseGeminiDecision,
} from './GeminiAgentProvider.ts';

function createRequest(message: string): AgentRequest {
  const githubConnection = {
    connectionName: 'Demo GitHub',
    account: 'demo-user',
    authMethod: 'personal-access-token',
    token: 'ghp_123456789012345678901234567890AB',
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
  const integrationContext: AgentRequest['integrationContext'] = {
    goal: 'github-issues-to-google-sheets',
    workflowReady: true,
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
      spreadsheet: googleConnection.spreadsheet,
      worksheet: googleConnection.worksheet,
      writeMode: 'append',
      fieldMappings: [{ sourceField: 'title', destinationColumn: 'Title' }],
      suggestedFieldMappings: [{ sourceField: 'title', destinationColumn: 'Title' }],
      fieldMappingsConfirmed: true,
    },
  };

  return {
    history: [{ role: 'user', content: message }],
    configurations: {
      github: {
        connection: githubConnection,
        issues: githubIssues,
      },
      googleSheets: {
        connection: googleConnection,
        destination: {
          spreadsheet: 'sheet-issues',
          worksheet: 'Issues',
          range: '',
          writeMode: 'append',
        },
        fieldMapping: {
          mappings: [{ sourceField: 'title', destinationColumn: 'Title' }],
          suggestedMappings: [{ sourceField: 'title', destinationColumn: 'Title' }],
          confirmed: true,
        },
      },
    },
    integrationContext,
    githubTokenConfigured: true,
  };
}

function completedRequest(message: string): AgentRequest {
  const request = createRequest(message);
  const workflowExecution: WorkflowSimulationResult = {
    repository: 'owner/repo',
    spreadsheet: 'sheet-issues',
    worksheet: 'Issues',
    columns: ['Title'],
    issueCount: 1,
    rowCount: 1,
    issues: [],
    rows: [{ Title: 'Example issue' }],
    stages: [],
    completedAt: '2025-01-01T00:00:00.000Z',
  };
  request.configurations.workflowReview = { ready: true };
  request.configurations.workflowExecution = { result: workflowExecution };
  request.integrationContext.workflowReady = true;
  request.integrationContext.workflowExecution = workflowExecution;
  request.history = [
    { role: 'user', content: 'Retrieve GitHub issues and save them in Google Sheets' },
    { role: 'assistant', content: 'Configuration complete.' },
    { role: 'assistant', content: 'Simulation completed. No data was transferred.' },
    { role: 'user', content: message },
  ];
  return request;
}

function createRoutingRequest(
  message: string,
  options: { githubConnection?: boolean; sheetsConnection?: boolean; sheetsDestination?: boolean } = {},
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

function decision(
  overrides: Partial<{
    intent: string;
    componentId: string;
    configurationPatch: Record<string, unknown>;
    clarification: string;
    response: string;
  }> = {},
) {
  return JSON.stringify({
    intent: 'update_configuration',
    componentId: 'github-issues',
    configurationPatch: { state: 'closed' },
    clarification: '',
    response: 'I’ll prepare that change for review.',
    ...overrides,
  });
}

function providerWithResponse(response: string) {
  return new GeminiAgentProvider({
    generateResponseText: async () => response,
  });
}

test('proposes closed GitHub issues in the existing issue form', async () => {
  const request = createRequest('Retrieve closed GitHub issues');
  const response = await providerWithResponse(decision()).respond(request);

  assert.equal(response.component?.componentId, 'github-issues');
  assert.equal(response.component?.props?.state, 'closed');
  assert.equal(response.component?.props?.repository, 'owner/repo');
});

test('proposes a new issue limit without discarding saved filters', async () => {
  const request = createRequest('Increase the issue limit to 50');
  const response = await providerWithResponse(decision({
    configurationPatch: { limit: 50 },
  })).respond(request);

  assert.equal(response.component?.componentId, 'github-issues');
  assert.equal(response.component?.props?.limit, '50');
  assert.equal(response.component?.props?.repository, 'owner/repo');
  assert.equal(response.component?.props?.issueState, 'open');
  assert.equal(response.component?.props?.labels, 'bug');
});

test('reopens a completed workflow to change issue state to all', async () => {
  const request = completedRequest('Can you change the issues to all?');
  const previousExecution = structuredClone(request.integrationContext.workflowExecution);
  const response = await providerWithResponse(decision({
    configurationPatch: { state: 'all' },
  })).respond(request);

  assert.equal(response.component?.componentId, 'github-issues');
  assert.equal(response.component?.props?.state, 'all');
  assert.equal(response.component?.props?.repository, 'owner/repo');
  assert.equal(response.component?.props?.labels, 'bug');
  assert.equal(response.componentStatus, 'needs_update');
  assert.equal(response.conversationState.github.issueState, 'open');
  assert.deepEqual(response.conversationState.workflowExecution, previousExecution);
});

test('reopens a completed workflow to change issue type to closed', async () => {
  const request = completedRequest('I need to change the issues type to closed.');
  const response = await providerWithResponse(decision({
    configurationPatch: { state: 'closed' },
  })).respond(request);

  assert.equal(response.component?.componentId, 'github-issues');
  assert.equal(response.component?.props?.state, 'closed');
  assert.equal(response.component?.props?.repository, 'owner/repo');
  assert.equal(response.component?.props?.labels, 'bug');
  assert.equal(response.componentStatus, 'needs_update');
  assert.equal(response.conversationState.github.issueState, 'open');
});

test('sends completed-workflow follow-ups to Gemini with completion context', async () => {
  let promptText = '';
  const request = completedRequest('Can you change the issues to all?');
  const response = await new GeminiAgentProvider({
    generateResponseText: async (prompt) => {
      promptText = prompt;
      return decision({ configurationPatch: { state: 'all' } });
    },
  }).respond(request);

  assert.match(promptText, /Can you change the issues to all\?/);
  assert.match(promptText, /"simulationCompleted":true/);
  assert.equal(response.provider, 'gemini');
  assert.equal(response.component?.componentId, 'github-issues');
});

test('rejects a simulation decision for a configuration change and falls back safely', async () => {
  const request = completedRequest('Can you change the issues to all?');
  const previousExecution = structuredClone(request.integrationContext.workflowExecution);
  const response = await providerWithResponse(decision({
    intent: 'execute_simulation',
    componentId: 'workflow-execution',
    configurationPatch: {},
  })).respond(request);

  assert.equal(response.provider, 'mock');
  assert.match(response.message, /invalid decision.*mock agent/i);
  assert.equal(response.component?.componentId, 'github-issues');
  assert.equal(response.component?.props?.state ?? response.component?.props?.issueState, 'all');
  assert.deepEqual(response.conversationState.workflowExecution, previousExecution);
});

test('allows an explicit simulation request to reopen the execution form', async () => {
  const request = completedRequest('Please run the simulation again.');
  const response = await providerWithResponse(decision({
    intent: 'execute_simulation',
    componentId: 'workflow-execution',
    configurationPatch: {},
  })).respond(request);

  assert.equal(response.provider, 'gemini');
  assert.equal(response.component?.componentId, 'workflow-execution');
});

test('routes explicit component requests consistently through Gemini and mock planning', async () => {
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
    },
    {
      message: 'Select a GitHub repository',
      target: 'github-issues',
      expected: 'github-issues',
      options: { githubConnection: true },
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
      options: { sheetsConnection: true, sheetsDestination: true },
    },
    {
      message: 'Retrieve GitHub issues and save them in Google Sheets',
      target: 'github-connection',
      expected: 'github-connection',
      options: {},
    },
  ] as const;

  for (const scenario of cases) {
    const mockResponse = await new MockAgentProvider().respond(
      createRoutingRequest(scenario.message, scenario.options),
    );
    const geminiResponse = await providerWithResponse(decision({
      intent: 'select_component',
      componentId: scenario.target,
      configurationPatch: {},
    })).respond(createRoutingRequest(scenario.message, scenario.options));

    assert.equal(mockResponse.component?.componentId, scenario.expected, `mock: ${scenario.message}`);
    assert.equal(geminiResponse.component?.componentId, scenario.expected, `Gemini: ${scenario.message}`);
    assert.ok(
      mockResponse.workflow.steps.some((step) => step.componentId === scenario.target),
      `mock workflow should retain target ${scenario.target}`,
    );
    assert.ok(
      geminiResponse.workflow.steps.some((step) => step.componentId === scenario.target),
      `Gemini workflow should retain target ${scenario.target}`,
    );
    if (!scenario.target.startsWith('github-')) {
      for (const response of [mockResponse, geminiResponse]) {
        assert.equal(response.workflow.steps.some((step) => step.componentId === 'github-connection'), false);
        assert.equal(response.workflow.steps.some((step) => step.componentId === 'github-issues'), false);
      }
    }
  }
});

test('Gemini API failure falls back to the Sheets prerequisite for a destination request', async () => {
  const provider = new GeminiAgentProvider({
    generateResponseText: async () => {
      throw new Error('test API failure');
    },
  });
  const response = await provider.respond(createRoutingRequest('Choose a spreadsheet destination'));

  assert.equal(response.provider, 'mock');
  assert.equal(response.component?.componentId, 'google-sheets-connection');
  assert.ok(response.workflow.steps.some((step) => step.componentId === 'sheets-destination'));
  assert.equal(response.workflow.steps.some((step) => step.componentId === 'github-connection'), false);
  assert.equal(response.workflow.steps.some((step) => step.componentId === 'github-issues'), false);
});

test('selects and reopens the requested Google Sheets component', async () => {
  const request = createRequest('Configure my Google Sheets connection');
  const response = await providerWithResponse(decision({
    intent: 'select_component',
    componentId: 'google-sheets-connection',
    configurationPatch: {},
  })).respond(request);

  assert.equal(response.component?.componentId, 'google-sheets-connection');
  assert.equal(response.component?.props?.spreadsheet, 'sheet-issues');
  assert.equal(response.component?.props?.worksheet, 'Issues');
});

test('returns Gemini clarification without opening a form', async () => {
  const request = createRequest('Set up that thing');
  const response = await providerWithResponse(decision({
    intent: 'clarification',
    componentId: 'none',
    configurationPatch: {},
    clarification: 'Which workflow step do you want to configure?',
    response: 'Which workflow step do you want to configure?',
  })).respond(request);

  assert.equal(response.component, undefined);
  assert.equal(response.clarification, 'Which workflow step do you want to configure?');
  assert.equal(response.conversationComplete, false);
});

test('rejects invalid structured output and uses an explicit mock fallback', async () => {
  assert.throws(
    () => parseGeminiDecision('{"componentId":"unknown"}'),
    InvalidGeminiDecisionError,
  );
  assert.throws(
    () => parseGeminiDecision(decision({
      configurationPatch: { token: 'ghp_123456789012345678901234567890AB' },
    })),
    InvalidGeminiDecisionError,
  );
  const response = await providerWithResponse('not JSON')
    .respond(createRequest('What is the weather?'));

  assert.match(response.message, /used the mock agent instead/i);
});

test('falls back to the mock provider when the Gemini request fails', async () => {
  const provider = new GeminiAgentProvider({
    generateResponseText: async () => {
      throw new Error('test API failure');
    },
  });
  const response = await provider.respond(createRequest('What is the weather?'));

  assert.match(response.message, /used the mock agent instead/i);
});

test('keeps canonical workflow state unchanged until form submission', async () => {
  const request = createRequest('Retrieve closed GitHub issues');
  const originalContext = structuredClone(request.integrationContext);
  const originalConfiguration = getConfigurationsFromIntegrationContext(request.integrationContext);
  const response = await providerWithResponse(decision()).respond(request);

  assert.deepEqual(request.integrationContext, originalContext);
  assert.equal(response.conversationState.github.issueState, 'open');
  assert.equal(
    getConfigurationsFromIntegrationContext(response.conversationState).github.issues?.state,
    originalConfiguration.github.issues?.state,
  );
  assert.equal(response.component?.props?.state, 'closed');
});

test('does not send GitHub tokens to the Gemini prompt', async () => {
  let promptText = '';
  const provider = new GeminiAgentProvider({
    generateResponseText: async (prompt) => {
      promptText = prompt;
      return decision();
    },
  });
  const request = createRequest('Retrieve GitHub issues');
  request.history.push({
    role: 'user',
    content: 'My GitHub access token: opaque-unprefixed-secret-value',
  });
  await provider.respond(request);

  assert.equal(promptText.includes('ghp_123456789012345678901234567890AB'), false);
  assert.equal(promptText.includes('opaque-unprefixed-secret-value'), false);
});

test('does not add GitHub prerequisites to a Google Sheets connection request', async () => {
  const response = await providerWithResponse(decision({
    intent: 'select_component',
    componentId: 'google-sheets-connection',
    configurationPatch: {},
  })).respond({
    history: [{ role: 'user', content: 'Configure my Google Sheets connection' }],
    configurations: { github: {}, googleSheets: {} },
    integrationContext: { github: {}, googleSheets: {} },
  });

  assert.equal(response.component?.componentId, 'google-sheets-connection');
  assert.equal(response.workflow.steps.some((step) => step.componentId === 'github-connection'), false);
});

test('reports the configured runtime provider to the UI', async () => {
  const provider = new GeminiAgentProvider({
    generateResponseText: async () => decision(),
  });
  const server = createAgentHttpServer(provider);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/api/agent/status`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { provider: 'gemini' });
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});
