/** Values are copied from page configs and DynamicForm in this snapshot. */
export type FieldType =
  | 'string'
  | 'url'
  | 'website'
  | 'textarea'
  | 'email'
  | 'number'
  | 'phone'
  | 'boolean'
  | 'date'
  | 'async'
  | 'currency'
  | 'select'
  | 'selectWithTranslation'
  | 'selectWithFeedback'
  | 'color'
  | 'tag'
  | 'array'
  | 'country'
  | 'search'
  | 'divider'
  | 'object';

export interface FieldOption {
  value: string | number;
  label: string;
  color?: string;
  [key: string]: any;
}

/** Mutable: DynamicForm assigns `name` and `label` in place. */
export interface FieldConfig {
  name?: string;
  label?: string;
  type?: FieldType | string;
  required?: boolean;
  options?: FieldOption[];
  renderAsTag?: boolean;
  disableForForm?: boolean;
  disableForUpdate?: boolean;
  hasFeedback?: boolean;
  feedback?: string;
  showSearch?: boolean;
  defaultValue?: any;
  color?: string;
  icon?: string;
  [key: string]: any;
}

export type FieldsConfig = Record<string, FieldConfig>;
