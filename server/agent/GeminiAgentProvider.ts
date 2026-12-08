import { GoogleGenAI } from '@google/genai';
import { githubIssueSourceFields } from '../../src/data/mockData.ts';
import { componentMetadata, getComponentMetadataById } from '../../src/registry/componentMetadata.ts';
import { getWorkflowState, updateIntegrationContext } from '../../src/services/mockAgentService.ts';
import type {
  AgentApiResponse,
  AgentRequest,
  AgentContext,
  ConversationTurn,
} from '../../src/types/AgentTypes.ts';
import type { ComponentId, GitHubIssueSourceField } from '../../src/types/ComponentTypes.ts';
import { MockAgentProvider } from './MockAgentProvider.ts';
import type { AgentProvider } from './AgentProvider.ts';

const componentIds = componentMetadata.map((component) => component.componentId);
const intentValues = [
  'select_component',
  'update_configuration',
  'review_workflow',
  'execute_simulation',
  'clarification',
  'unrelated',
] as const;

const decisionSchema = {
  type: 'object',
  properties: {
    intent: { type: 'string', enum: [...intentValues] },
    componentId: { type: 'string', enum: [...componentIds, 'none'] },
    configurationPatch: {
      type: 'object',
      properties: {
        connectionName: { type: 'string' },
        account: { type: 'string' },
        authMethod: { type: 'string' },
        repository: { type: 'string' },
        state: { type: 'string', enum: ['open', 'closed', 'all'] },
        labels: { type: 'string' },
        assignee: { type: 'string' },
        limit: { type: 'integer' },
        email: { type: 'string' },
        spreadsheet: { type: 'string' },
        worksheet: { type: 'string' },
        range: { type: 'string' },
        writeMode: { type: 'string', enum: ['append', 'update'] },
        fieldMappings: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              sourceField: {
                type: 'string',
                enum: githubIssueSourceFields.map((field) => field.value),
              },
              destinationColumn: { type: 'string' },
            },
            required: ['sourceField', 'destinationColumn'],
            additionalProperties: false,
          },
        },
      },
      additionalProperties: false,
    },
    clarification: { type: 'string' },
    response: { type: 'string' },
  },
  required: ['intent', 'componentId', 'configurationPatch', 'clarification', 'response'],
  additionalProperties: false,
};

type GeminiIntent = typeof intentValues[number];

export interface GeminiDecision {
  intent: GeminiIntent;
  componentId: ComponentId | null;
  configurationPatch: Record<string, unknown>;
  clarification: string;
  response: string;
}

export class InvalidGeminiDecisionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidGeminiDecisionError';
  }
}

type ResponseTextGenerator = (prompt: string) => Promise<string>;

