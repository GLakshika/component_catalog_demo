import { useState, type FormEvent } from 'react';
import type { CatalogFormProps } from '../../types/ComponentTypes';
import { issueLabels, repositories } from '../../data/mockData';
import { FormActions } from '../common/FormActions';
import { FormFeedback } from '../common/FormFeedback';
import { FormField } from '../common/FormField';
import { SelectField } from '../common/SelectField';
import { getGitHubIssuesFormDefaults } from './githubIssuesFormDefaults';

const stateOptions = [
  { value: 'open', label: 'Open' },
  { value: 'closed', label: 'Closed' },
  { value: 'all', label: 'All issues' },
];

export function GitHubIssues({ initialValues, highlightedFields = [], onSubmit }: CatalogFormProps) {
  const defaults = getGitHubIssuesFormDefaults(initialValues);
  const [repository, setRepository] = useState(defaults.repository);
  const [state, setState] = useState(defaults.state);
  const [labels, setLabels] = useState(defaults.labels);
  const [assignee, setAssignee] = useState(defaults.assignee);
  const [limit, setLimit] = useState(defaults.limit);
  const [error, setError] = useState('');
  const repositoryOptions = initialValues?.repository
    && !repositories.some((item) => item.value === initialValues.repository)
    ? [{ value: initialValues.repository, label: `${initialValues.repository} (from conversation)` }, ...repositories]
    : repositories;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const issueLimit = Number(limit);
    if (!Number.isInteger(issueLimit) || issueLimit < 1 || issueLimit > 1000) {
      setError('Enter a whole number from 1 to 1,000.');
      return;
    }

    setError('');
    onSubmit({ repository, state, labels, assignee, limit: String(issueLimit) });
  }

  return (
    <form className="catalog-form" onSubmit={handleSubmit}>
      <div className="form-section">
        <div className="form-section-heading">
          <span className="section-index">01</span>
          <div>
            <h3>Choose issues</h3>
            <p>Set the repository and issue state to include.</p>
          </div>
        </div>
        <SelectField
          label="GitHub repository"
          name="repository"
          highlighted={highlightedFields.includes('repository')}
          options={repositoryOptions}
          value={repository}
          onChange={(event) => setRepository(event.target.value)}
          required
        />
        <SelectField
          label="Issue state"
          name="state"
          highlighted={highlightedFields.includes('state')}
          description="Choose which issue status to include in the selection."
          options={stateOptions}
          value={state}
          onChange={(event) => setState(event.target.value)}
          required
        />
      </div>

      <div className="form-section">
        <div className="form-section-heading">
          <span className="section-index">02</span>
          <div>
            <h3>Refine selection</h3>
            <p>Optionally narrow results before setting a safe limit.</p>
          </div>
        </div>
        <FormField
          label="Labels"
          name="labels"
          highlighted={highlightedFields.includes('labels')}
          placeholder="bug, documentation"
          description={`Separate labels with commas. Examples: ${issueLabels.join(', ')}.`}
          value={labels}
          onChange={(event) => setLabels(event.target.value)}
        />
        <FormField
          label="Assignee"
          name="assignee"
          highlighted={highlightedFields.includes('assignee')}
          placeholder="GitHub username"
          description="Leave blank to include issues assigned to anyone."
          value={assignee}
          onChange={(event) => setAssignee(event.target.value)}
        />
        <FormField
          label="Maximum issues"
          name="limit"
          highlighted={highlightedFields.includes('limit')}
          type="number"
          min={1}
          max={1000}
          description="Choose a limit between 1 and 1,000 issues."
          value={limit}
          onChange={(event) => setLimit(event.target.value)}
          required
        />
      </div>

      {error && <FormFeedback message={error} tone="error" />}
      <FormActions note="Sample repositories">Confirm issue selection</FormActions>
    </form>
  );
}
