import { githubIssueSourceFields, suggestedGithubIssueMappings } from '../data/mockData.ts';
import type {
  ComponentFormValues,
  ComponentId,
  GoogleSheetsFieldMapping,
} from '../types/ComponentTypes.ts';
import type {
  IntegrationConfigurationState,
  SheetsFieldMappingConfiguration,
} from '../types/AgentTypes.ts';

function requiredValue(values: ComponentFormValues, field: string) {
  const value = values[field]?.trim();
  if (!value) throw new Error(`The submitted form is missing ${field}.`);
  return value;
}

function isIssueState(value: string): value is 'open' | 'closed' | 'all' {
  return value === 'open' || value === 'closed' || value === 'all';
}

export function saveComponentConfiguration(
  current: IntegrationConfigurationState,
  componentId: ComponentId,
  values: ComponentFormValues,
): IntegrationConfigurationState {
  switch (componentId) {
    case 'github-connection':
      if (values.authMethod !== 'personal-access-token') {
        throw new Error('Choose the supported GitHub personal access token method.');
      }
      return {
        ...current,
        github: {
          ...current.github,
          connection: {
            connectionName: requiredValue(values, 'connectionName'),
            account: requiredValue(values, 'account'),
            authMethod: requiredValue(values, 'authMethod'),
            token: requiredValue(values, 'token'),
          },
        },
      };
    case 'github-issues': {
      const state = requiredValue(values, 'state');
      const limit = Number(requiredValue(values, 'limit'));
      if (!isIssueState(state)) {
        throw new Error('Choose a valid GitHub issue state.');
      }
      if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
        throw new Error('The issue limit must be a whole number from 1 to 1,000.');
      }
      return {
        ...current,
        github: {
          ...current.github,
          issues: {
            repository: requiredValue(values, 'repository'),
            state,
            labels: values.labels?.trim() ?? '',
            assignee: values.assignee?.trim() ?? '',
            limit,
          },
        },
      };
    }
    case 'google-sheets-connection': {
      const email = requiredValue(values, 'email');
      const spreadsheet = requiredValue(values, 'spreadsheet');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error('Enter a valid Google account email address.');
      }
      if (!['oauth', 'service-account'].includes(values.authMethod)) {
        throw new Error('Choose a supported Google authentication method.');
      }
      if (values.status !== 'connected') {
        throw new Error('Submit the mock Google connection form before continuing.');
      }
      return {
        ...current,
        googleSheets: {
          ...current.googleSheets,
          connection: {
            connectionName: requiredValue(values, 'connectionName'),
            email,
            authMethod: requiredValue(values, 'authMethod'),
            spreadsheet,
            worksheet: requiredValue(values, 'worksheet'),
            status: 'mock-connected',
          },
        },
      };
    }
    case 'sheets-destination': {
      const range = values.range?.trim() ?? '';
      if (range && !/^[A-Za-z]{1,3}\d+(?::[A-Za-z]{1,3}\d+)?$/.test(range)) {
        throw new Error('Use a valid destination range, such as A1 or A1:D100.');
      }
      const writeMode = requiredValue(values, 'writeMode');
      if (writeMode !== 'append' && writeMode !== 'update') {
        throw new Error('Choose whether to append or update rows.');
      }
      return {
        ...current,
        googleSheets: {
          ...current.googleSheets,
          fieldMapping: current.googleSheets.fieldMapping ?? {
            mappings: suggestedGithubIssueMappings.map((mapping) => ({ ...mapping })),
            suggestedMappings: suggestedGithubIssueMappings.map((mapping) => ({ ...mapping })),
            confirmed: false,
          },
          destination: {
            spreadsheet: requiredValue(values, 'spreadsheet'),
            worksheet: requiredValue(values, 'worksheet'),
            range,
            writeMode,
          },
        },
      };
    }
    case 'sheets-field-mapping': {
      const mappingCount = Number(requiredValue(values, 'mappingCount'));
      if (!Number.isInteger(mappingCount) || mappingCount < 1 || mappingCount > githubIssueSourceFields.length) {
        throw new Error(`Map between 1 and ${githubIssueSourceFields.length} GitHub issue fields.`);
      }

      const mappings: GoogleSheetsFieldMapping[] = [];
      for (let index = 0; index < mappingCount; index += 1) {
        const sourceValue = requiredValue(values, `mapping${index}Source`);
        const sourceField = githubIssueSourceFields.find((field) => field.value === sourceValue)?.value;
        if (!sourceField) throw new Error('Choose a valid GitHub issue source field.');
        mappings.push({
          sourceField,
          destinationColumn: requiredValue(values, `mapping${index}Destination`),
        });
      }

      const normalizedColumns = mappings.map((mapping) => mapping.destinationColumn.toLowerCase());
      if (new Set(normalizedColumns).size !== normalizedColumns.length) {
        throw new Error('Destination column names must be unique.');
      }
      const sourceFields = mappings.map((mapping) => mapping.sourceField);
      if (new Set(sourceFields).size !== sourceFields.length) {
        throw new Error('Each GitHub source field can only be mapped once.');
      }

      const fieldMapping: SheetsFieldMappingConfiguration = {
        mappings,
        suggestedMappings: current.googleSheets.fieldMapping?.suggestedMappings ?? [],
        confirmed: true,
      };
      return {
        ...current,
        googleSheets: {
          ...current.googleSheets,
          fieldMapping,
        },
      };
    }
    case 'workflow-review':
      if (values.confirmed !== 'true') {
        throw new Error('Confirm the workflow configuration before continuing.');
      }
      return {
        ...current,
        workflowReview: { ready: true },
      };
    case 'workflow-execution':
      throw new Error('Run the simulation using the workflow execution component.');
  }
}