interface GeminiAgentProviderOptions {
  apiKey?: string;
  model?: string;
  generateResponseText?: ResponseTextGenerator;
  fallbackProvider?: AgentProvider;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getSafeErrorDescription(error: unknown) {
  if (!(error instanceof Error)) return 'unknown error';
  const status = isRecord(error) && typeof error.status === 'number'
    ? ` HTTP ${error.status}`
    : '';
  return `${error.name}${status}`;
}

function requireString(
  value: unknown,
  field: string,
  allowEmpty = false,
): string {
  if (typeof value !== 'string' || value.length > 500 || (!allowEmpty && !value.trim())) {
    throw new InvalidGeminiDecisionError(`Invalid value for ${field}.`);
  }
  if (/^(?:gh[pousr]_|github_pat_)/i.test(value.trim())) {
    throw new InvalidGeminiDecisionError('Configuration patch must not contain GitHub credentials.');
  }
  return value;
}

function isComponentId(value: unknown): value is ComponentId {
  return typeof value === 'string'
    && componentMetadata.some((component) => component.componentId === value);
}

function validateConfigurationPatch(
  componentId: ComponentId,
  value: unknown,
): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new InvalidGeminiDecisionError('Configuration patch must be an object.');
  }

  const allowedFields: Record<ComponentId, string[]> = {
    'github-connection': ['connectionName', 'account', 'authMethod'],
    'github-issues': ['repository', 'state', 'labels', 'assignee', 'limit'],
    'google-sheets-connection': ['connectionName', 'authMethod', 'email', 'spreadsheet', 'worksheet'],
    'sheets-destination': ['spreadsheet', 'worksheet', 'range', 'writeMode'],
    'sheets-field-mapping': ['fieldMappings'],
    'workflow-review': [],
    'workflow-execution': [],
  };
  const patch = value;
  if (Object.keys(patch).some((field) => !allowedFields[componentId].includes(field))) {
    throw new InvalidGeminiDecisionError('Configuration patch contains an unsupported field.');
  }

  const result: Record<string, unknown> = {};
  const validateTextFields = (fields: string[], emptyFields: string[] = []) => {
    fields.forEach((field) => {
      if (patch[field] !== undefined) {
        result[field] = requireString(patch[field], field, emptyFields.includes(field));
      }
    });
  };

  switch (componentId) {
    case 'github-connection':
      validateTextFields(['connectionName', 'account']);
      if (patch.authMethod !== undefined) {
        if (patch.authMethod !== 'personal-access-token') {
          throw new InvalidGeminiDecisionError('Unsupported GitHub authentication method.');
        }
        result.authMethod = patch.authMethod;
      }
      break;
    case 'github-issues':
      validateTextFields(['repository'], []);
      validateTextFields(['labels', 'assignee'], ['labels', 'assignee']);
      if (patch.state !== undefined) {
        if (!['open', 'closed', 'all'].includes(String(patch.state))) {
          throw new InvalidGeminiDecisionError('Unsupported GitHub issue state.');
        }
        result.state = patch.state;
      }
      if (patch.limit !== undefined) {
        if (!Number.isInteger(patch.limit) || Number(patch.limit) < 1 || Number(patch.limit) > 1000) {
          throw new InvalidGeminiDecisionError('Issue limit must be an integer from 1 to 1000.');
        }
        result.limit = patch.limit;
      }
      break;
    case 'google-sheets-connection':
      validateTextFields(['connectionName', 'spreadsheet', 'worksheet']);
      if (patch.authMethod !== undefined) {
        if (!['oauth', 'service-account'].includes(String(patch.authMethod))) {
          throw new InvalidGeminiDecisionError('Unsupported Google Sheets authentication method.');
        }
        result.authMethod = patch.authMethod;
      }
      if (patch.email !== undefined) {
        const email = requireString(patch.email, 'email');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          throw new InvalidGeminiDecisionError('Google account email is invalid.');
        }
        result.email = email;
      }
      break;
    case 'sheets-destination':
      validateTextFields(['spreadsheet', 'worksheet']);
      if (patch.range !== undefined) {
        const range = requireString(patch.range, 'range', true);
        if (range && !/^[A-Za-z]{1,3}\d+(?::[A-Za-z]{1,3}\d+)?$/.test(range)) {
          throw new InvalidGeminiDecisionError('Destination range is invalid.');
        }
        result.range = range;
      }
      if (patch.writeMode !== undefined) {
        if (!['append', 'update'].includes(String(patch.writeMode))) {
          throw new InvalidGeminiDecisionError('Unsupported Sheets write behavior.');
        }
        result.writeMode = patch.writeMode;
      }
      break;
    case 'sheets-field-mapping':
      if (patch.fieldMappings !== undefined) {
        if (!Array.isArray(patch.fieldMappings)) {
          throw new InvalidGeminiDecisionError('Field mappings must be an array.');
        }
        const mappings = patch.fieldMappings.map((item) => {
          if (!isRecord(item)
            || Object.keys(item).some((key) => !['sourceField', 'destinationColumn'].includes(key))) {
            throw new InvalidGeminiDecisionError('Field mapping contains unsupported properties.');
          }
          const sourceField = item.sourceField;
          if (typeof sourceField !== 'string'
            || !githubIssueSourceFields.some((field) => field.value === sourceField)) {
            throw new InvalidGeminiDecisionError('Field mapping source is not supported.');
          }
          return {
            sourceField: sourceField as GitHubIssueSourceField,
            destinationColumn: requireString(item.destinationColumn, 'destinationColumn'),
          };
        });
        const sources = mappings.map((mapping) => mapping.sourceField);
        const columns = mappings.map((mapping) => mapping.destinationColumn.trim().toLowerCase());
        if (new Set(sources).size !== sources.length || new Set(columns).size !== columns.length) {
          throw new InvalidGeminiDecisionError('Field mappings must have unique sources and columns.');
        }
        result.fieldMappings = mappings;
      }
      break;
    case 'workflow-review':
    case 'workflow-execution':
      break;
  }
  return result;
}

