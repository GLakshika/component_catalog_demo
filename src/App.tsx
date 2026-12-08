import { useEffect, useRef, useState } from 'react';
import { ChatComposer } from './components/chat/ChatComposer';
import { ChatMessage } from './components/chat/ChatMessage';
import { WorkflowProgress } from './components/workflow/WorkflowProgress';
import { githubIssueSourceFields, suggestedGithubIssueMappings } from './data/mockData';
import { getAgentProvider, requestAgent } from './services/agentApiClient';
import {
  getConfigurationsFromIntegrationContext,
  mergeConfigurationsIntoIntegrationContext,
} from './services/integrationContext';
import {
  getWorkflowExecutionData,
  getWorkflowSimulationValidationErrors,
  runWorkflowSimulation,
} from './services/workflowSimulation';
import type {
  AgentContext,
  AgentProviderName,
  AgentRequest,
  ChatMessage as ChatMessageData,
  ConversationTurn,
  IntegrationContext,
  IntegrationConfigurationState,
  IntegrationWorkflowState,
  SheetsFieldMappingConfiguration,
} from './types/AgentTypes';
import type {
  ComponentFormValues,
  ComponentId,
  ComponentLifecycleStatus,
  GoogleSheetsFieldMapping,
  WorkflowSimulationResult,
} from './types/ComponentTypes';

const welcomeMessage: ChatMessageData = {
  id: 'welcome',
  role: 'assistant',
  content: 'Hi! Tell me what you’d like to connect, and I’ll help configure the right components.',
};

const suggestions = [
  'Retrieve GitHub issues and save them in Google Sheets',
  'Set up a GitHub connection',
  'Choose a spreadsheet destination',
];

const editPrompts: Record<ComponentId, string> = {
  'github-connection': 'Edit the GitHub connection settings.',
  'github-issues': 'Edit the GitHub issue filters.',
  'google-sheets-connection': 'Edit the Google Sheets connection.',
  'sheets-destination': 'Edit the Sheets destination.',
  'sheets-field-mapping': 'Edit the Google Sheets field mappings.',
  'workflow-review': 'Edit the workflow review.',
  'workflow-execution': 'Run the simulation again.',
};

function emptyIntegrationContext(): IntegrationContext {
  return { github: {}, googleSheets: {} };
}

function requiredValue(values: ComponentFormValues, field: string) {
  const value = values[field]?.trim();
  if (!value) throw new Error(`The submitted form is missing ${field}.`);
  return value;
}

function isIssueState(value: string): value is 'open' | 'closed' | 'all' {
  return value === 'open' || value === 'closed' || value === 'all';
}

