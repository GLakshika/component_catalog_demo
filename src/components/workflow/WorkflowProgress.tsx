import { getComponentById } from '../../registry/componentRegistry';
import type { IntegrationWorkflowState } from '../../types/AgentTypes';
import type { ComponentLifecycleStatus } from '../../types/ComponentTypes';

interface WorkflowProgressProps {
  workflow: IntegrationWorkflowState;
}

const statusLabels: Record<ComponentLifecycleStatus, string> = {
  pending: 'Pending',
  active: 'Current',
  completed: 'Completed',
  needs_update: 'Needs review',
};

const statusMarks: Record<ComponentLifecycleStatus, string> = {
  pending: '○',
  active: '●',
  completed: '✓',
  needs_update: '!',
};

export function WorkflowProgress({ workflow }: WorkflowProgressProps) {
  if (workflow.steps.length === 0) return null;

  const completedCount = workflow.steps.filter((step) => step.status === 'completed').length;
  const title = workflow.goal === 'github-issues-to-google-sheets'
    ? 'GitHub Issues → Google Sheets'
    : 'Integration setup';

  return (
    <section className="workflow-progress" aria-label="Integration workflow progress">
      <div className="workflow-progress-heading">
        <div>
          <strong>{title}</strong>
          <span>
            {workflow.simulationCompleted
              ? 'Simulation completed · no data transferred'
              : workflow.readyForExecution
                ? 'Ready for simulation · preview only'
              : workflow.complete
                ? 'Configuration complete · preview only'
                : 'Configuration progress'}
          </span>
        </div>
        <span className="workflow-progress-count">{completedCount}/{workflow.steps.length}</span>
      </div>
      <ol className="workflow-progress-steps">
        {workflow.steps.map((step) => {
          const definition = getComponentById(step.componentId);
          return (
            <li className={`workflow-step ${step.status}`} key={step.componentId}>
              <span className="workflow-step-mark" aria-hidden="true">{statusMarks[step.status]}</span>
              <span className="workflow-step-name">{definition?.name ?? step.componentId}</span>
              <span className="workflow-step-status">{statusLabels[step.status]}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
