import { githubIssueSourceFields, issueLabels, repositories, spreadsheets } from '../data/mockData.ts';
import { componentMetadata, getComponentMetadataById } from '../registry/componentMetadata.ts';
import { getWorkflowExecutionData } from './workflowSimulation.ts';
import type {
  AgentContext,
  AgentResponse,
  ConversationTurn,
  IntegrationContext,
  IntegrationConfigurationState,
  IntegrationWorkflowState,
} from '../types/AgentTypes.ts';
import type {
  CatalogFormInitialValues,
  ComponentId,
  ComponentLifecycleStatus,
  WorkflowReviewData,
} from '../types/ComponentTypes.ts';

const promptForComponent: Record<ComponentId, string> = {
  'github-connection': 'Let’s configure a GitHub connection for the repositories you want to use.',
  'github-issues': 'Let’s choose the repository and issue filters to retrieve.',
  'google-sheets-connection': 'Let’s configure a Google Sheets connection for the destination.',
  'sheets-destination': 'Let’s choose the spreadsheet and worksheet that should receive the issues.',
  'sheets-field-mapping': 'Let’s map the GitHub issue fields to Google Sheets columns.',
  'workflow-review': 'Review the configuration and confirm it is ready for execution.',
  'workflow-execution': 'Run a local simulation of issue retrieval and the prepared Sheets rows.',
};

const componentNames: Record<ComponentId, string> = {
  'github-connection': 'GitHub connection',
  'github-issues': 'GitHub issue filters',
  'google-sheets-connection': 'Google Sheets connection',
  'sheets-destination': 'Sheets destination',
  'sheets-field-mapping': 'Sheets field mappings',
  'workflow-review': 'workflow review',
  'workflow-execution': 'workflow simulation',
};

function getUserTurns(history: ConversationTurn[]) {
  return history.filter((turn) => turn.role === 'user');
}

function getLatestUserText(history: ConversationTurn[]) {
  const turns = getUserTurns(history);
  return turns[turns.length - 1]?.content.trim() ?? '';
}

function getRecentUserText(history: ConversationTurn[]) {
  return getUserTurns(history).map((turn) => turn.content).reverse().join('\n');
}

const intentStopWords = new Set(['a', 'an', 'and', 'for', 'in', 'my', 'of', 'the', 'to', 'with']);

function getIntentTokens(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .map((token) => token === 'starting' ? 'start' : token)
    .filter((token) => token && !intentStopWords.has(token));
}

function matchesSupportedIntent(text: string, supportedIntent: string) {
  const textTokens = new Set(getIntentTokens(text));
  const intentTokens = getIntentTokens(supportedIntent);
  return intentTokens.length > 0 && intentTokens.every((token) => textTokens.has(token));
}

function getIntentComponent(text: string): ComponentId | undefined {
  return componentMetadata.find((definition) => (
    definition.supportedIntents.some((intent) => matchesSupportedIntent(text, intent))
  ))?.componentId;
}