function summarizeConfigurationChanges(
  previous: IntegrationConfigurationState,
  next: IntegrationConfigurationState,
  componentId: ComponentId,
): string | undefined {
  const changes: string[] = [];
  if (componentId === 'github-connection') {
    const before = previous.github.connection;
    const after = next.github.connection;
    if (!before || !after) return undefined;
    if (before.connectionName !== after.connectionName) changes.push(`connection name: ${after.connectionName}`);
    if (before.account !== after.account) changes.push(`GitHub account: ${after.account}`);
    if (before.authMethod !== after.authMethod) changes.push(`authentication method: ${after.authMethod}`);
    if (before.token !== after.token) changes.push('personal access token updated');
  } else if (componentId === 'github-issues') {
    const before = previous.github.issues;
    const after = next.github.issues;
    if (!before || !after) return undefined;
    if (before.repository !== after.repository) changes.push(`repository: ${after.repository}`);
    if (before.state !== after.state) changes.push(`issue state: ${after.state}`);
    if (before.labels !== after.labels) changes.push(`labels: ${after.labels || 'removed'}`);
    if (before.assignee !== after.assignee) changes.push(`assignee: ${after.assignee || 'any assignee'}`);
    if (before.limit !== after.limit) changes.push(`maximum issues: ${after.limit}`);
  } else if (componentId === 'sheets-destination') {
    const before = previous.googleSheets.destination;
    const after = next.googleSheets.destination;
    if (!before || !after) return undefined;
    if (before.spreadsheet !== after.spreadsheet) changes.push(`spreadsheet: ${after.spreadsheet}`);
    if (before.worksheet !== after.worksheet) changes.push(`worksheet: ${after.worksheet}`);
    if (before.range !== after.range) changes.push(`range: ${after.range || 'default'}`);
    if (before.writeMode !== after.writeMode) changes.push(`write behavior: ${after.writeMode}`);
  } else if (componentId === 'google-sheets-connection') {
    const before = previous.googleSheets.connection;
    const after = next.googleSheets.connection;
    if (!before || !after) return undefined;
    if (before.connectionName !== after.connectionName) changes.push(`connection name: ${after.connectionName}`);
    if (before.email !== after.email) changes.push(`Google account: ${after.email}`);
    if (before.authMethod !== after.authMethod) changes.push(`authentication method: ${after.authMethod}`);
    if (before.spreadsheet !== after.spreadsheet) changes.push(`spreadsheet: ${after.spreadsheet}`);
    if (before.worksheet !== after.worksheet) changes.push(`worksheet: ${after.worksheet}`);
  } else if (componentId === 'sheets-field-mapping') {
    const before = previous.googleSheets.fieldMapping?.mappings ?? [];
    const after = next.googleSheets.fieldMapping?.mappings ?? [];
    const sourceFields = new Set([...before, ...after].map((mapping) => mapping.sourceField));
    sourceFields.forEach((sourceField) => {
      const oldColumn = before.find((mapping) => mapping.sourceField === sourceField)?.destinationColumn;
      const newColumn = after.find((mapping) => mapping.sourceField === sourceField)?.destinationColumn;
      if (oldColumn !== newColumn) {
        const label = githubIssueSourceFields.find((field) => field.value === sourceField)?.label
          ?? sourceField;
        changes.push(`${label}: ${newColumn ?? 'mapping removed'}`);
      }
    });
  }
  if (changes.length === 0) return `Updated ${componentId.replace(/-/g, ' ')}; no field values changed.`;
  return `Updated ${componentId.replace(/-/g, ' ')}: ${changes.join('; ')}.`;
}

