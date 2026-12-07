import { useState, type FormEvent } from 'react';
import type { CatalogFormProps } from '../../types/ComponentTypes';
import { FormActions } from '../common/FormActions';
import { FormFeedback } from '../common/FormFeedback';
import { FormField } from '../common/FormField';
import { SelectField } from '../common/SelectField';

const authOptions = [
  { value: 'oauth', label: 'Google OAuth (mock)' },
  { value: 'service-account', label: 'Service account (mock)' },
];

export function GoogleConnection({ initialValues, onSubmit }: CatalogFormProps) {
  const [connectionName, setConnectionName] = useState(initialValues?.connectionName ?? '');
  const [email, setEmail] = useState(initialValues?.email ?? '');
  const [authMethod, setAuthMethod] = useState(initialValues?.authMethod ?? authOptions[0].value);
  const [status, setStatus] = useState<'not-connected' | 'connected'>('not-connected');
  const [error, setError] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!connectionName.trim() || !email.trim()) {
      setError('Complete the connection name and Google account email.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }

    setError('');
    setStatus('connected');
    onSubmit({
      connectionName: connectionName.trim(),
      email: email.trim(),
      authMethod,
      status: 'connected',
    });
  }

  return (
    <form className="catalog-form" onSubmit={handleSubmit}>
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
            <p>Connect an account to use your sample spreadsheet list.</p>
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
          label="Google account email"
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
      {error && <FormFeedback message={error} tone="error" />}
      <FormActions note="No OAuth or API calls">Connect Google Sheets</FormActions>
    </form>
  );
}
