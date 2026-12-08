import { useState, type FormEvent } from 'react';
import type { CatalogFormProps } from '../../types/ComponentTypes';
import { spreadsheets } from '../../data/mockData';
import { FormActions } from '../common/FormActions';
import { FormFeedback } from '../common/FormFeedback';
import { FormField } from '../common/FormField';
import { SelectField } from '../common/SelectField';

const authOptions = [
  { value: 'oauth', label: 'OAuth 2.0 (mock)' },
  { value: 'service-account', label: 'Service account (mock)' },
];

export function GoogleConnection({ initialValues, onSubmit }: CatalogFormProps) {
  const [connectionName, setConnectionName] = useState(initialValues?.connectionName ?? '');
  const [email, setEmail] = useState(initialValues?.email ?? '');
  const [authMethod, setAuthMethod] = useState(initialValues?.authMethod ?? authOptions[0].value);
  const [spreadsheet, setSpreadsheet] = useState(initialValues?.spreadsheet ?? '');
  const [worksheet, setWorksheet] = useState(initialValues?.worksheet ?? '');
  const [status, setStatus] = useState<'not-connected' | 'connected'>(
    initialValues?.status === 'connected' || initialValues?.status === 'mock-connected'
      ? 'connected'
      : 'not-connected',
  );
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
    if (!connectionName.trim() || !email.trim() || !spreadsheet || !worksheet.trim()) {
      setError('Complete the connection name, Google account, spreadsheet, and sheet name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid Google account email address.');
      return;
    }
    if (!authOptions.some((option) => option.value === authMethod)) {
      setError('Choose OAuth 2.0 or Service Account authentication.');
      return;
    }

    setError('');
    setStatus('connected');
    onSubmit({
      connectionName: connectionName.trim(),
      email: email.trim(),
      authMethod,
      spreadsheet,
      worksheet: worksheet.trim(),
      status: 'connected',
    });
  }

  return (
    <form className="catalog-form" noValidate onSubmit={handleSubmit}>
      <div className="connection-status">
        <span className={`status-dot ${status}`} aria-hidden="true" />
        <span>Authentication status</span>
        <strong>{status === 'connected' ? 'Mock connected' : 'Not connected'}</strong>
      </div>
      <div className="form-section">
        <div className="form-section-heading">
          <span className="section-index">01</span>
          <div>
            <h3>Connection details</h3>
            <p>Configure the account used for this mock Google Sheets connection.</p>
          </div>
        </div>
        <FormField
          label="Connection name"
          name="connectionName"
          placeholder="e.g. Team workspace"
          value={connectionName}
          onChange={(event) => setConnectionName(event.target.value)}
          required
        />
        <FormField
          label="Google account"
          name="email"
          type="email"
          placeholder="name@example.com"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
        <SelectField
          label="Authentication method"
          name="authMethod"
          options={authOptions}
          value={authMethod}
          onChange={(event) => setAuthMethod(event.target.value)}
          required
        />
      </div>
      <div className="form-section">
        <div className="form-section-heading">
          <span className="section-index">02</span>
          <div>
            <h3>Spreadsheet details</h3>
            <p>Choose a sample spreadsheet and the sheet to use in the next workflow step.</p>
          </div>
        </div>
        <SelectField
          label="Spreadsheet"
          name="spreadsheet"
          options={[{ value: '', label: 'Choose a spreadsheet' }, ...spreadsheetOptions]}
          value={spreadsheet}
          onChange={(event) => setSpreadsheet(event.target.value)}
          required
        />
        <FormField
          label="Sheet name"
          name="worksheet"
          placeholder="e.g. Open Issues"
          description="Enter the worksheet tab name in the selected spreadsheet."
          value={worksheet}
          onChange={(event) => setWorksheet(event.target.value)}
          required
        />
      </div>
      {error && <FormFeedback message={error} tone="error" />}
      <FormActions note="Mock connection only">Connect Google Sheets</FormActions>
    </form>
  );
}