function extractConversationIntent(text: string) {
  const result: {
    goal?: IntegrationContext['goal'];
    github: Partial<IntegrationContext['github']>;
    googleSheets: Partial<IntegrationContext['googleSheets']>;
  } = { github: {}, googleSheets: {} };

  const normalizedText = text.toLowerCase();
  const mentionsIssues = /\bissues?\b/i.test(text);
  const mentionsGitHub = /\bgithub\b|\brepository\b|\brepositories\b|\brepo\b|\brepos\b/i.test(text);
  const mentionsSheets = /\bgoogle\s*sheets?\b|\bspreadsheets?\b|\bworksheets?\b|\bsheets?\b/i.test(text);
  const hasRetrievalAction = /\b(get|retrieve|fetch|pull|sync|track|save|store|write|export)\b/i.test(text);
  if (mentionsIssues && mentionsGitHub && mentionsSheets) {
    result.goal = 'github-issues-to-google-sheets';
  } else if (mentionsIssues && mentionsGitHub && hasRetrievalAction) {
    result.goal = 'github-issues';
  } else if (mentionsSheets && /\b(save|store|write|export|destination|connect)\b/i.test(text)) {
    result.goal = 'google-sheets';
  }

  const knownRepository = repositories.find((item) => (
    normalizedText.includes(item.value.toLowerCase())
    || normalizedText.includes(item.label.toLowerCase())
  ));
  const repositoryMatch = text.match(
    /\b(?:my|the|use|from|in)?\s*(?:github\s+)?(?:repositories|repository|repos|repo)\s*(?:is|are|called|named|to|as|:|=)\s*["'`]?([a-z0-9](?:[a-z0-9_.-]*[a-z0-9])?(?:\/[a-z0-9](?:[a-z0-9_.-]*[a-z0-9])?)?)/i,
  );
  const repositoryAfterUse = text.match(
    /\buse\s+["'`]?([a-z0-9](?:[a-z0-9_.-]*[a-z0-9])?(?:\/[a-z0-9](?:[a-z0-9_.-]*[a-z0-9])?)?)\s+as\s+(?:my\s+)?(?:github\s+)?(?:repository|repo)\b/i,
  );
  const repositoryAfterFrom = mentionsIssues && mentionsGitHub
    ? text.match(/\bfrom\s+(?:the\s+)?(?!github\b|google\b|sheets?\b)([a-z0-9](?:[a-z0-9_.-]*[a-z0-9])?(?:\/[a-z0-9](?:[a-z0-9_.-]*[a-z0-9])?)?)/i)
    : null;
  const repository = repositoryMatch?.[1] ?? repositoryAfterUse?.[1] ?? repositoryAfterFrom?.[1];
  if (knownRepository) result.github.repository = knownRepository.value;
  else if (repository) result.github.repository = repository;

  if (/\b(?:both\s+open\s+and\s+closed|open\s+and\s+closed)\s+issues?\b/i.test(text)
    || /\ball\s+(?:issue\s+)?states?\b/i.test(text)) {
    result.github.issueState = 'all';
  } else {
    const stateMatch = text.match(
      /\bissues?\s+(?:(?:type|state)\s*)?(?:is|to|as|:|=)\s*(open|closed|all)\b/i,
    );
    const stateRequest = text.match(
      /\b(?:include|select|want|need|get|fetch|retrieve|show)\s+(?:only\s+)?(open|closed|all)\s+issues?\b/i,
    );
    const stateBeforeIssues = text.match(/\b(open|closed|all)\s+issues?\b/i);
    const bareState = text.match(/^\s*(open|closed|all)\s*[.!]?\s*$/i);
    const issueState = stateMatch?.[1] ?? stateRequest?.[1] ?? stateBeforeIssues?.[1] ?? bareState?.[1];
    if (issueState) result.github.issueState = issueState.toLowerCase() as 'open' | 'closed' | 'all';
  }

  const labelsMatch = text.match(/\blabels?\s*(?:are|is|include|to|as|:|=)\s*["']?([^.!?\n]+)/i);
  if (labelsMatch) result.github.labels = labelsMatch[1].trim().replace(/["']$/, '');
  else if (/\b(?:no labels|without labels|remove(?:\s+the)?\s+labels?(?:\s+filter)?|clear(?:\s+the)?\s+labels?(?:\s+filter)?)\b/i.test(text)) {
    result.github.labels = '';
  }

  const assigneeMatch = text.match(/\b(?:assigned to|assignee\s*(?:is|to|as|:|=))\s*@?([a-z0-9-]+)/i);
  if (assigneeMatch) result.github.assignee = assigneeMatch[1];
  else if (/\b(?:unassigned|no assignee|any assignee)\b/i.test(text)) result.github.assignee = '';

  const limitMatch = text.match(
    /\b(?:maximum(?:\s+number\s+of)?(?:\s+issues?)?|max(?:\s+issues?)?|issue\s+limit|limit)\s*(?:is|to|as|:|=)?\s*(\d{1,4})\b|\bup to\s+(\d{1,4})\s+issues?\b/i,
  );
  const limit = limitMatch?.[1] ?? limitMatch?.[2];
  if (limit) result.github.limit = Number(limit);

  const knownSpreadsheet = spreadsheets.find((item) => (
    normalizedText.includes(item.label.toLowerCase())
    || normalizedText.includes(item.value.toLowerCase())
  ));
  const namedSpreadsheet = text.match(
    /\b(?:in|to)\s+(?:my|the)\s+([a-z0-9][a-z0-9 _-]*?)\s+spreadsheet\b/i,
  ) ?? text.match(
    /\bmy\s+([a-z0-9][a-z0-9 _-]*?)\s+spreadsheet\b/i,
  ) ?? text.match(
    /\bspreadsheet\s+(?:named|called)\s+["']?([^,.!?]+)/i,
  );
  if (knownSpreadsheet) result.googleSheets.spreadsheet = knownSpreadsheet.value;
  else if (namedSpreadsheet) result.googleSheets.spreadsheet = namedSpreadsheet[1].trim();

  const worksheetMatch = text.match(
    /\b(?:worksheet|tab|sheet)\s+(?:named|called|is|to|as)\s+(?:"([^"]+)"|'([^']+)'|([^,.!?]+))/i,
  );
  const worksheet = worksheetMatch?.[1] ?? worksheetMatch?.[2] ?? worksheetMatch?.[3];
  if (worksheet) result.googleSheets.worksheet = worksheet.trim().replace(/\s+(and|in|for)\s+.*$/i, '');

  return result;
}

export function updateIntegrationContext(current: IntegrationContext, text: string): IntegrationContext {
  const intent = extractConversationIntent(text);
  return {
    ...current,
    goal: current.goal ?? intent.goal,
  };
}

function getLastAssistantText(history: ConversationTurn[]) {
  const assistantTurns = history.filter((turn) => turn.role === 'assistant');
  return assistantTurns[assistantTurns.length - 1]?.content ?? '';
}

function isAffirmativeClarification(context: AgentContext) {
  const question = getLastAssistantText(context.history);
  return question.includes('?')
    && /\b(yes|yeah|yep|both|please do)\b/i.test(getLatestUserText(context.history))
    && /\b(issue|github|sheets?|spreadsheet)\b/i.test(question);
}

function getRequestedComponents(context: AgentContext): ComponentId[] {
  const conversationText = getUserTurns(context.history).map((turn) => turn.content).join('\n');
  const inferredAgreement = isAffirmativeClarification(context)
    ? '\nStart GitHub-to-Google-Sheets workflow'
    : '';
  const inferredGoal = context.integrationContext.goal === 'github-issues-to-google-sheets'
    ? '\nStart GitHub-to-Google-Sheets workflow'
    : context.integrationContext.goal === 'github-issues'
      ? '\nRetrieve GitHub issues'
      : context.integrationContext.goal === 'google-sheets'
        ? '\nSave results in Google Sheets'
        : '';
  const userText = `${conversationText}${inferredAgreement}${inferredGoal}`;
  const requested = componentMetadata
    .filter((definition) => definition.supportedIntents.some((intent) => (
      matchesSupportedIntent(userText, intent)
    )))
    .map((definition) => definition.componentId);
  if (
    (requested.includes('sheets-destination') || requested.includes('sheets-field-mapping'))
    && !requested.includes('github-issues')
  ) {
    requested.push('github-issues');
  }
  return requested;
}

function getDependencyOrderedRequirements(requested: ComponentId[]): ComponentId[] {
  const ordered: ComponentId[] = [];
  const addWithPrerequisites = (componentId: ComponentId) => {
    const dependencies = getComponentMetadataById(componentId)?.dependsOn ?? [];
    dependencies.forEach(addWithPrerequisites);
    if (!ordered.includes(componentId)) ordered.push(componentId);
  };

  requested.forEach(addWithPrerequisites);
  return ordered;
}

function getConfiguration(
  configurations: IntegrationConfigurationState,
  componentId: ComponentId,
) {
  switch (componentId) {
    case 'github-connection': return configurations.github.connection;
    case 'github-issues': return configurations.github.issues;
    case 'google-sheets-connection': return configurations.googleSheets.connection;
    case 'sheets-destination': return configurations.googleSheets.destination;
    case 'sheets-field-mapping': return configurations.googleSheets.fieldMapping;
    case 'workflow-review': return configurations.workflowReview;
    case 'workflow-execution': return configurations.workflowExecution;
  }
}

function getMissingRequiredFields(
  componentId: ComponentId,
  configurations: IntegrationConfigurationState,
): string[] {
  const configuration = getConfiguration(configurations, componentId);
  if (!configuration) {
    return {
      'github-connection': ['Connection name', 'GitHub account', 'Authentication method', 'Personal access token'],
      'github-issues': ['Repository', 'Issue state', 'Maximum issues'],
      'google-sheets-connection': [
        'Connection name',
        'Google account',
        'Authentication method',
        'Spreadsheet',
        'Sheet name',
      ],
      'sheets-destination': ['Spreadsheet', 'Worksheet name', 'Write behavior'],
      'sheets-field-mapping': ['Field mappings'],
      'workflow-review': ['Confirm workflow'],
      'workflow-execution': ['Run simulation'],
    }[componentId];
  }

  switch (componentId) {
    case 'github-connection': {
      const values = configurations.github.connection;
      if (!values) return ['GitHub connection details'];
      return [
        ...(!values.connectionName.trim() ? ['Connection name'] : []),
        ...(!values.account.trim() ? ['GitHub account'] : []),
        ...(values.authMethod !== 'personal-access-token' ? ['Authentication method'] : []),
        ...(!values.token.trim() ? ['Personal access token'] : []),
      ];
    }
    case 'github-issues': {
      const values = configurations.github.issues;
      if (!values) return ['GitHub issue filters'];
      return [
        ...(!values.repository.trim() ? ['Repository'] : []),
        ...(!['open', 'closed', 'all'].includes(values.state) ? ['Issue state'] : []),
        ...(!Number.isInteger(values.limit) || values.limit < 1 || values.limit > 1000
          ? ['Maximum issues']
          : []),
      ];
    }
    case 'google-sheets-connection': {
      const values = configurations.googleSheets.connection;
      if (!values) return ['Google Sheets connection details'];
      return [
        ...(!values.connectionName.trim() ? ['Connection name'] : []),
        ...(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email) ? ['Google account email'] : []),
        ...(!['oauth', 'service-account'].includes(values.authMethod) ? ['Authentication method'] : []),
        ...(!values.spreadsheet.trim() ? ['Spreadsheet'] : []),
        ...(!values.worksheet.trim() ? ['Sheet name'] : []),
        ...(values.status !== 'mock-connected' ? ['Mock authentication status'] : []),
      ];
    }
    case 'sheets-destination': {
      const values = configurations.googleSheets.destination;
      if (!values) return ['Spreadsheet destination'];
      return [
        ...(!values.spreadsheet.trim() ? ['Spreadsheet'] : []),
        ...(!values.worksheet.trim() ? ['Worksheet name'] : []),
        ...(!['append', 'update'].includes(values.writeMode) ? ['Write behavior'] : []),
        ...(values.range && !/^[A-Za-z]{1,3}\d+(?::[A-Za-z]{1,3}\d+)?$/.test(values.range)
          ? ['Destination range']
          : []),
      ];
    }
    case 'sheets-field-mapping': {
      const fieldMapping = configurations.googleSheets.fieldMapping;
      const mappings = fieldMapping?.mappings ?? [];
      const columns = mappings.map((mapping) => mapping.destinationColumn.trim().toLowerCase());
      const sourceFields = mappings.map((mapping) => mapping.sourceField);
      return [
        ...(mappings.length === 0 ? ['At least one source-to-column mapping'] : []),
        ...(mappings.some((mapping) => !githubIssueSourceFields.some((field) => field.value === mapping.sourceField))
          ? ['Valid source fields']
          : []),
        ...(mappings.some((mapping) => !mapping.destinationColumn.trim()) ? ['Destination column names'] : []),
        ...(new Set(sourceFields).size !== sourceFields.length ? ['Unique source fields'] : []),
        ...(new Set(columns).size !== columns.length ? ['Unique destination column names'] : []),
        ...(mappings.length > 0 && !fieldMapping?.confirmed ? ['Review and confirm suggested mappings'] : []),
      ];
    }
    case 'workflow-review': {
      return configurations.workflowReview?.ready ? [] : ['Confirm workflow'];
    }
    case 'workflow-execution': {
      return configurations.workflowExecution?.result ? [] : ['Run simulation'];
    }
  }
}

export function getWorkflowState(context: AgentContext): IntegrationWorkflowState {
  const requestedComponents = getDependencyOrderedRequirements(getRequestedComponents(context));
  const steps = requestedComponents.map((componentId) => {
    const configuration = getConfiguration(context.configurations, componentId);
    const missingFields = getMissingRequiredFields(componentId, context.configurations);
    const currentStatus = context.componentStatuses?.[componentId];
    const requiresRevalidation = context.integrationContext.needsRevalidation?.includes(componentId) ?? false;
    let status: ComponentLifecycleStatus;

    if (requiresRevalidation || currentStatus === 'needs_update' || (currentStatus === 'completed' && missingFields.length > 0)) {
      status = 'needs_update';
    } else if (currentStatus === 'active' || currentStatus === 'pending') {
      status = currentStatus;
    } else if (missingFields.length === 0) {
      status = 'completed';
    } else {
      status = 'pending';
    }

    return {
      componentId,
      status,
      dependsOn: getComponentMetadataById(componentId)?.dependsOn ?? [],
      missingInformation: missingFields,
      ...(configuration ? { configuration } : {}),
    };
  });
  const requiredConfigurationSteps = steps.filter((step) => (
    step.componentId !== 'workflow-review' && step.componentId !== 'workflow-execution'
  ));
  const allRequiredConfigurationStepsComplete = requiredConfigurationSteps.length > 0
    && requiredConfigurationSteps.every((step) => step.status === 'completed');
  const workflowReview = steps.find((step) => step.componentId === 'workflow-review');

  return {
    goal: context.integrationContext.goal,
    steps,
    complete: steps.length > 0 && steps.every((step) => step.status === 'completed'),
    readyForExecution: Boolean(
      context.integrationContext.workflowReady
      && allRequiredConfigurationStepsComplete
      && workflowReview?.status === 'completed',
    ),
    simulationCompleted: Boolean(context.integrationContext.workflowExecution),
  };
}

function getWorkflowReviewData(context: AgentContext): WorkflowReviewData {
  const configurations = context.configurations;
  const workflow = getWorkflowState(context);
  const requiredSteps = workflow.steps.filter((step) => (
    step.componentId !== 'workflow-review' && step.componentId !== 'workflow-execution'
  ));
  const missingInformation = requiredSteps.flatMap((step) => {
    if (step.status === 'completed') return [];
    const fields = step.missingInformation.length > 0 ? step.missingInformation : ['Needs review'];
    return fields.map((field) => `${componentNames[step.componentId]}: ${field}`);
  });
  const issues = configurations.github.issues;
  const destination = configurations.googleSheets.destination;
  return {
    githubAccount: configurations.github.connection?.account,
    repository: issues?.repository,
    issueState: issues?.state,
    labels: issues?.labels,
    assignee: issues?.assignee,
    limit: issues?.limit,
    googleAccount: configurations.googleSheets.connection?.email,
    spreadsheet: destination?.spreadsheet,
    worksheet: destination?.worksheet,
    writeMode: destination?.writeMode,
    range: destination?.range,
    fieldMappings: configurations.googleSheets.fieldMapping?.mappings ?? [],
    missingInformation,
    requiredComponentsComplete: requiredSteps.length > 0
      && requiredSteps.every((step) => step.status === 'completed'),
  };
}

function getSavedValues(
  componentId: ComponentId,
  configurations: IntegrationConfigurationState,
): CatalogFormInitialValues {
  switch (componentId) {
    case 'github-connection': {
      const values = configurations.github.connection;
      return values ? { ...values } : {};
    }
    case 'github-issues': {
      const values = configurations.github.issues;
      return values ? { ...values, limit: String(values.limit) } : {};
    }
    case 'google-sheets-connection': {
      const values = configurations.googleSheets.connection;
      return values ? { ...values } : {};
    }
    case 'sheets-destination': {
      const values = configurations.googleSheets.destination;
      return values ? { ...values } : {};
    }
    case 'sheets-field-mapping': {
      const values = configurations.googleSheets.fieldMapping;
      return values ? {
        fieldMappings: values.mappings,
        suggestedFieldMappings: values.suggestedMappings,
      } : {};
    }
    case 'workflow-review': return {};
    case 'workflow-execution': return {};
  }
}

function getConversationPrefills(
  componentId: ComponentId,
  history: ConversationTurn[],
): CatalogFormInitialValues {
  const text = getRecentUserText(history);
  const normalizedText = text.toLowerCase();
  const values: CatalogFormInitialValues = {};

  switch (componentId) {
    case 'github-connection': {
      const accountMatch = text.match(/(?:github\s+)?(?:username|account)\s*(?:is|:|=)\s*@?([a-z0-9-]+)/i);
      const nameMatch = text.match(/connection name\s*(?:is|:|=)\s*["']?([^"'\n,.!?]+)/i);
      if (accountMatch) values.account = accountMatch[1];
      if (nameMatch) values.connectionName = nameMatch[1].trim();
      break;
    }
    case 'github-issues': {
      const intent = extractConversationIntent(text);
      if (intent.github.repository) values.repository = intent.github.repository;
      if (intent.github.issueState) values.state = intent.github.issueState;

      const limitMatch = text.match(/\b(?:maximum|max(?:imum)?(?: issues)?|limit)\s*(?:is|to|=)?\s*(\d{1,4})\b|\bup to\s+(\d{1,4})\s+issues?\b/i);
      const bareLimit = text.match(/^\s*(\d{1,4})\s*$/);
      const limit = limitMatch?.[1] ?? limitMatch?.[2] ?? bareLimit?.[1];
      if (limit) values.limit = limit;

      if (intent.github.labels !== undefined) values.labels = intent.github.labels;
      else {
        const labels = issueLabels.filter((label) => normalizedText.includes(label.toLowerCase()));
        if (labels.length > 0) values.labels = labels.join(', ');
      }

      if (intent.github.assignee !== undefined) values.assignee = intent.github.assignee;
      else {
        const assigneeMatch = text.match(/\bassigned\s+to\s+@?([a-z0-9-]+)/i);
        if (assigneeMatch) values.assignee = assigneeMatch[1];
      }
      break;
    }
    case 'google-sheets-connection': {
      const emailMatch = text.match(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i);
      const nameMatch = text.match(/connection name\s*(?:is|:|=)\s*["']?([^"'\n,.!?]+)/i);
      const intent = extractConversationIntent(text);
      if (emailMatch) values.email = emailMatch[0];
      if (nameMatch) values.connectionName = nameMatch[1].trim();
      if (intent.googleSheets.spreadsheet) values.spreadsheet = intent.googleSheets.spreadsheet;
      if (intent.googleSheets.worksheet) values.worksheet = intent.googleSheets.worksheet;
      break;
    }
    case 'sheets-destination': {
      const intent = extractConversationIntent(text);
      if (intent.googleSheets.spreadsheet) values.spreadsheet = intent.googleSheets.spreadsheet;

      if (intent.googleSheets.worksheet) values.worksheet = intent.googleSheets.worksheet;

      const rangeMatch = text.match(/\b(?:range|starting at|cells?)\s*(?:is|to|:|=)?\s*([A-Z]{1,3}\d+(?::[A-Z]{1,3}\d+)?)/i);
      const bareRange = text.match(/^\s*([A-Z]{1,3}\d+(?::[A-Z]{1,3}\d+)?)\s*$/i);
      const range = rangeMatch?.[1] ?? bareRange?.[1];
      if (range) values.range = range.toUpperCase();
      if (/\bappend\b/i.test(text)) values.writeMode = 'append';
      else if (/\b(?:update|overwrite)\b/i.test(text)) values.writeMode = 'update';
      break;
    }
  }

  return values;
}

function getComponentPrefills(componentId: ComponentId, context: AgentContext): CatalogFormInitialValues {
  if (componentId === 'workflow-review') {
    return { workflowReview: getWorkflowReviewData(context) };
  }
  if (componentId === 'workflow-execution') {
    return {
      workflowExecution: getWorkflowExecutionData(
        context.configurations,
        context.integrationContext.workflowReady ?? false,
        context.integrationContext.workflowExecution,
      ),
    };
  }
  const priorConversationValues = getConversationPrefills(componentId, context.history);
  const savedConfiguration = getSavedValues(componentId, context.configurations);
  const integrationContextValues: Partial<CatalogFormInitialValues> = componentId === 'github-issues'
    ? {
      repository: context.integrationContext.github.repository,
      issueState: context.integrationContext.github.issueState,
      labels: context.integrationContext.github.labels,
      assignee: context.integrationContext.github.assignee,
      limit: context.integrationContext.github.limit === undefined
        ? undefined
        : String(context.integrationContext.github.limit),
    }
    : componentId === 'google-sheets-connection'
      ? {
        spreadsheet: context.integrationContext.googleSheets.spreadsheet,
        worksheet: context.integrationContext.googleSheets.worksheet,
      }
      : componentId === 'sheets-destination'
      ? {
        spreadsheet: context.integrationContext.googleSheets.spreadsheet,
        worksheet: context.integrationContext.googleSheets.worksheet,
        range: context.integrationContext.googleSheets.range,
        writeMode: context.integrationContext.googleSheets.writeMode,
      }
      : componentId === 'sheets-field-mapping'
        ? {
          fieldMappings: context.integrationContext.googleSheets.fieldMappings,
          suggestedFieldMappings: context.integrationContext.googleSheets.suggestedFieldMappings,
          repository: context.integrationContext.github.repository,
          spreadsheet: context.integrationContext.googleSheets.spreadsheet,
          worksheet: context.integrationContext.googleSheets.worksheet,
        }
      : {};

  const prefills = {
    ...savedConfiguration,
    ...integrationContextValues,
    ...priorConversationValues,
  };
  if (componentId === 'github-issues') {
    const { state, ...otherValues } = prefills;
    const issueState = priorConversationValues.state
      ?? priorConversationValues.issueState
      ?? prefills.issueState
      ?? state;
    return issueState ? { ...otherValues, issueState } : otherValues;
  }
  return prefills;
}

type MappingSourceField = typeof githubIssueSourceFields[number]['value'];

interface MappingChange {
  sourceField?: MappingSourceField;
  columnName?: string;
}

function getMappingSourceField(text: string): MappingSourceField | undefined {
  const fieldMatch = text.match(
    /\b(?:issue\s+)?(title|number|state|labels?|assignee|url|created(?:\s+date)?|updated(?:\s+date)?)\b/i,
  );
  const fieldName = fieldMatch?.[1]?.toLowerCase().replace(/\s+/g, '_');
  const aliases: Record<string, MappingSourceField> = {
    title: 'title',
    number: 'number',
    state: 'state',
    label: 'labels',
    labels: 'labels',
    assignee: 'assignee',
    url: 'html_url',
    created: 'created_at',
    created_date: 'created_at',
    updated: 'updated_at',
    updated_date: 'updated_at',
  };
  return fieldName ? aliases[fieldName] : undefined;
}

function getMappingChange(text: string): MappingChange | undefined {
  if (!/\b(?:destination\s+)?columns?\b/i.test(text)) return undefined;
  const sourceField = getMappingSourceField(text);
  const columnMatch = text.match(
    /\b(?:destination\s+)?columns?\b.*?\b(?:to|as|called|named|=|:)\s*["'`]?([^.!?\n]+?)["'`]?[.!?]?\s*$/i,
  );
  const columnName = columnMatch?.[1]?.trim();
  if (!sourceField && !columnName && getIntentComponent(text) === 'sheets-field-mapping') {
    return undefined;
  }
  return {
    ...(sourceField ? { sourceField } : {}),
    ...(columnName ? { columnName } : {}),
  };
}

function getPendingMappingClarification(context: AgentContext):
  | { kind: 'source' }
  | { kind: 'column'; sourceField: MappingSourceField }
  | undefined {
  const lastAssistantText = getLastAssistantText(context.history);
  if (lastAssistantText.includes('Which GitHub issue field should I change the destination column for?')) {
    return { kind: 'source' };
  }
  const columnQuestion = lastAssistantText.match(
    /What should the destination column for the (title|number|state|labels?|assignee|url|created(?: date)?|updated(?: date)?) be called\?/i,
  );
  const sourceField = columnQuestion && getMappingSourceField(columnQuestion[1]);
  return sourceField ? { kind: 'column', sourceField } : undefined;
}

function getCorrectionTarget(text: string): ComponentId | undefined {
  const explicitChange = /\b(change|update|edit|modify|adjust|correct|revise|replace|switch|set|remove|clear|increase|decrease|raise|lower|configure)\b/i.test(text);
  const intentComponent = getIntentComponent(text);
  if (intentComponent === 'workflow-review' && /\breview\b/i.test(text)) {
    return intentComponent;
  }
  if (intentComponent === 'sheets-field-mapping'
    && /\b(configure|edit|change|update|modify|map|add|remove)\b/i.test(text)) {
    return intentComponent;
  }
  if (explicitChange && intentComponent) return intentComponent;
  if (/\b(?:run|rerun|repeat|start)\b.*\bsimulation\b/i.test(text)) return 'workflow-execution';
  if (explicitChange && /\bworkflow\s+review\b/i.test(text)) return 'workflow-review';
  const explicitRevision = /\bactually\b/i.test(text)
    && /\b(use|make|set|instead)\b/i.test(text)
    || /\b(?:instead of|rather than)\b/i.test(text);
  const directIssueStateRequest = /\b(?:include|select|want|need|get|fetch|retrieve|show)\s+(?:only\s+)?(?:open|closed|all)\s+issues?\b/i.test(text);
  if (!explicitChange && !explicitRevision && !directIssueStateRequest) {
    return undefined;
  }
  if (repositories.some((item) => text.toLowerCase().includes(item.value.toLowerCase()))) {
    return 'github-issues';
  }
  if (getMappingChange(text)) {
    return 'sheets-field-mapping';
  }
  if (/\b(field|column)\s*mappings?\b|\bmappings?\b/i.test(text)) {
    return 'sheets-field-mapping';
  }
  if (spreadsheets.some((item) => text.toLowerCase().includes(item.label.toLowerCase()))) {
    return 'sheets-destination';
  }
  if (/\b(spreadsheet|worksheet|tab|destination|range|append|existing rows)\b/i.test(text)) {
    return 'sheets-destination';
  }
  if (/\b(?:issues?|repositories|repository|repos|repo|issue filters?|issue state|issue type|labels?|assignee|(?:maximum|max)(?:\s+number\s+of)?\s+issues?|issue limit)\b/i.test(text)) {
    return 'github-issues';
  }
  if (/\b(google account|google email|sheets connection|oauth)\b/i.test(text)) {
    return 'google-sheets-connection';
  }
  if (/\b(github account|github connection|github username|token)\b/i.test(text)) {
    return 'github-connection';
  }
  return undefined;
}

function areComponentDependenciesComplete(context: AgentContext, componentId: ComponentId) {
  const workflow = getWorkflowState(context);
  const dependencies = getComponentMetadataById(componentId)?.dependsOn ?? [];
  return dependencies.every((dependency) => (
    workflow.steps.find((step) => step.componentId === dependency)?.status === 'completed'
  ));
}

function isCorrectionSaved(componentId: ComponentId, configurations: IntegrationConfigurationState) {
  return Boolean(getConfiguration(configurations, componentId));
}

function getCorrectionResponse(
  context: AgentContext,
  componentId: ComponentId,
  mappingChange?: MappingChange,
): AgentResponse {
  const hasSavedValues = isCorrectionSaved(componentId, context.configurations);
  const isPending = context.pendingComponents?.includes(componentId) ?? false;
  if (!hasSavedValues && !isPending) {
    const pending = context.pendingComponents?.[0];
    if (pending) {
      return {
        message: `I’ve noted that change. We’ll update the ${componentNames[componentId]} after you complete the ${componentNames[pending]} form above.`,
        conversationComplete: false,
      };
    }
    return {
      message: `I don’t have saved ${componentNames[componentId]} settings to change yet. I’ll ask for those details when they’re needed.`,
      conversationComplete: false,
    };
  }

  const componentPrefills = getComponentPrefills(componentId, context);
  if (componentId === 'sheets-field-mapping' && mappingChange?.sourceField && mappingChange.columnName) {
    const mappings = componentPrefills.fieldMappings ?? [];
    if (!mappings.some((mapping) => mapping.sourceField === mappingChange.sourceField)) {
      return {
        message: `I couldn’t find a saved destination column for the ${mappingChange.sourceField} field. Add that mapping in the Sheets field mappings form.`,
        conversationComplete: false,
      };
    }
    componentPrefills.fieldMappings = mappings.map((mapping) => (
      mapping.sourceField === mappingChange.sourceField
        ? { ...mapping, destinationColumn: mappingChange.columnName ?? mapping.destinationColumn }
        : mapping
    ));
  }

  const intent = extractConversationIntent(getLatestUserText(context.history));
  const highlightedFields = componentId === 'github-issues'
    ? Object.keys(intent.github).filter((field) => (
      ['repository', 'issueState', 'labels', 'assignee', 'limit'].includes(field)
    )).map((field) => field === 'issueState' ? 'state' : field)
    : componentId === 'sheets-destination'
      ? Object.keys(intent.googleSheets).filter((field) => (
        ['spreadsheet', 'worksheet'].includes(field)
      ))
      : componentId === 'sheets-field-mapping' && mappingChange?.sourceField
        ? [`mapping:${mappingChange.sourceField}:destinationColumn`]
        : [];
  return {
    message: `I’ve prefilled the ${componentNames[componentId]} with the information already available. Review it and submit the changes; this only updates the local preview.`,
    component: {
      componentId,
      props: componentPrefills,
      ...(highlightedFields.length > 0 ? { highlightedFields } : {}),
    },
    componentStatus: 'needs_update',
    conversationComplete: false,
  };
}

function getInformationalResponse(text: string): string | undefined {
  const asksForExplanation = /^(what (?:is|are|does|do)|why|explain|tell me|can you explain|help me understand)\b/i.test(text);
  const asksHowToAct = /^how\b/i.test(text)
    && /\b(set up|configure|connect|retrieve|fetch|sync|save|store|export)\b/i.test(text);
  if (!asksForExplanation && !/^how\b/i.test(text)) {
    return undefined;
  }
  if (asksHowToAct) return undefined;
  if (/\b(label|labels)\b/i.test(text)) {
    return 'Issue labels are optional tags such as “bug” or “documentation”. You can select them in the GitHub issues form; I won’t fetch any issues in this preview.';
  }
  if (/\b(token|authentication|auth)\b/i.test(text)) {
    return 'The GitHub token field is a mock input for this demo. Use a sample value only; it is kept in local form state and is never sent to GitHub.';
  }
  if (/\b(repository|repo)\b/i.test(text)) {
    return `A repository is a GitHub project that contains issues. This demo offers ${repositories.map((item) => item.value).join(', ')} as sample choices.`;
  }
  if (/\b(spreadsheet|worksheet|sheet|range)\b/i.test(text)) {
    return 'A spreadsheet contains worksheets (tabs), and a range identifies cells such as A1:D100. You can choose these in the Sheets destination form.';
  }
  return 'I can help configure a GitHub connection, issue filters, a Google Sheets connection, or a destination. Tell me what you want to set up or change.';
}

function getUnrelatedResponse(context: AgentContext): string {
  const pending = context.pendingComponents?.[0];
  if (pending) {
    return `I’m focused on the integration setup. The ${componentNames[pending]} form is still open above, and your conversation context is saved.`;
  }
  return 'I’m focused on configuring GitHub Issues and Google Sheets in this preview. Tell me which source, filters, or destination you want to set up.';
}

function getClarifyingResponse(context: AgentContext): string {
  const userText = getUserTurns(context.history).map((turn) => turn.content).join(' ').toLowerCase();
  if (/\bissues?\b/.test(userText)) {
    return 'I can help configure issue retrieval. Should the issues come from GitHub, and do you want to save them in Google Sheets?';
  }
  return 'I can configure GitHub issue retrieval, a Google Sheets destination, or both. Which would you like to set up?';
}

function getSubmissionAcknowledgement(context: AgentContext): string | undefined {
  const submission = context.latestSubmission;
  if (!submission) return undefined;
  if (submission.summary) return submission.summary;
  if (submission.componentId === 'github-issues') {
    const repository = submission.values.repository?.trim();
    const state = submission.values.state;
    if (repository && (state === 'open' || state === 'closed' || state === 'all')) {
      const stateLabel = state === 'all' ? 'all' : state;
      return `Got it! I’ll retrieve ${stateLabel} issues from ${repository}.`;
    }
  }
  if (submission.componentId === 'sheets-field-mapping') {
    return 'Got it! I’ve saved the GitHub issue field mappings for the selected Google Sheets destination.';
  }
  return `Thanks, your ${componentNames[submission.componentId]} settings are saved in this local preview.`;
}

function getCompletionMessage(context: AgentContext): string {
  const simulation = context.integrationContext.workflowExecution;
  if (simulation) {
    return `Simulation completed: retrieved ${simulation.issueCount} simulated issues and prepared ${simulation.rowCount} Google Sheets rows. No data was transferred. You can run the simulation again.`;
  }
  if (context.integrationContext.workflowReady) {
    return 'Your workflow configuration is confirmed and ready for execution. No issues were transferred, and no integration was executed.';
  }
  const acknowledgement = getSubmissionAcknowledgement(context);
  const confirmation = acknowledgement ? `${acknowledgement} ` : '';
  if (context.latestSubmission) {
    return `${confirmation}All required details are present in this local preview; no account was connected and no data was moved.`;
  }
  return 'All required details are present in this local preview. No account was connected and no data was moved.';
}

function getNextStepMessage(context: AgentContext, componentId: ComponentId): string {
  const confirmation = getSubmissionAcknowledgement(context);
  const confirmationText = confirmation ? `${confirmation} ` : '';
  const workflow = getWorkflowState(context);
  const currentStepIndex = workflow.steps.findIndex((step) => step.componentId === componentId);
  const completedNames = workflow.steps
    .slice(0, currentStepIndex)
    .filter((step) => step.status === 'completed')
    .map((step) => componentNames[step.componentId]);
  const completedSummary = completedNames.length > 0
    ? `Your ${completedNames.join(' and ')} ${completedNames.length === 1 ? 'is' : 'are'} configured. `
    : '';
  const hasPrefill = Object.keys(getComponentPrefills(componentId, context)).length > 0;
  const prefillMessage = hasPrefill ? ' I’ve filled in any details you already shared; please review them.' : '';
  const revalidationMessage = context.integrationContext.needsRevalidation?.includes(componentId)
    ? componentId === 'sheets-field-mapping'
      ? ' The spreadsheet destination changed, so please review these mappings.'
      : ' The related connection changed, so please review this dependent configuration.'
    : '';
  const missing = getMissingRequiredFields(componentId, context.configurations);
  const followup = context.latestSubmission && missing.length > 0
    ? ` I still need ${missing.join(', ')}.`
    : '';
  return `${confirmationText}${completedSummary}${promptForComponent[componentId]}${revalidationMessage}${prefillMessage}${followup}`;
}

function getMissingFieldsMessage(componentId: ComponentId, context: AgentContext): string {
  const missing = getMissingRequiredFields(componentId, context.configurations);
  return `I still need ${missing.join(', ')}. I’ve restored the saved values so you can review and complete the form.`;
}

function getIntentConfirmation(context: AgentContext, text: string): string | undefined {
  const intent = extractConversationIntent(text);
  const confirmations: string[] = [];
  if (intent.github.repository) confirmations.push(`I’ll use ${intent.github.repository}`);
  if (intent.github.issueState) {
    const state = intent.github.issueState === 'all'
      ? 'both open and closed'
      : `only ${intent.github.issueState}`;
    confirmations.push(`I’ll retrieve ${state} issues`);
  }
  if (intent.github.limit !== undefined) {
    confirmations.push(`I’ll retrieve up to ${intent.github.limit} issues`);
  }
  if (intent.github.labels !== undefined) {
    confirmations.push(intent.github.labels ? `I’ll filter by ${intent.github.labels}` : 'I won’t filter by labels');
  }
  if (intent.github.assignee !== undefined) {
    confirmations.push(intent.github.assignee ? `I’ll include issues assigned to ${intent.github.assignee}` : 'I won’t filter by assignee');
  }
  if (intent.googleSheets.spreadsheet) {
    confirmations.push(`I’ll save the results in ${intent.googleSheets.spreadsheet}`);
  }
  if (intent.googleSheets.worksheet) {
    confirmations.push(`I’ll use the ${intent.googleSheets.worksheet} worksheet`);
  }
  if (confirmations.length === 0) return undefined;

  const pending = context.pendingComponents?.[0];
  const pendingNote = pending
    ? ` The ${componentNames[pending]} form is still open above; complete it when ready.`
    : '';
  return `${confirmations.join('. ')}.${pendingNote}`;
}

function isPrefillReply(context: AgentContext, text: string) {
  return (context.pendingComponents ?? []).some((componentId) => (
    Object.keys(getConversationPrefills(componentId, [{ role: 'user', content: text }])).length > 0
  ));
}

/** Local rules-based planner used by the mock provider; no model is called. */
export async function respondToConversation(context: AgentContext): Promise<AgentResponse> {
  const latestText = getLatestUserText(context.history);
  if (!context.latestSubmission) {
    const pendingMappingClarification = getPendingMappingClarification(context);
    if (pendingMappingClarification?.kind === 'source') {
      const sourceField = getMappingSourceField(latestText);
      if (!sourceField) {
        return {
          message: 'Which GitHub issue field should I change the destination column for?',
          conversationComplete: false,
          clarification: 'mapping-source-field',
        };
      }
      return {
        message: `What should the destination column for the ${sourceField} be called?`,
        conversationComplete: false,
        clarification: 'mapping-column-name',
      };
    }
    if (pendingMappingClarification?.kind === 'column') {
      const columnName = latestText.trim().replace(/^["'`]|["'`]$/g, '').replace(/[.!?]+$/, '').trim();
      if (!columnName) {
        return {
          message: `What should the destination column for the ${pendingMappingClarification.sourceField} be called?`,
          conversationComplete: false,
          clarification: 'mapping-column-name',
        };
      }
      return getCorrectionResponse(context, 'sheets-field-mapping', {
        sourceField: pendingMappingClarification.sourceField,
        columnName,
      });
    }

    const mappingChange = getMappingChange(latestText);
    if (mappingChange && (!mappingChange.sourceField || !mappingChange.columnName)) {
      return {
        message: mappingChange.sourceField
          ? `What should the destination column for the ${mappingChange.sourceField} be called?`
          : 'Which GitHub issue field should I change the destination column for?',
        conversationComplete: false,
        clarification: mappingChange.sourceField ? 'mapping-column-name' : 'mapping-source-field',
      };
    }
    const correctionTarget = getCorrectionTarget(latestText);
    if (correctionTarget) {
      const hasSavedValues = isCorrectionSaved(correctionTarget, context.configurations);
      const isPending = context.pendingComponents?.includes(correctionTarget) ?? false;
      const hasPendingForm = (context.pendingComponents?.length ?? 0) > 0;
      const reviewPrerequisitesReady = correctionTarget !== 'workflow-review'
        || areComponentDependenciesComplete(context, correctionTarget);
      if (reviewPrerequisitesReady && (hasSavedValues || isPending || hasPendingForm)) {
        return getCorrectionResponse(context, correctionTarget, mappingChange);
      }
    }

    const informationalResponse = getInformationalResponse(latestText);
    if (informationalResponse) {
      return { message: informationalResponse, conversationComplete: false };
    }

    const hasTaskLanguage = /\b(github|issues?|repository|repositories|repo|repos|google|sheets?|spreadsheet|worksheet|destination|connection|account|token|labels?|assignee|range|append|update|configure|connect|retrieve|fetch|sync|save|store|export|pull)\b/i.test(latestText)
      || /\b[a-z0-9_.-]+\/[a-z0-9_.-]+\b/i.test(latestText)
      || isAffirmativeClarification(context)
      || isPrefillReply(context, latestText);
    if (!hasTaskLanguage && latestText) {
      return { message: getUnrelatedResponse(context), conversationComplete: false };
    }
  }

  const workflow = getWorkflowState(context);
  if (workflow.steps.length === 0) {
    return { message: getClarifyingResponse(context), conversationComplete: false };
  }

  const nextStep = workflow.steps.find((step) => (
    step.status !== 'completed'
    && step.dependsOn.every((dependency) => (
      workflow.steps.find((candidate) => candidate.componentId === dependency)?.status === 'completed'
    ))
  ));
  const nextComponent = nextStep?.componentId;

  if (!nextComponent) {
    if (workflow.complete) {
      return { message: getCompletionMessage(context), conversationComplete: true };
    }
    return { message: getClarifyingResponse(context), conversationComplete: false };
  }

  if (context.pendingComponents?.includes(nextComponent)) {
    const intentConfirmation = getIntentConfirmation(context, latestText);
    if (intentConfirmation) {
      return { message: intentConfirmation, conversationComplete: false };
    }

    const answerValues = getConversationPrefills(nextComponent, [{ role: 'user', content: latestText }]);
    if (Object.keys(answerValues).length > 0) {
      return {
        message: 'I’ve added the details you just shared to the open form above. Review the other fields and submit when ready.',
        component: { componentId: nextComponent, props: getComponentPrefills(nextComponent, context) },
        conversationComplete: false,
      };
    }
    return {
      message: `The ${componentNames[nextComponent]} form is ready above. Complete it when you’re ready, and I’ll use the submitted details to continue.`,
      conversationComplete: false,
    };
  }

  const missingFields = getMissingRequiredFields(nextComponent, context.configurations);
  return {
    message: missingFields.length > 0 && getConfiguration(context.configurations, nextComponent)
      ? getMissingFieldsMessage(nextComponent, context)
      : getNextStepMessage(context, nextComponent),
    component: {
      componentId: nextComponent,
      props: getComponentPrefills(nextComponent, context),
    },
    ...(nextStep?.status === 'needs_update' ? { componentStatus: 'needs_update' as const } : {}),
    conversationComplete: false,
  };
}
