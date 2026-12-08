import { useState, type FormEvent } from 'react';
import { githubIssueSourceFields, spreadsheets } from '../../data/mockData';
import { getMockIssuePreview } from '../../services/workflowSimulation';
import type {
  CatalogFormProps,
  ComponentFormValues,
  GoogleSheetsFieldMapping,
} from '../../types/ComponentTypes';
import { FormActions } from '../common/FormActions';
import { FormFeedback } from '../common/FormFeedback';
import { FormField } from '../common/FormField';
import { SelectField } from '../common/SelectField';

interface MappingFieldErrors {
  sourceField?: string;
  destinationColumn?: string;
}

function getMappingFieldErrors(
  mappings: GoogleSheetsFieldMapping[],
): Record<number, MappingFieldErrors> {
  const errors: Record<number, MappingFieldErrors> = {};

  mappings.forEach((mapping, index) => {
    const rowErrors: MappingFieldErrors = {};
    const isKnownSourceField = githubIssueSourceFields.some((field) => field.value === mapping.sourceField);
    if (!isKnownSourceField) {
      rowErrors.sourceField = 'Choose a GitHub source field.';
    } else if (mappings.some((candidate, candidateIndex) => (
      candidateIndex !== index && candidate.sourceField === mapping.sourceField
    ))) {
      rowErrors.sourceField = 'This source field is already mapped.';
    }

    const destinationColumn = mapping.destinationColumn.trim().toLowerCase();
    if (!destinationColumn) {
      rowErrors.destinationColumn = 'Enter a destination column name.';
    } else if (mappings.some((candidate, candidateIndex) => (
      candidateIndex !== index
      && candidate.destinationColumn.trim().toLowerCase() === destinationColumn
    ))) {
      rowErrors.destinationColumn = 'Destination column names must be unique.';
    }

    if (Object.keys(rowErrors).length > 0) errors[index] = rowErrors;
  });

  return errors;
}

