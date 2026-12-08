import { type FormEvent, type ReactNode } from 'react';
import { githubIssueSourceFields } from '../../data/mockData';
import type {
  CatalogFormProps,
  ComponentFormValues,
  ComponentId,
  GoogleSheetsFieldMapping,
} from '../../types/ComponentTypes';
import { FormActions } from '../common/FormActions';

function valueOrNotConfigured(value?: string | number) {
  return value === undefined || value === '' ? 'Not configured' : String(value);
}

function getMappingErrors(mappings: GoogleSheetsFieldMapping[]) {
  const errors: string[] = [];
  if (mappings.length === 0) errors.push('Add at least one field mapping.');
  if (mappings.some((mapping) => !githubIssueSourceFields.some((field) => field.value === mapping.sourceField))) {
    errors.push('Choose a valid GitHub issue source field for every mapping.');
  }
  if (mappings.some((mapping) => !mapping.destinationColumn.trim())) {
    errors.push('Enter a destination column name for every mapping.');
  }
  const sources = mappings.map((mapping) => mapping.sourceField);
  if (new Set(sources).size !== sources.length) errors.push('Each source field can only be mapped once.');
  const destinations = mappings.map((mapping) => mapping.destinationColumn.trim().toLowerCase());
  if (new Set(destinations).size !== destinations.length) errors.push('Destination column names must be unique.');
  return errors;
}

function writeModeLabel(writeMode?: string) {
  if (writeMode === 'append') return 'Append new rows';
  if (writeMode === 'update') return 'Update existing rows';
  return valueOrNotConfigured(writeMode);
}

function sourceFieldLabel(sourceField: string) {
  return githubIssueSourceFields.find((field) => field.value === sourceField)?.label
    ?? sourceField;
}

function SummarySection({
  title,
  componentId,
  editLabel = 'Edit',
  onEdit,
  children,
}: {
  title: string;
  componentId: ComponentId;
  editLabel?: string;
  onEdit?: (componentId: ComponentId) => void;
  children: ReactNode;
}) {
  return (
    <section className="workflow-review-section">
      <div className="workflow-review-section-heading">
        <h3>{title}</h3>
        <button
          className="component-edit-button"
          type="button"
          onClick={() => onEdit?.(componentId)}
          disabled={!onEdit}
        >
          {editLabel}
        </button>
      </div>
      {children}
    </section>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="workflow-review-row">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export function WorkflowReview({ initialValues, onSubmit, onEdit }: CatalogFormProps) {
  const review = initialValues?.workflowReview;
  const mappings = review?.fieldMappings ?? [];
  const validationErrors = [
    ...(review?.missingInformation ?? []),
    ...getMappingErrors(mappings),
  ];
  if (!review) validationErrors.unshift('Workflow summary is unavailable.');
  if (review && !review.requiredComponentsComplete && validationErrors.length === 0) {
    validationErrors.push('Complete all required configuration steps before confirming.');
  }
  const canConfirm = Boolean(review?.requiredComponentsComplete && validationErrors.length === 0);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canConfirm) return;
    const values: ComponentFormValues = { confirmed: 'true' };
    onSubmit(values);
  }

  return (
    <form className="catalog-form workflow-review-form" onSubmit={handleSubmit}>
      <div className="workflow-review-summary">
        <SummarySection
          title="GitHub Source"
          componentId="github-connection"
          editLabel="Edit connection"
          onEdit={onEdit}
        >
          <SummaryRow label="GitHub account" value={valueOrNotConfigured(review?.githubAccount)} />
          <SummaryRow label="Repository" value={valueOrNotConfigured(review?.repository)} />
          <SummaryRow label="Issue state" value={valueOrNotConfigured(review?.issueState)} />
          <SummaryRow label="Labels" value={review?.labels ? review.labels : 'Any label'} />
          <SummaryRow label="Assignee" value={review?.assignee ? review.assignee : 'Any assignee'} />
          <SummaryRow label="Maximum issues" value={valueOrNotConfigured(review?.limit)} />
          <div className="workflow-review-section-subedit">
            <button
              className="component-edit-button"
              type="button"
              onClick={() => onEdit?.('github-issues')}
              disabled={!onEdit}
            >
              Edit issue filters
            </button>
          </div>
        </SummarySection>

        <SummarySection
          title="Google Sheets Destination"
          componentId="google-sheets-connection"
          editLabel="Edit connection"
          onEdit={onEdit}
        >
          <SummaryRow label="Connected account/email" value={valueOrNotConfigured(review?.googleAccount)} />
          <SummaryRow label="Spreadsheet" value={valueOrNotConfigured(review?.spreadsheet)} />
          <SummaryRow label="Worksheet" value={valueOrNotConfigured(review?.worksheet)} />
          <SummaryRow label="Write mode" value={writeModeLabel(review?.writeMode)} />
          {review?.range && <SummaryRow label="Range" value={review.range} />}
          <div className="workflow-review-section-subedit">
            <button
              className="component-edit-button"
              type="button"
              onClick={() => onEdit?.('sheets-destination')}
              disabled={!onEdit}
            >
              Edit destination
            </button>
          </div>
        </SummarySection>

        <SummarySection
          title="Field Mappings"
          componentId="sheets-field-mapping"
          editLabel="Edit mappings"
          onEdit={onEdit}
        >
          {mappings.length > 0 ? (
            <div className="workflow-review-table-wrap">
              <table className="workflow-review-table">
                <thead>
                  <tr><th>GitHub issue field</th><th>Google Sheets column</th></tr>
                </thead>
                <tbody>
                  {mappings.map((mapping) => (
                    <tr key={`${mapping.sourceField}-${mapping.destinationColumn}`}>
                      <td>{sourceFieldLabel(mapping.sourceField)}</td>
                      <td>{mapping.destinationColumn}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="workflow-review-empty">No field mappings configured.</p>
          )}
        </SummarySection>
      </div>

      {validationErrors.length > 0 && (
        <div className="workflow-review-validation" role="alert">
          <strong>Review required before confirmation</strong>
          <ul>
            {[...new Set(validationErrors)].map((error) => <li key={error}>{error}</li>)}
          </ul>
        </div>
      )}
      <FormActions note="Configuration only; this does not execute or transfer data." disabled={!canConfirm}>
        Confirm Workflow
      </FormActions>
    </form>
  );
}
