/** Response envelope produced by the backend CRUD/controllers and consumed by request/. */
export interface ApiResponse<T = any> {
  success: boolean;
  result: T;
  message: string;
  pagination?: PaginationMeta;
}

export interface PaginationMeta {
  page: number;
  items: number;
  totalDocs: number;
  totalPages: number;
  hasNextPage?: boolean;
  hasPrevPage?: boolean;
}

export interface ListQuery {
  page?: number | string;
  items?: number | string;
  q?: string;
  fields?: string | string[];
  sort?: string;
  enabled?: boolean | string;
  [key: string]: any;
}

export interface FilterQuery {
  filter: string;
  equal?: string;
  value?: string;
}

export interface SetupStatusResponse {
  setup: boolean;
  connected?: boolean;
  configured?: boolean;
  message?: string;
}

export interface RequestError {
  success: false;
  result: null;
  message: string;
}

/** Developer-owned request surface. Framework request objects stay `any` at the boundary. */
export interface RequestApi {
  create(args: { entity: string; jsonData: any }): Promise<any>;
  createAndUpload(args: { entity: string; jsonData: any }): Promise<any>;
  read(args: { entity: string; id: string }): Promise<any>;
  update(args: { entity: string; id: string; jsonData: any }): Promise<any>;
  updateAndUpload(args: { entity: string; id: string; jsonData: any }): Promise<any>;
  delete(args: { entity: string; id: string }): Promise<any>;
  filter(args: { entity: string; options?: FilterQuery }): Promise<any>;
  search(args: { entity: string; options?: ListQuery }): Promise<any>;
  list(args: { entity: string; options?: ListQuery }): Promise<any>;
  listAll(args: { entity: string; options?: ListQuery }): Promise<any>;
  post(args: { entity: string; jsonData?: any }): Promise<any>;
  get(args: { entity: string }): Promise<any>;
  patch(args: { entity: string; jsonData: any }): Promise<any>;
  upload(args: { entity: string; id: string; jsonData: any }): Promise<any>;
  source(): any;
  summary(args: { entity: string; options?: Record<string, string> }): Promise<any>;
  setupStatus(): Promise<any>;
  setup(args: { jsonData: any }): Promise<any>;
  mail(args: { entity: string; jsonData: any }): Promise<any>;
  convert(args: { entity: string; id: string }): Promise<any>;
}
