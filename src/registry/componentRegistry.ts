import { GitHubConnection } from '../components/github/GitHubConnection';
import { GitHubIssues } from '../components/github/GitHubIssues';
import { GoogleConnection } from '../components/google-sheets/GoogleConnection';
import { SheetsDestination } from '../components/google-sheets/SheetsDestination';
import { SheetsFieldMapping } from '../components/google-sheets/SheetsFieldMapping';
import { WorkflowReview } from '../components/workflow/WorkflowReview';
import { WorkflowExecution } from '../components/workflow/WorkflowExecution';
import { componentMetadata } from './componentMetadata';
import type { ComponentId, ComponentMetadata } from '../types/ComponentTypes';

const componentReferences = {
  'github-connection': GitHubConnection,
  'github-issues': GitHubIssues,
  'google-sheets-connection': GoogleConnection,
  'sheets-destination': SheetsDestination,
  'sheets-field-mapping': SheetsFieldMapping,
  'workflow-review': WorkflowReview,
  'workflow-execution': WorkflowExecution,
} satisfies Record<ComponentId, ComponentMetadata['component']>;

export const componentRegistry = componentMetadata.map((definition) => ({
  ...definition,
  component: componentReferences[definition.componentId],
})) satisfies ComponentMetadata[];

export function getComponentById(componentId: string) {
  return componentRegistry.find((item) => item.componentId === componentId);
}
