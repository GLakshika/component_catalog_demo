import { repositories } from '../../data/mockData.ts';
import type { CatalogFormInitialValues } from '../../types/ComponentTypes.ts';

export function getGitHubIssuesFormDefaults(initialValues?: CatalogFormInitialValues) {
  return {
    repository: initialValues?.repository ?? repositories[0].value,
    state: initialValues?.state ?? 'open',
    labels: initialValues?.labels ?? '',
    assignee: initialValues?.assignee ?? '',
    limit: initialValues?.limit ?? '100',
  };
}
