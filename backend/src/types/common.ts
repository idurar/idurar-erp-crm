import type { Request, Response } from 'express';
import type { PaginationMeta } from '@shared/api';

export type Handler = (req: Request, res: Response) => void | Promise<void>;

export interface AuthenticatedRequest extends Request {
  admin?: {
    _id: string;
    email?: string;
    name?: string;
    [key: string]: unknown;
  };
}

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

export type SettingValue = string | number | boolean | null | undefined | Record<string, unknown> | unknown[];