export function SheetsFieldMapping({ initialValues, highlightedFields = [], onSubmit }: CatalogFormProps) {
  const [mappings, setMappings] = useState<GoogleSheetsFieldMapping[]>(
    () => initialValues?.fieldMappings?.map((mapping) => ({ ...mapping })) ?? [],
  );
  const suggestedMappings = initialValues?.suggestedFieldMappings ?? [];
  const [error, setError] = useState('');
  const [mappingErrors, setMappingErrors] = useState<Record<number, MappingFieldErrors>>({});
  const [isSourcePickerOpen, setIsSourcePickerOpen] = useState(false);
  const [sourceFieldToAdd, setSourceFieldToAdd] = useState('');

  const availableSourceFields = githubIssueSourceFields.filter(({ value }) => (
    !mappings.some((mapping) => mapping.sourceField === value)
  ));
  const repository = initialValues?.repository ?? 'sample/repository';
  const spreadsheetLabel = spreadsheets.find(
    (spreadsheet) => spreadsheet.value === initialValues?.spreadsheet,
  )?.label ?? initialValues?.spreadsheet ?? 'Selected spreadsheet';
  const worksheet = initialValues?.worksheet ?? 'Selected worksheet';
  const previewIssues = getMockIssuePreview(repository, 3);

  function getPreviewCell(issue: (typeof previewIssues)[number], sourceField: GoogleSheetsFieldMapping['sourceField']) {
    const value = issue[sourceField];
    if (Array.isArray(value)) return value.join(', ') || '—';
    return value ?? '—';
  }

  function updateMapping(index: number, patch: Partial<GoogleSheetsFieldMapping>) {
    const nextMappings = mappings.map((mapping, currentIndex) => (
      currentIndex === index ? { ...mapping, ...patch } : mapping
    ));
    const conflictingIndex = patch.sourceField
      ? mappings.findIndex((mapping, currentIndex) => (
        currentIndex !== index && mapping.sourceField === patch.sourceField
      ))
      : -1;
    if (patch.sourceField && conflictingIndex >= 0) {
      nextMappings[conflictingIndex] = {
        ...nextMappings[conflictingIndex],
        sourceField: mappings[index].sourceField,
      };
    }
    const nextErrors = getMappingFieldErrors(nextMappings);
    setMappings(nextMappings);
    setMappingErrors(nextErrors);
    setError(Object.keys(nextErrors).length > 0 ? 'Fix the highlighted mapping fields before submitting.' : '');
  }

  function addMapping(sourceField: string) {
    const selectedField = githubIssueSourceFields.find((field) => field.value === sourceField);
    if (!selectedField) return;
    if (mappings.some((mapping) => mapping.sourceField === selectedField.value)) {
      setError('This source field is already mapped.');
      return;
    }
    const nextMappings = [
      ...mappings,
      {
        sourceField: selectedField.value,
        destinationColumn: selectedField.defaultColumn,
      },
    ];
    setMappings(nextMappings);
    const nextErrors = getMappingFieldErrors(nextMappings);
    setMappingErrors(nextErrors);
    setError(Object.keys(nextErrors).length > 0 ? 'Fix the highlighted mapping fields before submitting.' : '');
    setIsSourcePickerOpen(false);
    setSourceFieldToAdd('');
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mappings.length === 0) {
      setMappingErrors({});
      setError('Add at least one source-to-column mapping.');
      return;
    }

    const nextErrors = getMappingFieldErrors(mappings);
    setMappingErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setError('Fix the highlighted mapping fields before submitting.');
      return;
    }

    const values: ComponentFormValues = { mappingCount: String(mappings.length) };
    mappings.forEach((mapping, index) => {
      values[`mapping${index}Source`] = mapping.sourceField;
      values[`mapping${index}Destination`] = mapping.destinationColumn.trim();
    });
    setError('');
    onSubmit(values);
  }

  return (
    <form className="catalog-form" noValidate onSubmit={handleSubmit}>
      <div className="form-section">
        <div className="form-section-heading">
          <span className="section-index">01</span>
          <div>
            <h3>Map issue fields to columns</h3>
            <p>Review the suggested columns, then customize the structure for your sheet.</p>
          </div>
        </div>
        <div className="mapping-suggestion-note">
          <strong>Suggested mapping generated</strong>
          <span>
            {repository} → {spreadsheetLabel} / {worksheet}
          </span>
          <span>Changing to a source already in use swaps the two source fields.</span>
        </div>
        <div className="field-mapping-list">
          {mappings.map((mapping, index) => {
            const isSuggested = suggestedMappings.some((suggestion) => (
              suggestion.sourceField === mapping.sourceField
              && suggestion.destinationColumn === mapping.destinationColumn
            ));

            return (
              <div
                className={`field-mapping-row${highlightedFields.includes(`mapping:${mapping.sourceField}:destinationColumn`) ? ' field-highlighted' : ''}`}
                key={`${mapping.sourceField}-${index}`}
              >
                <div className="mapping-row-heading">
                  <span>Mapping {String(index + 1).padStart(2, '0')}</span>
                  <span className={`mapping-origin ${isSuggested ? 'suggested' : 'edited'}`}>
                    {isSuggested ? 'Suggested' : 'Edited'}
                  </span>
                </div>
                <SelectField
                  label="GitHub source field"
                  name={`mapping-${index}-source`}
                  highlighted={highlightedFields.includes(`mapping:${mapping.sourceField}:sourceField`)}
                  options={githubIssueSourceFields.map(({ value, label }) => ({ value, label }))}
                  value={mapping.sourceField}
                  onChange={(event) => {
                    const selectedField = githubIssueSourceFields.find(
                      (field) => field.value === event.target.value,
                    );
                    if (selectedField) updateMapping(index, { sourceField: selectedField.value });
                  }}
                  error={mappingErrors[index]?.sourceField}
                  required
                />
                <FormField
                  label="Google Sheets column"
                  name={`mapping-${index}-destination`}
                  highlighted={highlightedFields.includes(`mapping:${mapping.sourceField}:destinationColumn`)}
                  value={mapping.destinationColumn}
                  onChange={(event) => updateMapping(index, { destinationColumn: event.target.value })}
                  placeholder="e.g. Issue Title"
                  error={mappingErrors[index]?.destinationColumn}
                  required
                />
                <button
                  className="field-mapping-remove"
                  type="button"
                  aria-label={`Remove mapping ${index + 1}`}
                  onClick={() => {
                    const nextMappings = mappings.filter((_, currentIndex) => currentIndex !== index);
                    setMappings(nextMappings);
                    const nextErrors = getMappingFieldErrors(nextMappings);
                    setMappingErrors(nextErrors);
                    setError(Object.keys(nextErrors).length > 0 ? 'Fix the highlighted mapping fields before submitting.' : '');
                  }}
                >
                  Remove
                </button>
              </div>
            );
          })}
        </div>
        <button
          className="field-mapping-add"
          type="button"
          aria-expanded={isSourcePickerOpen}
          aria-controls="field-mapping-source-picker"
          onClick={() => {
            setIsSourcePickerOpen((isOpen) => !isOpen);
            setSourceFieldToAdd('');
          }}
          disabled={availableSourceFields.length === 0}
        >
          + Add source field
        </button>
        {isSourcePickerOpen && (
          <div className="field-mapping-picker" id="field-mapping-source-picker">
            <SelectField
              label="Available GitHub source fields"
              name="sourceFieldToAdd"
              options={[
                { value: '', label: 'Choose a source field' },
                ...availableSourceFields.map(({ value, label }) => ({ value, label })),
              ]}
              value={sourceFieldToAdd}
              onChange={(event) => {
                const sourceField = event.target.value;
                if (!sourceField) return;
                addMapping(sourceField);
              }}
            />
            <p>Fields already used in a mapping are not shown.</p>
          </div>
        )}
      </div>

      <div className="form-section mapping-preview-section">
        <div className="form-section-heading">
          <span className="section-index">02</span>
          <div>
            <h3>Spreadsheet preview</h3>
            <p>Example rows update as you edit the source fields or column names.</p>
          </div>
        </div>
        <div className="mapping-preview-meta">
          <strong>{spreadsheetLabel}</strong>
          <span>{worksheet} · Mock GitHub issue examples</span>
        </div>
        {mappings.length > 0 ? (
          <div className="mapping-preview-table-wrap">
            <table className="mapping-preview-table" aria-label="Live Google Sheets mapping preview">
              <thead>
                <tr>
                  {mappings.map((mapping) => (
                    <th key={`${mapping.sourceField}-${mapping.destinationColumn}`}>
                      <span>{mapping.destinationColumn || 'Untitled column'}</span>
                      <small>{githubIssueSourceFields.find((field) => field.value === mapping.sourceField)?.value}</small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {previewIssues.map((issue) => (
                  <tr key={issue.number}>
                    {mappings.map((mapping) => (
                      <td key={`${issue.number}-${mapping.sourceField}`}>
                        {getPreviewCell(issue, mapping.sourceField)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mapping-preview-empty">Add a source field to preview the spreadsheet structure.</p>
        )}
      </div>

      {error && <FormFeedback message={error} tone="error" />}
      <FormActions note="Review the preview; mappings are saved in this local preview">Confirm field mappings</FormActions>
    </form>
  );
}
