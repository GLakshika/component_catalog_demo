import { useState, type FormEvent } from 'react';
import type { CatalogFormProps } from '../../types/ComponentTypes';
import { spreadsheets } from '../../data/mockData';
import { FormActions } from '../common/FormActions';
import { FormFeedback } from '../common/FormFeedback';
import { FormField } from '../common/FormField';
import { SelectField } from '../common/SelectField';

const writeModeOptions = [
  { value: 'append', label: 'Append new rows' },
  { value: 'update', label: 'Update existing rows' },
];

export function SheetsDestination({ initialValues, highlightedFields = [], onSubmit }: CatalogFormProps) {
  const [spreadsheet, setSpreadsheet] = useState(initialValues?.spreadsheet ?? '');
  const [worksheet, setWorksheet] = useState(initialValues?.worksheet ?? '');
  const [range, setRange] = useState(initialValues?.range ?? '');
  const [writeMode, setWriteMode] = useState(initialValues?.writeMode ?? 'append');
  const [error, setError] = useState('');
  const spreadsheetOptions = initialValues?.spreadsheet
    && !spreadsheets.some((item) => item.value === initialValues.spreadsheet)
    ? [
      { value: initialValues.spreadsheet, label: `${initialValues.spreadsheet} (from conversation)` },
      ...spreadsheets,
    ]
    : spreadsheets;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!spreadsheet || !worksheet.trim()) {
      setError('Select a spreadsheet and enter a worksheet name.');
      return;
    }
    if (range.trim() && !/^[A-Za-z]{1,3}\d+(?::[A-Za-z]{1,3}\d+)?$/.test(range.trim())) {
      setError('Use a range such as A1 or A1:D100.');
      return;
    }

    setError('');
    onSubmit({
      spreadsheet,
      worksheet: worksheet.trim(),
      range: range.trim(),
      writeMode,
    });
  }

  return (
    <form className="catalog-form" onSubmit={handleSubmit}>
      <div className="form-section">
        <div className="form-section-heading">
          <span className="section-index">01</span>
          <div>
            <h3>Choose a spreadsheet</h3>
            <p>Select a sample destination for your GitHub issue data.</p>
          </div>
        </div>
        <SelectField
          label="Google spreadsheet"
          name="spreadsheet"
          highlighted={highlightedFields.includes('spreadsheet')}
          options={[{ value: '', label: 'Choose a spreadsheet' }, ...spreadsheetOptions]}
          value={spreadsheet}
          onChange={(event) => setSpreadsheet(event.target.value)}
          required
        />
        <FormField
          label="Worksheet name"
          name="worksheet"
          highlighted={highlightedFields.includes('worksheet')}
          placeholder="e.g. Open Issues"
          description="Enter the tab name inside the selected spreadsheet."
          value={worksheet}
          onChange={(event) => setWorksheet(event.target.value)}
          required
        />
      </div>

      <div className="form-section">
        <div className="form-section-heading">
          <span className="section-index">02</span>
          <div>
            <h3>Write behavior</h3>
            <p>Choose an optional starting range and how rows should be handled.</p>
          </div>
        </div>
        <FormField
          label="Destination range"
          name="range"
          highlighted={highlightedFields.includes('range')}
          placeholder="A1:D100"
          description="Optional. Use a cell or range like A1 or A1:D100."
          value={range}
          onChange={(event) => setRange(event.target.value)}
        />
        <SelectField
          label="When rows already exist"
          name="writeMode"
          highlighted={highlightedFields.includes('writeMode')}
          options={writeModeOptions}
          value={writeMode}
          onChange={(event) => setWriteMode(event.target.value)}
          required
        />
      </div>

      {error && <FormFeedback message={error} tone="error" />}
      <FormActions note="Sample spreadsheet data">Confirm destination</FormActions>
    </form>
  );
}
