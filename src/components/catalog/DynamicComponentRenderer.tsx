import { getComponentById } from '../../registry/componentRegistry';
import type { AgentComponentRequest } from '../../types/AgentTypes';
import type { CatalogFormInitialValues, ComponentFormValues } from '../../types/ComponentTypes';

const initialValueFields: (keyof CatalogFormInitialValues)[] = [
  'connectionName',
  'account',
  'authMethod',
  'token',
  'repository',
  'state',
  'labels',
  'assignee',
  'limit',
  'email',
  'spreadsheet',
  'worksheet',
  'range',
  'writeMode',
];

function getSafeInitialValues(props?: Record<string, unknown>): CatalogFormInitialValues {
  const values: CatalogFormInitialValues = {};
  for (const [key, value] of Object.entries(props ?? {})) {
    if (initialValueFields.includes(key as keyof CatalogFormInitialValues) && typeof value === 'string') {
      values[key as keyof CatalogFormInitialValues] = value;
    }
  }
  return values;
}

interface DynamicComponentRendererProps {
  request: AgentComponentRequest;
  onSubmit: (componentId: AgentComponentRequest['componentId'], values: ComponentFormValues) => void;
}

export function DynamicComponentRenderer({ request, onSubmit }: DynamicComponentRendererProps) {
  const definition = getComponentById(request.componentId);
  if (!definition) {
    return <p className="component-render-error">This component is not available in the catalog.</p>;
  }

  const Component = definition.component;
  return (
    <div className="dynamic-component">
      <div className="dynamic-component-heading">
        <span className="dynamic-component-mark">{definition.category === 'GitHub' ? 'GH' : 'GS'}</span>
        <div>
          <strong>{definition.name}</strong>
          <span>{definition.description}</span>
        </div>
      </div>
      <Component
        initialValues={getSafeInitialValues(request.props)}
        onSubmit={(values) => onSubmit(definition.id, values)}
      />
    </div>
  );
}
