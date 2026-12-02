import type { AppEntity } from './enums';
import type { FieldsConfig } from './forms';

export interface AppRoute {
  path: string;
  element: any;
  children?: AppRoute[];
  [key: string]: any;
}

export interface DataTableConfig {
  entity?: AppEntity | string;
  fields?: FieldsConfig;
  DATATABLE_TITLE?: string;
  dataTableColumns?: any[];
  searchConfig?: { fields?: string[] };
  [key: string]: any;
}

export interface RowAction {
  title?: string;
  name?: string;
  icon?: any;
  callback?: (...args: any[]) => any;
  [key: string]: any;
}