function saveConfiguration(
  current: IntegrationConfigurationState,
  componentId: ComponentId,
  values: ComponentFormValues,
): IntegrationConfigurationState {
  switch (componentId) {
    case 'github-connection':
      if (values.authMethod !== 'personal-access-token') {
        throw new Error('Choose the supported GitHub personal access token method.');
      }
      return {
        ...current,
        github: {
          ...current.github,
          connection: {
            connectionName: requiredValue(values, 'connectionName'),
            account: requiredValue(values, 'account'),
            authMethod: requiredValue(values, 'authMethod'),
            token: requiredValue(values, 'token'),
          },
        },
      };
    case 'github-issues': {
      const state = requiredValue(values, 'state');
      const limit = Number(requiredValue(values, 'limit'));
      if (!isIssueState(state)) {
        throw new Error('Choose a valid GitHub issue state.');
      }
      if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
        throw new Error('The issue limit must be a whole number from 1 to 1,000.');
      }
      return {
        ...current,
        github: {
          ...current.github,
          issues: {
            repository: requiredValue(values, 'repository'),
            state,
            labels: values.labels?.trim() ?? '',
            assignee: values.assignee?.trim() ?? '',
            limit,
          },
        },
      };
    }
    case 'google-sheets-connection': {
      const email = requiredValue(values, 'email');
      const spreadsheet = requiredValue(values, 'spreadsheet');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error('Enter a valid Google account email address.');
      }
      if (!['oauth', 'service-account'].includes(values.authMethod)) {
        throw new Error('Choose a supported Google authentication method.');
      }
      if (values.status !== 'connected') {
        throw new Error('Submit the mock Google connection form before continuing.');
      }
      return {
        ...current,
        googleSheets: {
          ...current.googleSheets,
          connection: {
            connectionName: requiredValue(values, 'connectionName'),
            email,
            authMethod: requiredValue(values, 'authMethod'),
            spreadsheet,
            worksheet: requiredValue(values, 'worksheet'),
            status: 'mock-connected',
          },
        },
      };
    }
    case 'sheets-destination': {
      const range = values.range?.trim() ?? '';
      if (range && !/^[A-Za-z]{1,3}\d+(?::[A-Za-z]{1,3}\d+)?$/.test(range)) {
        throw new Error('Use a valid destination range, such as A1 or A1:D100.');
      }
      const writeMode = requiredValue(values, 'writeMode');
      if (writeMode !== 'append' && writeMode !== 'update') {
        throw new Error('Choose whether to append or update rows.');
      }
      return {
        ...current,
        googleSheets: {
          ...current.googleSheets,
          fieldMapping: current.googleSheets.fieldMapping ?? {
            mappings: suggestedGithubIssueMappings.map((mapping) => ({ ...mapping })),
            suggestedMappings: suggestedGithubIssueMappings.map((mapping) => ({ ...mapping })),
            confirmed: false,
          },
          destination: {
            spreadsheet: requiredValue(values, 'spreadsheet'),
            worksheet: requiredValue(values, 'worksheet'),
            range,
            writeMode,
          },
        },
      };
    }
    case 'sheets-field-mapping': {
      const mappingCount = Number(requiredValue(values, 'mappingCount'));
      if (!Number.isInteger(mappingCount) || mappingCount < 1 || mappingCount > githubIssueSourceFields.length) {
        throw new Error(`Map between 1 and ${githubIssueSourceFields.length} GitHub issue fields.`);
      }

      const mappings: GoogleSheetsFieldMapping[] = [];
      for (let index = 0; index < mappingCount; index += 1) {
        const sourceValue = requiredValue(values, `mapping${index}Source`);
        const sourceField = githubIssueSourceFields.find((field) => field.value === sourceValue)?.value;
        if (!sourceField) throw new Error('Choose a valid GitHub issue source field.');
        mappings.push({
          sourceField,
          destinationColumn: requiredValue(values, `mapping${index}Destination`),
        });
      }

      const normalizedColumns = mappings.map((mapping) => mapping.destinationColumn.toLowerCase());
      if (new Set(normalizedColumns).size !== normalizedColumns.length) {
        throw new Error('Destination column names must be unique.');
      }
      const sourceFields = mappings.map((mapping) => mapping.sourceField);
      if (new Set(sourceFields).size !== sourceFields.length) {
        throw new Error('Each GitHub source field can only be mapped once.');
      }

      const fieldMapping: SheetsFieldMappingConfiguration = {
        mappings,
        suggestedMappings: current.googleSheets.fieldMapping?.suggestedMappings ?? [],
        confirmed: true,
      };
      return {
        ...current,
        googleSheets: {
          ...current.googleSheets,
          fieldMapping,
        },
      };
    }
    case 'workflow-review':
      if (values.confirmed !== 'true') {
        throw new Error('Confirm the workflow configuration before continuing.');
      }
      return {
        ...current,
        workflowReview: { ready: true },
      };
    case 'workflow-execution':
      throw new Error('Run the simulation using the workflow execution component.');
  }
}

function toConversationHistory(messages: ChatMessageData[]): ConversationTurn[] {
  return messages.map(({ role, content }) => ({ role, content }));
}

function getPendingComponents(messages: ChatMessageData[]): ComponentId[] {
  return [...new Set(messages.flatMap((message) => (
    message.component && message.componentStatus !== 'completed' ? [message.component.componentId] : []
  )))];
}

function getComponentStatuses(messages: ChatMessageData[]): Partial<Record<ComponentId, ComponentLifecycleStatus>> {
  const statuses: Partial<Record<ComponentId, ComponentLifecycleStatus>> = {};
  messages.forEach((message) => {
    if (message.component) {
      statuses[message.component.componentId] = message.componentStatus ?? 'pending';
    }
  });
  return statuses;
}

function createAgentContext(
  messages: ChatMessageData[],
  integrationContext: IntegrationContext,
  latestSubmission?: AgentContext['latestSubmission'],
): AgentRequest {
  return {
    history: toConversationHistory(messages),
    configurations: getConfigurationsFromIntegrationContext(integrationContext),
    integrationContext,
    pendingComponents: getPendingComponents(messages),
    componentStatuses: getComponentStatuses(messages),
    ...(latestSubmission ? { latestSubmission } : {}),
  };
}

