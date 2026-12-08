import type {
  AgentApiResponse,
  AgentProviderName,
  AgentRequest,
} from '../types/AgentTypes';

const registeredComponentIds = new Set([
  'github-connection',
  'github-issues',
  'google-sheets-connection',
  'sheets-destination',
  'sheets-field-mapping',
  'workflow-review',
  'workflow-execution',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAgentResponse(value: unknown): value is AgentApiResponse {
  if (!isRecord(value)
    || typeof value.message !== 'string'
    || (value.provider !== 'mock' && value.provider !== 'gemini')
    || typeof value.conversationComplete !== 'boolean'
    || !isRecord(value.conversationState)
    || !isRecord(value.conversationState.github)
    || !isRecord(value.conversationState.googleSheets)
    || !isRecord(value.workflow)
    || !Array.isArray(value.workflow.steps)
    || typeof value.workflow.complete !== 'boolean'
    || (value.workflow.readyForExecution !== undefined && typeof value.workflow.readyForExecution !== 'boolean')
    || (value.conversationState.workflowReady !== undefined && typeof value.conversationState.workflowReady !== 'boolean')
    || !Array.isArray(value.missingInformation)
    || !value.missingInformation.every((item) => typeof item === 'string')) {
    return false;
  }
  return value.component === undefined || (
    isRecord(value.component)
    && typeof value.component.componentId === 'string'
    && registeredComponentIds.has(value.component.componentId)
    && (value.component.props === undefined || isRecord(value.component.props))
  );
}

function isAgentProviderName(value: unknown): value is AgentProviderName {
  return value === 'mock' || value === 'gemini';
}

export async function getAgentProvider(): Promise<AgentProviderName> {
  const response = await fetch('/api/agent/status', { headers: { Accept: 'application/json' } });
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`The agent status API returned an invalid response (HTTP ${response.status}).`);
  }
  if (!response.ok) {
    const message = isRecord(payload) && typeof payload.error === 'string'
      ? payload.error
      : `The agent status request failed (HTTP ${response.status}).`;
    throw new Error(message);
  }
  if (!isRecord(payload) || !isAgentProviderName(payload.provider)) {
    throw new Error('The agent status API returned an invalid provider.');
  }
  return payload.provider;
}

function redactGitHubToken(request: AgentRequest): AgentRequest {
  const contextToken = request.integrationContext.github.connection?.token;
  const configurationToken = request.configurations.github.connection?.token;
  const submittedToken = request.latestSubmission?.componentId === 'github-connection'
    ? request.latestSubmission.values.token
    : undefined;
  const hasToken = Boolean(contextToken || configurationToken || submittedToken);
  const blankConnection = request.integrationContext.github.connection
    ? { ...request.integrationContext.github.connection, token: '' }
    : undefined;
  const blankConfiguration = request.configurations.github.connection
    ? { ...request.configurations.github.connection, token: '' }
    : undefined;
  const latestSubmission = request.latestSubmission?.componentId === 'github-connection'
    ? {
      ...request.latestSubmission,
      values: { ...request.latestSubmission.values, token: '' },
    }
    : request.latestSubmission;

  return {
    ...request,
    githubTokenConfigured: hasToken,
    integrationContext: {
      ...request.integrationContext,
      github: {
        ...request.integrationContext.github,
        ...(blankConnection ? { connection: blankConnection } : {}),
      },
    },
    configurations: {
      ...request.configurations,
      github: {
        ...request.configurations.github,
        ...(blankConfiguration ? { connection: blankConfiguration } : {}),
      },
    },
    ...(latestSubmission ? { latestSubmission } : {}),
  };
}

function restoreLocalToken(response: AgentApiResponse, request: AgentRequest): AgentApiResponse {
  const token = request.integrationContext.github.connection?.token
    ?? request.configurations.github.connection?.token
    ?? (request.latestSubmission?.componentId === 'github-connection'
      ? request.latestSubmission.values.token
      : undefined);

  if (!token) return response;

  const conversationState = response.conversationState;
  const restoredState = conversationState?.github.connection
    ? {
      ...conversationState,
      github: {
        ...conversationState.github,
        connection: { ...conversationState.github.connection, token },
      },
    }
    : conversationState;
  const component = response.component?.componentId === 'github-connection'
    ? {
      ...response.component,
      props: {
        ...response.component.props,
        token,
      },
    }
    : response.component;

  return {
    ...response,
    ...(restoredState ? { conversationState: restoredState } : {}),
    ...(component ? { component } : {}),
  };
}

export async function requestAgent(request: AgentRequest): Promise<AgentApiResponse> {
  const response = await fetch('/api/agent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(redactGitHubToken(request)),
  });

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`The agent API returned an invalid response (HTTP ${response.status}).`);
  }

  if (!response.ok) {
    const message = isRecord(payload) && typeof payload.error === 'string'
      ? payload.error
      : `The agent API request failed (HTTP ${response.status}).`;
    throw new Error(message);
  }
  if (!isAgentResponse(payload)) {
    throw new Error('The agent API returned an invalid response format.');
  }

  return restoreLocalToken(payload, request);
}
