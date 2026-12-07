import type { ComponentType } from 'react';

export type ComponentCategory = 'GitHub' | 'Google Sheets';
export type ComponentId =
  | 'github-connection'
  | 'github-issues'
  | 'google-sheets-connection'
  | 'sheets-destination';

export type ComponentLifecycleStatus = 'requested' | 'active' | 'completed' | 'needs_update';

export type ComponentFormValues = Record<string, string>;

export interface CatalogFormInitialValues extends Record<string, unknown> {
  connectionName?: string;
  account?: string;
  authMethod?: string;
  token?: string;
  repository?: string;
  issueState?: string;
  state?: string;
  labels?: string;
  assignee?: string;
  limit?: string;
  email?: string;
  spreadsheet?: string;
  worksheet?: string;
  range?: string;
  writeMode?: string;
}

export interface CatalogFormProps {
  initialValues?: CatalogFormInitialValues;
  onSubmit: (values: ComponentFormValues) => void;
}

export interface ComponentMetadata {
  componentId: ComponentId;
  name: string;
  description: string;
  category: ComponentCategory;
  requiredFields: string[];
  optionalFields: string[];
  componentType: 'form';
  component: ComponentType<CatalogFormProps>;
}