export function parseGeminiDecision(responseText: string): GeminiDecision {
  let value: unknown;
  try {
    value = JSON.parse(responseText);
  } catch {
    throw new InvalidGeminiDecisionError('Gemini response was not valid JSON.');
  }
  const allowedResponseFields = ['intent', 'componentId', 'configurationPatch', 'clarification', 'response'];
  if (!isRecord(value)
    || Object.keys(value).some((field) => !allowedResponseFields.includes(field))
    || !intentValues.includes(value.intent as GeminiIntent)
    || typeof value.componentId !== 'string'
    || !isRecord(value.configurationPatch)
    || typeof value.clarification !== 'string'
    || typeof value.response !== 'string'
    || !value.response.trim()
    || value.response.length > 1000
    || value.clarification.length > 500) {
    throw new InvalidGeminiDecisionError('Gemini response did not match the decision schema.');
  }

  const intent = value.intent as GeminiIntent;
  const componentId = value.componentId === 'none'
    ? null
    : isComponentId(value.componentId) ? value.componentId : undefined;
  if (componentId === undefined) {
    throw new InvalidGeminiDecisionError('Gemini selected a component outside the catalog.');
  }
  if (intent === 'clarification' || intent === 'unrelated') {
    if (componentId !== null || Object.keys(value.configurationPatch).length > 0) {
      throw new InvalidGeminiDecisionError('Clarification and unrelated decisions cannot select or edit a component.');
    }
    if (intent === 'clarification' && !value.clarification.trim()) {
      throw new InvalidGeminiDecisionError('Gemini clarification must include a question.');
    }
    if (intent === 'unrelated' && value.clarification.trim()) {
      throw new InvalidGeminiDecisionError('Unrelated decisions cannot include a clarification question.');
    }
    return {
      intent,
      componentId: null,
      configurationPatch: {},
      clarification: value.clarification,
      response: value.response,
    };
  }
  if (!componentId) {
    throw new InvalidGeminiDecisionError('Gemini must select a catalog component for this intent.');
  }
  if ((intent === 'review_workflow' && componentId !== 'workflow-review')
    || (intent === 'execute_simulation' && componentId !== 'workflow-execution')) {
    throw new InvalidGeminiDecisionError('Intent does not match the selected component.');
  }

  const definition = getComponentMetadataById(componentId);
  if (!definition || definition.dependsOn.some((dependency) => !isComponentId(dependency))) {
    throw new InvalidGeminiDecisionError('Selected component dependencies are not valid.');
  }

  return {
    intent,
    componentId,
    configurationPatch: validateConfigurationPatch(componentId, value.configurationPatch),
    clarification: value.clarification,
    response: value.response,
  };
}

