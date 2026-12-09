import assert from 'node:assert/strict';
import test from 'node:test';
import type { ChatMessage, IntegrationConfigurationState } from '../types/AgentTypes.ts';
import type { WorkflowSimulationResult } from '../types/ComponentTypes.ts';
import {
  clearInvalidatedWorkflowExecution,
  submitConfigurationWithWorkflowExecutionState,
} from './workflowExecutionState.ts';

const previousResult: WorkflowSimulationResult = {
  repository: 'owner/repo',
  spreadsheet: 'sheet-issues',
  worksheet: 'Issues',
  columns: ['Title'],
  issueCount: 1,
  rowCount: 1,
  issues: [],
  rows: [{ Title: 'Prior simulated issue' }],
  stages: [],
  completedAt: '2026-12-09T00:00:00.000Z',
};

const executionMessage: ChatMessage = {
  id: 'execution',
  role: 'assistant',
  content: 'Simulation completed.',
  componentStatus: 'completed',
  component: {
    componentId: 'workflow-execution',
    props: {
      workflowExecution: {
        validationErrors: [],
        result: previousResult,
      },
    },
  },
};

const configurations: IntegrationConfigurationState = {
  github: {},
  googleSheets: {},
};

function hasResult(messages: ChatMessage[]): boolean {
  const value = messages[0]?.component?.props?.workflowExecution;
  return value !== null
    && typeof value === 'object'
    && 'result' in value
    && Boolean(value.result);
}

test('clears stale execution props and marks the component for revalidation', () => {
  const updatedMessages = clearInvalidatedWorkflowExecution(
    [executionMessage],
    configurations,
    false,
  );
  const executionData = updatedMessages[0]?.component?.props?.workflowExecution;

  assert.equal(updatedMessages[0]?.componentStatus, 'needs_update');
  assert.ok(executionData && typeof executionData === 'object');
  assert.equal('result' in executionData, false);
  assert.ok('validationErrors' in executionData);
  assert.ok(Array.isArray(executionData.validationErrors));
  assert.ok(executionData.validationErrors.includes(
    'Confirm the workflow configuration before running a simulation.',
  ));
});

test('commits cleared messages before starting the agent request', async () => {
  const events: string[] = [];
  let committedMessages: ChatMessage[] | undefined;

  const request = submitConfigurationWithWorkflowExecutionState(
    [executionMessage],
    () => ({
      configurations,
      workflowReady: false,
      invalidateExecution: true,
      context: { workflowReady: false },
    }),
    (messages) => {
      events.push('commit');
      committedMessages = messages;
    },
    (messages) => {
      events.push('request');
      assert.equal(committedMessages, messages);
      assert.equal(hasResult(messages), false);
      return Promise.resolve();
    },
  );

  await request;
  assert.deepEqual(events, ['commit', 'request']);
});

test('keeps the preview cleared when the agent request fails', async () => {
  let committedMessages: ChatMessage[] | undefined;

  const request = submitConfigurationWithWorkflowExecutionState(
    [executionMessage],
    () => ({
      configurations,
      workflowReady: false,
      invalidateExecution: true,
      context: { workflowReady: false },
    }),
    (messages) => {
      committedMessages = messages;
    },
    (messages) => {
      assert.equal(committedMessages, messages);
      assert.equal(hasResult(messages), false);
      return Promise.reject(new Error('Agent request failed.'));
    },
  );

  await assert.rejects(request, /Agent request failed/);
  assert.ok(committedMessages);
  assert.equal(hasResult(committedMessages), false);
});

test('does not commit or clear the preview when configuration saving fails', () => {
  let committed = false;
  let requestStarted = false;

  assert.throws(
    () => submitConfigurationWithWorkflowExecutionState(
      [executionMessage],
      () => {
        throw new Error('Invalid configuration.');
      },
      () => {
        committed = true;
      },
      () => {
        requestStarted = true;
      },
    ),
    /Invalid configuration/,
  );

  assert.equal(committed, false);
  assert.equal(requestStarted, false);
  assert.equal(hasResult([executionMessage]), true);
});
