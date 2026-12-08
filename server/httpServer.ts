import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AgentProvider } from './agent/AgentProvider.ts';
import type { AgentRequest } from '../src/types/AgentTypes.ts';
import type { ComponentId } from '../src/types/ComponentTypes.ts';

const maxRequestBytes = 1_000_000;
const componentIds: ComponentId[] = [
  'github-connection',
  'github-issues',
  'google-sheets-connection',
  'sheets-destination',
  'sheets-field-mapping',
  'workflow-review',
  'workflow-execution',
];

class RequestError extends Error {
  readonly statusCode: number;

  constructor(
    message: string,
    statusCode: number,
  ) {
    super(message);
    this.statusCode = statusCode;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAgentRequest(value: unknown): value is AgentRequest {
  if (!isRecord(value)
    || !Array.isArray(value.history)
    || !isRecord(value.integrationContext)
    || !isRecord(value.configurations)
    || !isRecord(value.integrationContext.github)
    || !isRecord(value.integrationContext.googleSheets)
    || !isRecord(value.configurations.github)
    || !isRecord(value.configurations.googleSheets)) {
    return false;
  }
  if (!value.history.every((turn) => (
    isRecord(turn)
    && (turn.role === 'user' || turn.role === 'assistant')
    && typeof turn.content === 'string'
  ))) {
    return false;
  }
  if (value.githubTokenConfigured !== undefined && typeof value.githubTokenConfigured !== 'boolean') {
    return false;
  }
  if (value.integrationContext.workflowReady !== undefined && typeof value.integrationContext.workflowReady !== 'boolean') {
    return false;
  }
  if (value.latestSubmission !== undefined) {
    if (!isRecord(value.latestSubmission)
      || typeof value.latestSubmission.componentId !== 'string'
      || !componentIds.includes(value.latestSubmission.componentId as ComponentId)
      || !isRecord(value.latestSubmission.values)
      || (value.latestSubmission.summary !== undefined && typeof value.latestSubmission.summary !== 'string')
      || !Object.values(value.latestSubmission.values).every((item) => typeof item === 'string')) {
      return false;
    }
  }
  return true;
}

async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  let body = '';
  for await (const chunk of request) {
    body += chunk.toString();
    if (Buffer.byteLength(body, 'utf8') > maxRequestBytes) {
      throw new RequestError('The request body is too large.', 413);
    }
  }

  try {
    return JSON.parse(body);
  } catch {
    throw new RequestError('Request body must be valid JSON.', 400);
  }
}

function sendJson(response: import('node:http').ServerResponse, statusCode: number, body: unknown) {
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify(body));
}

export function createAgentHttpServer(provider: AgentProvider): Server {
  return createServer(async (request, response) => {
    if (request.url === '/api/agent/status') {
      if (request.method !== 'GET') {
        response.setHeader('Allow', 'GET');
        sendJson(response, 405, { error: 'Only GET requests are supported.' });
        return;
      }
      sendJson(response, 200, { provider: provider.providerName });
      return;
    }
    if (request.url !== '/api/agent') {
      sendJson(response, 404, { error: 'Route not found.' });
      return;
    }
    if (request.method !== 'POST') {
      response.setHeader('Allow', 'POST');
      sendJson(response, 405, { error: 'Only POST requests are supported.' });
      return;
    }
    if (!request.headers['content-type']?.includes('application/json')) {
      sendJson(response, 415, { error: 'Content-Type must be application/json.' });
      return;
    }

    try {
      const body = await readJsonBody(request);
      if (!isAgentRequest(body)) {
        sendJson(response, 400, { error: 'The agent request is missing required conversation state.' });
        return;
      }
      const agentResponse = await provider.respond(body);
      sendJson(response, 200, agentResponse);
    } catch (error) {
      if (error instanceof RequestError) {
        sendJson(response, error.statusCode, { error: error.message });
        return;
      }
      console.error('Agent API request failed:', error);
      sendJson(response, 500, { error: 'The agent could not process this request.' });
    }
  });
}
