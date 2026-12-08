import { getComponentMetadataById } from '../registry/componentMetadata.ts';
import type {
  IntegrationContext,
  IntegrationConfigurationState,
} from '../types/AgentTypes.ts';
import type { ComponentId } from '../types/ComponentTypes.ts';

function getConfiguration(
  configurations: IntegrationConfigurationState,
  componentId: ComponentId,
) {
  switch (componentId) {
    case 'github-connection': return configurations.github.connection;
    case 'github-issues': return configurations.github.issues;
    case 'google-sheets-connection': return configurations.googleSheets.connection;
    case 'sheets-destination': return configurations.googleSheets.destination;
    case 'sheets-field-mapping': return configurations.googleSheets.fieldMapping;
    case 'workflow-review': return configurations.workflowReview;
    case 'workflow-execution': return configurations.workflowExecution;
  }
}

export function getConfigurationsFromIntegrationContext(
  context: IntegrationContext,
): IntegrationConfigurationState {
  const { repository, issueState, labels, assignee, limit } = context.github;
  const destination = context.googleSheets;
  const issues = repository !== undefined && issueState !== undefined && limit !== undefined
    ? {
      repository,
      state: issueState,
      labels: labels ?? '',
      assignee: assignee ?? '',
      limit,
    }
    : undefined;
  const sheetsDestination = destination.spreadsheet !== undefined
    && destination.worksheet !== undefined
    && destination.writeMode !== undefined
    ? {
      spreadsheet: destination.spreadsheet,
      worksheet: destination.worksheet,
      range: destination.range ?? '',
      writeMode: destination.writeMode,
    }
    : undefined;
  const fieldMapping = destination.fieldMappings !== undefined
    ? {
      mappings: destination.fieldMappings,
      suggestedMappings: destination.suggestedFieldMappings ?? [],
      confirmed: destination.fieldMappingsConfirmed ?? true,
    }
    : undefined;

  return {
    github: {
      ...(context.github.connection ? { connection: context.github.connection } : {}),
      ...(issues ? { issues } : {}),
    },
    googleSheets: {
      ...(context.googleSheets.connection ? { connection: context.googleSheets.connection } : {}),
      ...(sheetsDestination ? { destination: sheetsDestination } : {}),
      ...(fieldMapping ? { fieldMapping } : {}),
    },
    workflowReview: { ready: context.workflowReady ?? false },
    ...(context.workflowExecution
      ? { workflowExecution: { result: context.workflowExecution } }
      : {}),
  };
}

export function mergeConfigurationsIntoIntegrationContext(
  current: IntegrationContext,
  configurations: IntegrationConfigurationState,
  updatedComponentId?: ComponentId,
): IntegrationContext {
  const issues = configurations.github.issues;
  const destination = configurations.googleSheets.destination;
  const changedPrerequisites: ComponentId[] = [];
  const githubConnectionChanged = Boolean(
    current.github.connection
    && configurations.github.connection
    && (
      current.github.connection.connectionName !== configurations.github.connection.connectionName
      || current.github.connection.account !== configurations.github.connection.account
      || current.github.connection.authMethod !== configurations.github.connection.authMethod
      || current.github.connection.token !== configurations.github.connection.token
    ),
  );
  if (githubConnectionChanged) changedPrerequisites.push('github-connection');
  const previousConfigurations = getConfigurationsFromIntegrationContext(current);
  const previousIssues = previousConfigurations.github.issues;
  if (previousIssues && issues && (
    previousIssues.repository !== issues.repository
    || previousIssues.state !== issues.state
    || previousIssues.labels !== issues.labels
    || previousIssues.assignee !== issues.assignee
    || previousIssues.limit !== issues.limit
  )) {
    changedPrerequisites.push('github-issues');
  }
  const sheetsConnectionChanged = Boolean(
    current.googleSheets.connection
    && configurations.googleSheets.connection
    && (
      current.googleSheets.connection.connectionName !== configurations.googleSheets.connection.connectionName
      || current.googleSheets.connection.email !== configurations.googleSheets.connection.email
      || current.googleSheets.connection.authMethod !== configurations.googleSheets.connection.authMethod
      || current.googleSheets.connection.spreadsheet !== configurations.googleSheets.connection.spreadsheet
      || current.googleSheets.connection.worksheet !== configurations.googleSheets.connection.worksheet
      || current.googleSheets.connection.status !== configurations.googleSheets.connection.status
    ),
  );
  if (sheetsConnectionChanged) changedPrerequisites.push('google-sheets-connection');
  const previousDestination = previousConfigurations.googleSheets.destination;
  if (previousDestination && destination && (
    previousDestination.spreadsheet !== destination.spreadsheet
    || previousDestination.worksheet !== destination.worksheet
  )) {
    changedPrerequisites.push('sheets-destination');
  }
  const needsRevalidation = new Set(current.needsRevalidation ?? []);
  const invalidatedDependencies = new Set(changedPrerequisites);
  for (const componentId of [
    'github-connection',
    'github-issues',
    'google-sheets-connection',
    'sheets-destination',
    'sheets-field-mapping',
    'workflow-review',
  ] satisfies ComponentId[]) {
    const definition = getComponentMetadataById(componentId);
    const dependencyChanged = definition?.dependsOn.some((dependency) => invalidatedDependencies.has(dependency));
    if (dependencyChanged && getConfiguration(previousConfigurations, componentId)) {
      needsRevalidation.add(componentId);
      invalidatedDependencies.add(componentId);
    }
  }
  if (updatedComponentId) needsRevalidation.delete(updatedComponentId);

  return {
    ...current,
    workflowReady: updatedComponentId === 'workflow-review'
      ? configurations.workflowReview?.ready ?? false
      : updatedComponentId
        ? false
        : current.workflowReady,
    workflowExecution: updatedComponentId
      && updatedComponentId !== 'workflow-review'
      && updatedComponentId !== 'workflow-execution'
      ? undefined
      : current.workflowExecution,
    needsRevalidation: [...needsRevalidation],
    github: {
      ...current.github,
      ...(configurations.github.connection ? { connection: configurations.github.connection } : {}),
      ...(issues ? {
        repository: issues.repository,
        issueState: issues.state,
        labels: issues.labels,
        assignee: issues.assignee,
        limit: issues.limit,
      } : {}),
    },
    googleSheets: {
      ...current.googleSheets,
      ...(configurations.googleSheets.connection ? {
        connection: configurations.googleSheets.connection,
        spreadsheet: configurations.googleSheets.connection.spreadsheet,
        worksheet: configurations.googleSheets.connection.worksheet,
      } : {}),
      ...(destination ? {
        ...(updatedComponentId !== 'google-sheets-connection' ? {
          spreadsheet: destination.spreadsheet,
          worksheet: destination.worksheet,
        } : {}),
        range: destination.range,
        writeMode: destination.writeMode,
      } : {}),
      ...(configurations.googleSheets.fieldMapping ? {
        fieldMappings: configurations.googleSheets.fieldMapping.mappings,
        suggestedFieldMappings: configurations.googleSheets.fieldMapping.suggestedMappings,
        fieldMappingsConfirmed: configurations.googleSheets.fieldMapping.confirmed,
      } : {}),
    },
  };
}
