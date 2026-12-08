import { type FormEvent } from 'react';
import type {
  CatalogFormProps,
  ComponentFormValues,
  WorkflowSimulationStage,
} from '../../types/ComponentTypes';
import { FormActions } from '../common/FormActions';

const pendingStages: WorkflowSimulationStage[] = [
  { id: 'validate-configuration', label: 'Validating workflow configuration', status: 'pending' },
  { id: 'retrieve-issues', label: 'Retrieving GitHub issues', status: 'pending' },
  { id: 'transform-issues', label: 'Transforming issue data', status: 'pending' },
  { id: 'prepare-sheets-rows', label: 'Preparing Google Sheets rows', status: 'pending' },
  { id: 'simulation-completed', label: 'Simulation completed', status: 'pending' },
];

function displayCell(value: string | number | string[]) {
  if (Array.isArray(value)) return value.length > 0 ? value.join(', ') : '—';
  return value === '' ? '—' : String(value);
}

function displayOptional(value?: string | number) {
  return value === undefined || value === '' ? 'Any' : String(value);
}

export function WorkflowExecution({ initialValues, onSubmit }: CatalogFormProps) {
  const execution = initialValues?.workflowExecution;
  const result = execution?.result;
  const validationErrors = execution?.validationErrors ?? ['Workflow execution details are unavailable.'];
  const canRun = execution !== undefined && validationErrors.length === 0;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canRun) return;
    const values: ComponentFormValues = { runSimulation: 'true' };
    onSubmit(values);
  }

  return (
    <form className="catalog-form workflow-execution-form" onSubmit={handleSubmit}>
      <div className="workflow-simulation-notice" role="note">
        <strong>Simulation only</strong>
        <span>Mock issue data is used. No GitHub or Google Sheets API is contacted, and no data is transferred.</span>
      </div>

      <section className="workflow-execution-config" aria-label="Simulation configuration">
        <h3>Configuration to simulate</h3>
        <div><span>Repository</span><strong>{execution?.repository ?? 'Not configured'}</strong></div>
        <div><span>Issue state</span><strong>{execution?.issueState ?? 'Not configured'}</strong></div>
        <div><span>Labels</span><strong>{displayOptional(execution?.labels)}</strong></div>
        <div><span>Assignee</span><strong>{displayOptional(execution?.assignee)}</strong></div>
        <div><span>Maximum issues</span><strong>{execution?.limit ?? 'Not configured'}</strong></div>
        <div><span>Spreadsheet</span><strong>{execution?.spreadsheet ?? 'Not configured'}</strong></div>
        <div><span>Worksheet</span><strong>{execution?.worksheet ?? 'Not configured'}</strong></div>
      </section>

      {validationErrors.length > 0 && (
        <div className="workflow-execution-errors" role="alert">
          <strong>Simulation is unavailable</strong>
          <ul>{validationErrors.map((error) => <li key={error}>{error}</li>)}</ul>
        </div>
      )}

      <section className="workflow-execution-stages" aria-label="Simulation progress">
        <h3>Simulation progress</h3>
        <ol>
          {(result?.stages ?? pendingStages).map((stage) => (
            <li className={`workflow-execution-stage ${stage.status}`} key={stage.id}>
              <span className="workflow-execution-stage-mark" aria-hidden="true">
                {stage.status === 'completed' ? '✓' : '○'}
              </span>
              <div>
                <strong>{stage.label}</strong>
                {stage.detail && <span>{stage.detail}</span>}
              </div>
              <span className="workflow-execution-stage-status">
                {stage.status === 'completed' ? 'Completed' : 'Pending'}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {result && (
        <section className="workflow-execution-result" aria-label="Simulation result">
          <h3>Simulation result</h3>
          <div className="workflow-execution-summary">
            <div><span>Issues retrieved</span><strong>{result.issueCount}</strong></div>
            <div><span>Rows prepared</span><strong>{result.rowCount}</strong></div>
          </div>
          <p className="workflow-execution-destination">
            Prepared for <strong>{result.spreadsheet}</strong> / <strong>{result.worksheet}</strong>
            {' '}from <strong>{result.repository}</strong>.
          </p>
          <div className="workflow-execution-table-wrap">
            <table className="workflow-execution-table">
              <thead>
                <tr>{result.columns.map((column) => <th key={column}>{column}</th>)}</tr>
              </thead>
              <tbody>
                {result.rows.map((row, index) => (
                  <tr key={`${result.completedAt}-${index}`}>
                    {result.columns.map((column) => (
                      <td key={column}>{displayCell(row[column] ?? '')}</td>
                    ))}
                  </tr>
                ))}
                {result.rows.length === 0 && (
                  <tr><td colSpan={Math.max(result.columns.length, 1)}>No issues matched the configured filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="workflow-execution-finish">
            Simulation finished at {new Date(result.completedAt).toLocaleString()}. These rows are only a preview; nothing was written.
          </p>
        </section>
      )}

      <FormActions
        note="All execution steps are local and simulated."
        disabled={!canRun}
      >
        {result ? 'Run Simulation Again' : 'Run Simulation'}
      </FormActions>
    </form>
  );
}