function createMessageId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export default function App() {
  const [messages, setMessages] = useState<ChatMessageData[]>([welcomeMessage]);
  const [integrationContext, setIntegrationContext] = useState<IntegrationContext>(emptyIntegrationContext);
  const [workflowState, setWorkflowState] = useState<IntegrationWorkflowState>({ steps: [], complete: false });
  const [isLoading, setIsLoading] = useState(false);
  const [agentError, setAgentError] = useState('');
  const [configuredAgentProvider, setConfiguredAgentProvider] = useState<AgentProviderName | 'unknown' | 'unavailable'>('unknown');
  const [lastResponseProvider, setLastResponseProvider] = useState<AgentProviderName>();
  const submissionInFlightRef = useRef(false);
  const messageEndRef = useRef<HTMLDivElement>(null);
  const configurations = getConfigurationsFromIntegrationContext(integrationContext);

  useEffect(() => {
    let active = true;
    void getAgentProvider()
      .then((provider) => {
        if (active) setConfiguredAgentProvider(provider);
      })
      .catch(() => {
        if (active) setConfiguredAgentProvider('unavailable');
      });
    return () => {
      active = false;
    };
  }, []);

  function scrollToLatestMessage() {
    requestAnimationFrame(() => messageEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }));
  }

  async function askAgent(context: AgentContext, currentMessages: ChatMessageData[]) {
    setIsLoading(true);
    setAgentError('');
    try {
      const response = await requestAgent(context);
      setLastResponseProvider(response.provider);
      if (response.conversationState) setIntegrationContext(response.conversationState);
      if (response.workflow) setWorkflowState(response.workflow);
      const executionStep = response.workflow?.steps.find((step) => step.componentId === 'workflow-execution');
      const executionData = response.conversationState
        ? getWorkflowExecutionData(
          getConfigurationsFromIntegrationContext(response.conversationState),
          response.conversationState.workflowReady ?? false,
          response.conversationState.workflowExecution,
        )
        : undefined;
      const messagesWithSyncedExecution = currentMessages.map((message) => (
        message.component?.componentId === 'workflow-execution' && executionData
          ? {
            ...message,
            componentStatus: executionStep?.status ?? 'needs_update',
            component: {
              ...message.component,
              props: { ...message.component.props, workflowExecution: executionData },
            },
          }
          : message
      ));
      const existingForm = response.component && [...currentMessages].reverse().find((message) => (
        message.component?.componentId === response.component?.componentId
      ));
      const messagesWithUpdatedForm = existingForm
        ? messagesWithSyncedExecution.map((message) => (
          message.id === existingForm.id
            ? {
              ...message,
              component: response.component,
              componentStatus: response.componentStatus ?? message.componentStatus,
            }
            : message
        ))
        : messagesWithSyncedExecution;
      setMessages([
        ...messagesWithUpdatedForm,
        {
          id: createMessageId(),
          role: 'assistant',
          content: response.message,
          component: existingForm ? undefined : response.component,
          componentStatus: response.component && !existingForm
            ? response.componentStatus ?? 'pending'
            : undefined,
          conversationComplete: response.conversationComplete,
          agentProvider: response.provider,
        },
      ]);
    } catch (error) {
      setAgentError(error instanceof Error ? error.message : 'The mock agent could not respond. Please try again.');
    } finally {
      setIsLoading(false);
      scrollToLatestMessage();
    }
  }

  function sendMessage(text: string, messageBase: ChatMessageData[] = messages) {
    if (isLoading) return;
    const userMessage: ChatMessageData = {
      id: createMessageId(),
      role: 'user',
      content: text,
    };
    const nextMessages = [...messageBase, userMessage];
    setMessages(nextMessages);
    void askAgent(createAgentContext(nextMessages, integrationContext), nextMessages);
    scrollToLatestMessage();
  }

  function submitComponent(messageId: string, componentId: ComponentId, values: ComponentFormValues) {
    if (submissionInFlightRef.current) {
      setAgentError('That form submission is already being processed.');
      return;
    }
    if (isLoading) {
      setAgentError('Please wait for the assistant to finish before submitting the form.');
      return;
    }
    const submittedMessage = messages.find((message) => message.id === messageId);
    if (
      !submittedMessage?.component
      || submittedMessage.component.componentId !== componentId
      || (submittedMessage.componentStatus === 'completed' && componentId !== 'workflow-execution')
    ) {
      setAgentError('This form is no longer active. Reopen it before submitting changes.');
      return;
    }
    if (componentId === 'workflow-execution') {
      if (values.runSimulation !== 'true') {
        setAgentError('Choose Run Simulation to start the local preview.');
        return;
      }
      const validationErrors = getWorkflowSimulationValidationErrors(
        configurations,
        integrationContext.workflowReady ?? false,
      );
      if (validationErrors.length > 0) {
        setAgentError(validationErrors.join(' '));
        return;
      }

      let result: WorkflowSimulationResult;
      try {
        result = runWorkflowSimulation(configurations, integrationContext.workflowReady ?? false);
      } catch (error) {
        setAgentError(error instanceof Error ? error.message : 'The workflow simulation could not run.');
        return;
      }

      submissionInFlightRef.current = true;
      const nextIntegrationContext = { ...integrationContext, workflowExecution: result };
      const nextMessages = messages.map((message) => (
        message.id === messageId && message.component
          ? {
            ...message,
            componentStatus: 'completed' as const,
            component: {
              ...message.component,
              props: {
                ...message.component.props,
                workflowExecution: getWorkflowExecutionData(
                  configurations,
                  nextIntegrationContext.workflowReady ?? false,
                  result,
                ),
              },
            },
          }
          : message
      ));
      setMessages(nextMessages);
      setIntegrationContext(nextIntegrationContext);
      void askAgent(
        createAgentContext(nextMessages, nextIntegrationContext, { componentId, values }),
        nextMessages,
      ).finally(() => {
        submissionInFlightRef.current = false;
      });
      scrollToLatestMessage();
      return;
    }
    if (componentId === 'workflow-review') {
      const requiredSteps = workflowState.steps.filter((step) => (
        step.componentId !== 'workflow-review' && step.componentId !== 'workflow-execution'
      ));
      if (requiredSteps.length === 0 || requiredSteps.some((step) => step.status !== 'completed')) {
        setAgentError('Complete and validate every required configuration step before confirming.');
        return;
      }
    }
    submissionInFlightRef.current = true;
    let nextConfigurations: IntegrationConfigurationState;
    try {
      nextConfigurations = saveConfiguration(configurations, componentId, values);
    } catch (error) {
      submissionInFlightRef.current = false;
      setAgentError(error instanceof Error ? error.message : 'The submitted configuration is incomplete.');
      return;
    }
    const nextIntegrationContext = mergeConfigurationsIntoIntegrationContext(
      integrationContext,
      nextConfigurations,
      componentId,
    );
    const summary = summarizeConfigurationChanges(configurations, nextConfigurations, componentId);
    const nextMessages = messages.map((message) => (
      message.id === messageId ? { ...message, componentStatus: 'completed' as const } : message
    ));
    setMessages(nextMessages);
    setIntegrationContext(nextIntegrationContext);
    void askAgent(
      createAgentContext(nextMessages, nextIntegrationContext, {
        componentId,
        values,
        ...(summary ? { summary } : {}),
      }),
      nextMessages,
    ).finally(() => {
      submissionInFlightRef.current = false;
    });
    scrollToLatestMessage();
  }

  function updateComponentStatus(messageId: string, status: ComponentLifecycleStatus) {
    const componentId = messages.find((message) => (
      message.id === messageId && message.componentStatus === 'pending'
    ))?.component?.componentId;
    if (componentId) {
      setWorkflowState((currentWorkflow) => ({
        ...currentWorkflow,
        steps: currentWorkflow.steps.map((step) => (
          step.componentId === componentId ? { ...step, status } : step
        )),
      }));
    }
    setMessages((currentMessages) => currentMessages.map((message) => (
      message.id === messageId && message.componentStatus === 'pending'
        ? { ...message, componentStatus: status }
        : message
    )));
  }

  function startNewConversation() {
    if (isLoading) return;
    setMessages([welcomeMessage]);
    setIntegrationContext(emptyIntegrationContext());
    setWorkflowState({ steps: [], complete: false });
    setAgentError('');
  }

  function editComponent(componentId: ComponentId) {
    sendMessage(editPrompts[componentId]);
  }

  function editReviewSection(messageId: string, componentId: ComponentId) {
    if (isLoading) return;
    const messagesWithReviewClosed = messages.map((message) => (
      message.id === messageId && message.component?.componentId === 'workflow-review'
        ? { ...message, componentStatus: 'completed' as const }
        : message
    ));
    setMessages(messagesWithReviewClosed);
    sendMessage(editPrompts[componentId], messagesWithReviewClosed);
  }

  const showSuggestions = messages.length === 1;
  const displayedProvider = lastResponseProvider ?? configuredAgentProvider;
  const providerFallback = configuredAgentProvider === 'gemini' && lastResponseProvider === 'mock';
  const providerLabel = displayedProvider === 'gemini'
    ? 'Gemini agent'
    : displayedProvider === 'mock'
      ? providerFallback ? 'Mock fallback' : 'Local mock agent'
      : displayedProvider === 'unavailable'
        ? 'Agent unavailable'
        : 'Checking agent';
  const providerDescription = configuredAgentProvider === 'gemini'
    ? providerFallback ? 'Gemini configured · mock fallback used' : 'Gemini provider configured'
    : configuredAgentProvider === 'mock'
      ? 'Local rules-based provider'
      : configuredAgentProvider === 'unavailable'
        ? 'Runtime provider could not be reached'
        : 'Checking server configuration';

  return (
    <div className="conversation-app">
      <aside className="conversation-sidebar">
        <a className="brand" href="#" aria-label="Demo home">
          <span className="brand-mark"><span /><span /><span /></span>
          <span>Demo<span className="brand-dot">.</span></span>
        </a>
        <button className="new-chat-button" type="button" onClick={startNewConversation} disabled={isLoading}>
          <span>＋</span> New conversation
        </button>
        <div className="sidebar-section-label">WORKSPACE</div>
        <div className="sidebar-workspace">
          <span className="workspace-icon">W</span>
          <span><strong>Integration assistant</strong><small>WSO2 Project 743</small></span>
        </div>
        <div className="sidebar-spacer" />
        <div className="agent-mode-card">
          <span className="mode-indicator" />
          <div><strong>{providerLabel}</strong><span>{providerDescription}</span></div>
        </div>
        <div className="profile">
          <span className="avatar">L</span>
          <span className="profile-copy"><strong>Local preview</strong><small>Demo workspace</small></span>
          <span className="more-button" aria-hidden="true">···</span>
        </div>
      </aside>

      <main className="conversation-main">
        <header className="conversation-topbar">
          <div><span className="topbar-title">Integration assistant</span><span className="topbar-divider">/</span><span className="topbar-subtitle">New conversation</span></div>
          <div className="agent-status"><span /> {providerLabel} <span className="status-caret" aria-hidden="true">⌄</span></div>
        </header>

        <section className="conversation-stage" aria-label="Conversation">
          <div className="chat-scroll-area">
            <div className="chat-thread">
              <div className="thread-date">TODAY</div>
              <WorkflowProgress workflow={workflowState} />
              {messages.map((message) => (
                <ChatMessage
                  key={message.id}
                  message={message}
                  onFormSubmit={submitComponent}
                  onComponentStatusChange={updateComponentStatus}
                  onEditComponent={editComponent}
                  onEditReviewSection={editReviewSection}
                />
              ))}
              {isLoading && (
                <div className="typing-indicator" role="status" aria-label="Assistant is thinking">
                  <span className="message-avatar agent-avatar"><span className="agent-glyph">✳</span></span>
                  <div className="typing-content"><strong>Demo assistant</strong><span className="typing-dots"><i /><i /><i /></span></div>
                </div>
              )}
              {agentError && <div className="chat-error" role="alert">{agentError}</div>}
              <div ref={messageEndRef} />
            </div>
          </div>

          <div className="composer-area">
            {showSuggestions && (
              <div className="suggestion-list" aria-label="Example requests">
                {suggestions.map((suggestion) => (
                  <button type="button" key={suggestion} onClick={() => sendMessage(suggestion)}>
                    <span aria-hidden="true">↗</span>{suggestion}
                  </button>
                ))}
              </div>
            )}
            <ChatComposer disabled={isLoading} onSend={sendMessage} />
            <p className="composer-disclaimer">
              {configuredAgentProvider === 'gemini'
                ? 'Gemini may process conversation text. No GitHub or Google Sheets integration is contacted.'
                : configuredAgentProvider === 'mock'
                  ? 'Local mock only. No AI model, API, OAuth flow, or integration is contacted.'
                  : 'Agent runtime status is unavailable. No GitHub or Google Sheets integration is contacted.'}
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
