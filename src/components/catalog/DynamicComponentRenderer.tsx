import { useEffect } from 'react';
import { getComponentById } from '../../registry/componentRegistry';
import type { ComponentLifecycleStatus, ComponentFormValues, ComponentId, CatalogFormInitialValues } from '../../types/ComponentTypes';

const initialValueFields: (keyof CatalogFormInitialValues)[] = [
  'connectionName',
  'account',
  'authMethod',
  'token',
  'repository',
  'issueState',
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

function getSafeInitialValues(configuration?: Record<string, unknown>): CatalogFormInitialValues {
  const values: CatalogFormInitialValues = {};
  for (const [key, value] of Object.entries(configuration ?? {})) {
    if (initialValueFields.includes(key as keyof CatalogFormInitialValues) && typeof value === 'string') {
      values[key as keyof CatalogFormInitialValues] = value;
    }
  }
  if (typeof values.issueState === 'string') values.state = values.issueState;
  return values;
}

interface DynamicComponentRendererProps {
  componentId: ComponentId;
  configuration?: Record<string, unknown>;
  lifecycleStatus: ComponentLifecycleStatus;
  onActivate: () => void;
  onSubmit: (componentId: ComponentId, values: ComponentFormValues) => void;
}

export function DynamicComponentRenderer({
  componentId,
  configuration,
  lifecycleStatus,
  onActivate,
  onSubmit,
}: DynamicComponentRendererProps) {
  useEffect(() => {
    if (lifecycleStatus === 'requested') onActivate();
  }, [lifecycleStatus, onActivate]);

  const definition = getComponentById(componentId);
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
          <small>
            Required: {definition.requiredFields.join(', ')}
            {definition.optionalFields.length > 0 && ` · Optional: ${definition.optionalFields.join(', ')}`}
          </small>
        </div>
      </div>
      <Component
        initialValues={getSafeInitialValues(configuration)}
        onSubmit={(values) => onSubmit(definition.componentId, values)}
      />
    </div>
  );
}
