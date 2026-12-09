import { flushSync } from 'react-dom';
import type { ChatMessage, IntegrationConfigurationState } from '../types/AgentTypes.ts';
import { getWorkflowExecutionData } from './workflowSimulation.ts';

function hasWorkflowExecutionResult(value: unknown): boolean {
  return value !== null
    && typeof value === 'object'
    && 'result' in value
    && Boolean(value.result);
}

export function clearInvalidatedWorkflowExecution(
  messages: ChatMessage[],
  configurations: IntegrationConfigurationState,
  workflowReady: boolean,
): ChatMessage[] {
  const executionData = getWorkflowExecutionData(configurations, workflowReady);

  return messages.map((message) => {
    const component = message.component;
    if (
      component?.componentId !== 'workflow-execution'
      || !hasWorkflowExecutionResult(component.props?.workflowExecution)
    ) {
      return message;
    }

    return {
      ...message,
      componentStatus: 'needs_update',
      component: {
        ...component,
        props: {
          ...component.props,
          workflowExecution: executionData,
        },
      },
    };
  });
}

interface ConfigurationSubmissionState<TContext> {
  configurations: IntegrationConfigurationState;
  workflowReady: boolean;
  invalidateExecution: boolean;
  context: TContext;
  summary?: string;
}

export function submitConfigurationWithWorkflowExecutionState<
  TState extends ConfigurationSubmissionState<unknown>,
  TResult,
>(
  messages: ChatMessage[],
  saveConfiguration: () => TState,
  commitState: (messages: ChatMessage[], state: TState) => void,
  startAgentRequest: (messages: ChatMessage[], state: TState) => TResult,
): TResult {
  const state = saveConfiguration();
  const nextMessages = state.invalidateExecution
    ? clearInvalidatedWorkflowExecution(messages, state.configurations, state.workflowReady)
    : messages;

  flushSync(() => commitState(nextMessages, state));
  return startAgentRequest(nextMessages, state);
}
