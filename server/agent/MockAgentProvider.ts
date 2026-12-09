import {
  getWorkflowState,
  respondToConversation,
  updateIntegrationContext,
} from '../../src/services/mockAgentService.ts';
import { getConfigurationsFromIntegrationContext } from '../../src/services/integrationContext.ts';
import type { AgentProvider } from './AgentProvider.ts';
import type {
  AgentApiResponse,
  AgentContext,
  AgentRequest,
} from '../../src/types/AgentTypes.ts';

const storedTokenMarker = '[configured locally]';

function restoreTokenPresence(request: AgentRequest): AgentContext {
  const token = request.githubTokenConfigured ? storedTokenMarker : '';
  const integrationContext = {
    ...request.integrationContext,
    github: {
      ...request.integrationContext.github,
      ...(request.integrationContext.github.connection
        ? { connection: { ...request.integrationContext.github.connection, token } }
        : {}),
    },
  };
  const configurations = {
    ...request.configurations,
    github: {
      ...request.configurations.github,
      ...(request.configurations.github.connection
        ? { connection: { ...request.configurations.github.connection, token } }
        : {}),
    },
  };
  const latestSubmission = request.latestSubmission?.componentId === 'github-connection'
    ? {
      ...request.latestSubmission,
      values: { ...request.latestSubmission.values, token: '' },
    }
    : request.latestSubmission;

  return {
    ...request,
    integrationContext,
    configurations,
    ...(latestSubmission ? { latestSubmission } : {}),
  };
}

function withoutToken(response: AgentApiResponse): AgentApiResponse {
  const conversationState = response.conversationState?.github.connection
    ? {
      ...response.conversationState,
      github: {
        ...response.conversationState.github,
        connection: { ...response.conversationState.github.connection, token: '' },
      },
    }
    : response.conversationState;
  const component = response.component?.componentId === 'github-connection'
    ? {
      ...response.component,
      props: {
        ...response.component.props,
        token: '',
      },
    }
    : response.component;

  return {
    ...response,
    ...(conversationState ? { conversationState } : {}),
    ...(component ? { component } : {}),
  };
}

export class MockAgentProvider implements AgentProvider {
  readonly providerName = 'mock' as const;

  async respond(request: AgentRequest): Promise<AgentApiResponse> {
    const restoredRequest = restoreTokenPresence(request);
    const latestUserText = [...restoredRequest.history].reverse()
      .find((turn) => turn.role === 'user')?.content ?? '';
    let integrationContext = restoredRequest.latestSubmission
      ? restoredRequest.integrationContext
      : updateIntegrationContext(restoredRequest.integrationContext, latestUserText);
    let context: AgentContext = {
      ...restoredRequest,
      integrationContext,
      configurations: getConfigurationsFromIntegrationContext(integrationContext),
    };
    const initialWorkflow = getWorkflowState(context);
    if (
      integrationContext.workflowReady !== initialWorkflow.readyForExecution
      || (!initialWorkflow.readyForExecution && integrationContext.workflowExecution)
    ) {
      integrationContext = {
        ...integrationContext,
        workflowReady: initialWorkflow.readyForExecution,
        ...(initialWorkflow.readyForExecution ? {} : { workflowExecution: undefined }),
      };
      context = {
        ...context,
        integrationContext,
        configurations: getConfigurationsFromIntegrationContext(integrationContext),
      };
    }
    const response = await respondToConversation(context);
    const componentStatuses = { ...context.componentStatuses };
    if (response.component) {
      componentStatuses[response.component.componentId] = response.componentStatus
        ?? componentStatuses[response.component.componentId]
        ?? 'pending';
    }
    const workflow = getWorkflowState({ ...context, componentStatuses });
    const responseWithState: AgentApiResponse = {
      ...response,
      provider: this.providerName,
      conversationState: integrationContext,
      workflow,
      missingInformation: workflow.steps
        .filter((step) => step.status !== 'completed')
        .flatMap((step) => step.missingInformation),
      ...(
        !response.component
        && !response.conversationComplete
        && response.message.includes('?')
          ? { clarification: response.message }
          : {}
      ),
    };

    return withoutToken(responseWithState);
  }
}
