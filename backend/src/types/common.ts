import type { PaginationMeta } from '@shared/api';

export type Handler = (req: any, res: any) => any;

export interface ControllerMethods {
  create: Handler;
  read: Handler;
  update: Handler;
  delete: Handler;
  search: Handler;
  list: Handler;
  listAll: Handler;
  filter: Handler;
  summary: Handler;
  mail?: Handler;
  convert?: Handler;
}

export interface ApiEnvelope<T> {
  success: boolean;
  result: T;
  message: string;
  pagination?: PaginationMeta;
  jwtExpired?: boolean;
}

export interface EntityDescriptor {
  entity: string;
  modelName: string;
  controllerName: string;
}

export type SettingValue = any;
