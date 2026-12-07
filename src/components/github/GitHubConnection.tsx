import { useState, type FormEvent } from 'react';
import type { CatalogFormProps } from '../../types/ComponentTypes';
import { FormActions } from '../common/FormActions';
import { FormFeedback } from '../common/FormFeedback';
import { FormField } from '../common/FormField';
import { SelectField } from '../common/SelectField';

const authOptions = [{ value: 'personal-access-token', label: 'Personal access token' }];

export function GitHubConnection({ initialValues, onSubmit }: CatalogFormProps) {
  const [connectionName, setConnectionName] = useState(initialValues?.connectionName ?? '');
  const [account, setAccount] = useState(initialValues?.account ?? '');
  const [authMethod, setAuthMethod] = useState(initialValues?.authMethod ?? authOptions[0].value);
  const [token, setToken] = useState(initialValues?.token ?? '');
  const [error, setError] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');

    if (!connectionName.trim() || !account.trim() || !token.trim()) {
      setError('Complete all required fields to continue.');
      return;
    }

    onSubmit({
      connectionName: connectionName.trim(),
      account: account.trim(),
      authMethod,
      token,
    });
  }

  return (
    <form className="catalog-form" onSubmit={handleSubmit}>
      <div className="form-section">
        <div className="form-section-heading">
          <span className="section-index">01</span>
          <div>
            <h3>Connection details</h3>
            <p>Give this connection a name you will recognize.</p>
          </div>
        </div>
        <FormField
          label="Connection name"
          name="connectionName"
          placeholder="e.g. Product team GitHub"
          value={connectionName}
          onChange={(event) => setConnectionName(event.target.value)}
          required
        />
        <FormField
          label="GitHub account"
          name="account"
          placeholder="username or organization"
          description="Use the account that owns the repositories you want to access."
          value={account}
          onChange={(event) => setAccount(event.target.value)}
          autoComplete="username"
          required
        />
      </div>

      <div className="form-section">
        <div className="form-section-heading">
          <span className="section-index">02</span>
          <div>
            <h3>Authentication</h3>
            <p>Credentials stay in this local demo and are never sent anywhere.</p>
          </div>
        </div>
        <SelectField
          label="Authentication method"
          name="authMethod"
          options={authOptions}
          value={authMethod}
          onChange={(event) => setAuthMethod(event.target.value)}
          required
        />
        <FormField
          label="Personal access token"
          name="token"
          type="password"
          placeholder="Paste a demo token"
          description="Enter any sample value to try the form. It is not stored or transmitted."
          value={token}
          onChange={(event) => setToken(event.target.value)}
          autoComplete="new-password"
          required
        />
      </div>

      {error && <FormFeedback message={error} tone="error" />}
      <FormActions note="Mock connection only">Connect GitHub</FormActions>
    </form>
  );
}
