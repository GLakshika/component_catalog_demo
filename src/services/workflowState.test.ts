import assert from 'node:assert/strict';
import test from 'node:test';
import type { AgentContext } from '../types/AgentTypes.ts';
import { getWorkflowState } from './mockAgentService.ts';

test('incomplete workflow configuration cannot be marked complete', () => {
  const context: AgentContext = {
    history: [{ role: 'user', content: 'Retrieve GitHub issues and save them in Google Sheets.' }],
    configurations: {
      github: {},
      googleSheets: {},
    },
    integrationContext: {
      goal: 'github-issues-to-google-sheets',
      workflowReady: true,
      github: {},
      googleSheets: {},
    },
  };

  const workflow = getWorkflowState(context);

  assert.equal(workflow.complete, false);
  assert.equal(workflow.readyForExecution, false);
  assert.ok(workflow.steps.some((step) => step.status !== 'completed'));
});