function redactSensitiveText(text: string) {
  return text
    .replace(/\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/gi, '[redacted GitHub token]')
    .replace(
      /((?:github\s+)?(?:(?:personal|access|personal access)\s+)?token\s*(?:is|=|:|set to)\s*)["'`]?\S+/gi,
      '$1[redacted]',
    );
}

function getSafeConfiguration(request: AgentRequest) {
  const githubConnection = request.configurations.github.connection;
  const sheetsConnection = request.configurations.googleSheets.connection;
  return {
    github: {
      connection: githubConnection
        ? {
          configured: Boolean(request.githubTokenConfigured),
          account: githubConnection.account,
          authMethod: githubConnection.authMethod,
        }
        : null,
      issues: request.configurations.github.issues ?? null,
    },
    googleSheets: {
      connection: sheetsConnection
        ? {
          connectionName: sheetsConnection.connectionName,
          authMethod: sheetsConnection.authMethod,
          spreadsheet: sheetsConnection.spreadsheet,
          worksheet: sheetsConnection.worksheet,
        }
        : null,
      destination: request.configurations.googleSheets.destination ?? null,
      fieldMapping: request.configurations.googleSheets.fieldMapping ?? null,
    },
    workflowReview: request.configurations.workflowReview ?? null,
    workflowExecution: request.configurations.workflowExecution
      ? { completed: true }
      : null,
  };
}

function buildPrompt(request: AgentRequest, latestUserText: string): string {
  const integrationContext = updateIntegrationContext(request.integrationContext, latestUserText);
  const context: AgentContext = { ...request, integrationContext };
  const workflow = getWorkflowState(context);
  const workflowStatus = {
    goal: workflow.goal,
    complete: workflow.complete,
    readyForExecution: workflow.readyForExecution,
    simulationCompleted: workflow.simulationCompleted,
    steps: workflow.steps.map((step) => ({
      componentId: step.componentId,
      status: step.status,
      dependsOn: step.dependsOn,
      missingInformation: step.missingInformation,
    })),
  };
  const catalog = componentMetadata.map((component) => ({
    componentId: component.componentId,
    name: component.name,
    description: component.description,
    supportedIntents: component.supportedIntents,
    requiredFields: component.requiredFields,
    optionalFields: component.optionalFields,
    outputConfiguration: component.outputConfiguration,
    dependsOn: component.dependsOn,
  }));
  const history: ConversationTurn[] = request.history.slice(-12).map((turn) => ({
    role: turn.role,
    content: redactSensitiveText(turn.content).slice(-4000),
  }));

  return [
    'You classify user requests for a mock GitHub Issues to Google Sheets workflow.',
    'Return only the required JSON decision. Choose componentId only from the supplied catalog, or "none".',
    'Use configurationPatch only for explicitly requested values and only for the selected component.',
    'If intent is ambiguous, set intent to "clarification", componentId to "none", use an empty patch, and ask one concise question.',
    'A completed workflow does not end the conversation; configuration changes should reopen the matching existing component.',
    'Never select workflow-execution unless the latest user message explicitly asks to run or rerun the simulation.',
    'When the latest message asks to change configuration, do not select workflow-execution, even if a previous simulation completed.',
    'For a standalone Google Sheets destination or field-mapping request, do not add GitHub steps unless the user requested a GitHub workflow.',
    'Do not invent configuration values, credentials, tokens, or component IDs.',
    'Never claim a proposed change is saved; changes persist only after the user submits the form.',
    'Do not perform external API calls or claim that GitHub or Google Sheets was contacted.',
    JSON.stringify({
      conversation: history,
      latestUserMessage: redactSensitiveText(latestUserText).slice(-4000),
      componentCatalog: catalog,
      currentConfiguration: getSafeConfiguration(request),
      workflowStatus,
      githubTokenConfigured: Boolean(request.githubTokenConfigured),
    }),
  ].join('\n\n');
}

function explicitlyRequestsSimulation(text: string) {
  return /\b(?:run|rerun|re-run|repeat|execute|start)\b[\w\s'-]{0,40}\bsimulation\b/i.test(text)
    || /\bsimulation\b[\w\s'-]{0,30}\b(?:again|once more|repeat)\b/i.test(text);
}

function getPreferredPlannerIntent(componentId: ComponentId, preferEdit: boolean) {
  const intents = getComponentMetadataById(componentId)?.supportedIntents ?? [];
  const editAction = /\b(configure|change|edit|review|run|simulate)\b/i;
  const neutralIntent = intents.find((intent) => !editAction.test(intent));
  const editIntent = intents.find((intent) => editAction.test(intent));
  return (preferEdit ? editIntent : neutralIntent) ?? neutralIntent ?? editIntent ?? intents[0];
}

function getDependencyIds(componentId: ComponentId, ids = new Set<ComponentId>()): Set<ComponentId> {
  const dependencies = getComponentMetadataById(componentId)?.dependsOn ?? [];
  dependencies.forEach((dependency) => {
    if (!ids.has(dependency)) {
      ids.add(dependency);
      getDependencyIds(dependency, ids);
    }
  });
  return ids;
}

function assertPlannerHonorsDependencies(
  response: AgentApiResponse,
  requestedComponentId: ComponentId,
) {
  const selectedComponentId = response.component?.componentId;
  if (!selectedComponentId) return;
  const allowed = getDependencyIds(requestedComponentId);
  allowed.add(requestedComponentId);
  if (!allowed.has(selectedComponentId)) {
    throw new InvalidGeminiDecisionError('Workflow planner selected a component outside the dependency chain.');
  }
  const selectedStep = response.workflow.steps.find((step) => step.componentId === selectedComponentId);
  if (selectedStep && !selectedStep.dependsOn.every((dependency) => (
    response.workflow.steps.find((step) => step.componentId === dependency)?.status === 'completed'
  ))) {
    throw new InvalidGeminiDecisionError('Workflow planner selected a component before its dependencies completed.');
  }
}

function toFormProps(componentId: ComponentId, patch: Record<string, unknown>) {
  const props = { ...patch };
  if (componentId === 'github-issues' && typeof props.limit === 'number') {
    props.limit = String(props.limit);
  }
  if (componentId === 'sheets-field-mapping' && Array.isArray(props.fieldMappings)) {
    props.fieldMappings = props.fieldMappings.map((mapping) => (
      isRecord(mapping) ? { ...mapping } : mapping
    ));
  }
  return props;
}

export class GeminiAgentProvider implements AgentProvider {
  readonly providerName = 'gemini' as const;

  private readonly model: string;
  private readonly generateResponseText: ResponseTextGenerator;
  private readonly fallbackProvider: AgentProvider;
  private readonly mockProvider: MockAgentProvider;

  constructor(options: GeminiAgentProviderOptions = {}) {
    this.model = options.model ?? process.env.GEMINI_MODEL ?? 'gemini-3.6-flash';
    this.fallbackProvider = options.fallbackProvider ?? new MockAgentProvider();
    this.mockProvider = this.fallbackProvider instanceof MockAgentProvider
      ? this.fallbackProvider
      : new MockAgentProvider();

    if (options.generateResponseText) {
      this.generateResponseText = options.generateResponseText;
      return;
    }

    const apiKey = options.apiKey ?? process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is required when AGENT_PROVIDER=gemini.');
    }
    const client = new GoogleGenAI({ apiKey });
    this.generateResponseText = async (prompt) => {
      const response = await client.models.generateContent({
        model: this.model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseJsonSchema: decisionSchema,
          temperature: 0,
        },
      });
      if (typeof response.text !== 'string') {
        throw new InvalidGeminiDecisionError('Gemini returned no structured response.');
      }
      return response.text;
    };
  }

  async respond(request: AgentRequest): Promise<AgentApiResponse> {
    if (request.latestSubmission) {
      const response = await this.fallbackProvider.respond(request);
      return { ...response, provider: this.providerName };
    }
    const latestUserText = [...request.history].reverse()
      .find((turn) => turn.role === 'user')?.content ?? '';

    let decision: GeminiDecision;
    try {
      const responseText = await this.generateResponseText(buildPrompt(request, latestUserText));
      decision = parseGeminiDecision(responseText);
      if (decision.componentId === 'workflow-execution' && !explicitlyRequestsSimulation(latestUserText)) {
        throw new InvalidGeminiDecisionError(
          'Workflow execution requires an explicit simulation request in the latest message.',
        );
      }
    } catch (error) {
      const invalidOutput = error instanceof InvalidGeminiDecisionError;
      const failureType = invalidOutput ? 'invalid model output' : 'API failure';
      console.warn(`Gemini ${failureType} (${getSafeErrorDescription(error)}); using MockAgentProvider fallback.`);
      const fallbackResponse = await this.fallbackProvider.respond(request);
      return {
        ...fallbackResponse,
        provider: this.fallbackProvider.providerName,
        message: invalidOutput
          ? `Gemini returned an invalid decision, so I used the mock agent instead. ${fallbackResponse.message}`
          : `The Gemini API was unavailable, so I used the mock agent instead. ${fallbackResponse.message}`,
      };
    }

    if (decision.intent === 'clarification' || decision.intent === 'unrelated') {
      const currentResponse = await this.mockProvider.respond(request);
      return {
        ...currentResponse,
        provider: this.providerName,
        message: decision.response,
        component: undefined,
        componentStatus: undefined,
        clarification: decision.intent === 'clarification' ? decision.clarification : undefined,
        conversationComplete: false,
      };
    }

    const componentId = decision.componentId;
    if (!componentId) {
      throw new InvalidGeminiDecisionError('Actionable decision has no component ID.');
    }
    const originalLatestUserText = latestUserText;
    const updatedContext = updateIntegrationContext(request.integrationContext, originalLatestUserText);
    const neutralIntent = getPreferredPlannerIntent(componentId, false);
    const neutralRequest: AgentRequest = {
      ...request,
      integrationContext: updatedContext,
      history: [
        ...request.history,
        { role: 'user' as const, content: neutralIntent ?? componentId },
      ],
    };
    const workflow = getWorkflowState(neutralRequest);
    const dependenciesReady = (getComponentMetadataById(componentId)?.dependsOn ?? []).every((dependency) => (
      workflow.steps.find((step) => step.componentId === dependency)?.status === 'completed'
    ));
    const targetHasConfiguration = workflow.steps.find((step) => step.componentId === componentId)
      ?.configuration !== undefined;
    const plannerIntent = dependenciesReady && targetHasConfiguration
      ? getPreferredPlannerIntent(componentId, true) ?? neutralIntent
      : neutralIntent;
    const plannerRequest = componentId === 'workflow-execution'
      && dependenciesReady
      && explicitlyRequestsSimulation(latestUserText)
      ? { ...request, integrationContext: updatedContext }
      : plannerIntent === neutralIntent
        ? neutralRequest
        : {
          ...neutralRequest,
          history: [
            ...request.history,
            { role: 'user' as const, content: plannerIntent ?? componentId },
          ],
        };
    const plannedResponse = await this.mockProvider.respond(plannerRequest);
    assertPlannerHonorsDependencies(plannedResponse, componentId);

    if (plannedResponse.component?.componentId !== componentId) {
      return { ...plannedResponse, provider: this.providerName };
    }

    return {
      ...plannedResponse,
      provider: this.providerName,
      message: `${decision.response} Review the proposed values in the form and submit to save them.`,
      component: {
        ...plannedResponse.component,
        props: {
          ...plannedResponse.component.props,
          ...toFormProps(componentId, decision.configurationPatch),
        },
      },
    };
  }
}
