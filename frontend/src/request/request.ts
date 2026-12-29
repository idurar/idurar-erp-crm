import axios from 'axios';
import { API_BASE_URL } from '@/config/serverApiConfig';

import errorHandler from './errorHandler';
import successHandler from './successHandler';
import storePersist from '@/redux/storePersist';

export type ApiResponse<T = unknown> = {
  success?: boolean;
  result?: T;
  message?: string;
  pagination?: unknown;
  [key: string]: unknown;
};

export type ListResponse = ApiResponse & {
  result?: unknown;
  pagination?: { page?: string | number; count?: string | number };
};

function findKeyByPrefix(object: Record<string, unknown>, prefix: string) {
  for (var property in object) {
    if (Object.prototype.hasOwnProperty.call(object, property) && property.toString().startsWith(prefix)) {
      return property;
    }
  }
}

function includeToken() {
  axios.defaults.baseURL = API_BASE_URL;

  axios.defaults.withCredentials = true;
  const auth = storePersist.get('auth') as { current?: { token?: string } } | undefined;

  if (auth?.current?.token) {
    axios.defaults.headers.common['Authorization'] = `Bearer ${auth.current.token}`;
  }
}

const request = {
  create: async ({
    entity,
    jsonData,
  }: {
    entity: string;
    jsonData: Record<string, unknown>;
  }): Promise<ApiResponse> => {
    try {
      includeToken();
      const response = await axios.post(entity + '/create', jsonData);
      successHandler(response, {
        notifyOnSuccess: true,
        notifyOnFailed: true,
      });
      return response.data;
    } catch (error) {
      return errorHandler(error) as ApiResponse;
    }
  },
  createAndUpload: async ({
    entity,
    jsonData,
  }: {
    entity: string;
    jsonData: Record<string, unknown>;
  }): Promise<ApiResponse> => {
    try {
      includeToken();
      const response = await axios.post(entity + '/create', jsonData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      successHandler(response, {
        notifyOnSuccess: true,
        notifyOnFailed: true,
      });
      return response.data;
    } catch (error) {
      return errorHandler(error) as ApiResponse;
    }
  },
  read: async ({ entity, id }: { entity: string; id: string }): Promise<ApiResponse> => {
    try {
      includeToken();
      const response = await axios.get(entity + '/read/' + id);
      successHandler(response, {
        notifyOnSuccess: false,
        notifyOnFailed: true,
      });
      return response.data;
    } catch (error) {
      return errorHandler(error) as ApiResponse;
    }
  },
  update: async ({
    entity,
    id,
    jsonData,
  }: {
    entity: string;
    id: string;
    jsonData: Record<string, unknown>;
  }): Promise<ApiResponse> => {
    try {
      includeToken();
      const response = await axios.patch(entity + '/update/' + id, jsonData);
      successHandler(response, {
        notifyOnSuccess: true,
        notifyOnFailed: true,
      });
      return response.data;
    } catch (error) {
      return errorHandler(error) as ApiResponse;
    }
  },
  updateAndUpload: async ({
    entity,
    id,
    jsonData,
  }: {
    entity: string;
    id: string;
    jsonData: Record<string, unknown>;
  }): Promise<ApiResponse> => {
    try {
      includeToken();
      const response = await axios.patch(entity + '/update/' + id, jsonData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      successHandler(response, {
        notifyOnSuccess: true,
        notifyOnFailed: true,
      });
      return response.data;
    } catch (error) {
      return errorHandler(error) as ApiResponse;
    }
  },

  delete: async ({ entity, id }: { entity: string; id: string }): Promise<ApiResponse> => {
    try {
      includeToken();
      const response = await axios.delete(entity + '/delete/' + id);
      successHandler(response, {
        notifyOnSuccess: true,
        notifyOnFailed: true,
      });
      return response.data;
    } catch (error) {
      return errorHandler(error) as ApiResponse;
    }
  },

  // Generic DELETE against a full endpoint path (for custom, non-CRUD routes).
  del: async ({ entity }: { entity: string }): Promise<ApiResponse> => {
    try {
      includeToken();
      const response = await axios.delete(entity);
      successHandler(response, {
        notifyOnSuccess: true,
        notifyOnFailed: true,
      });
      return response.data;
    } catch (error) {
      return errorHandler(error) as ApiResponse;
    }
  },

  filter: async ({
    entity,
    options = {},
  }: {
    entity: string;
    options?: Record<string, unknown>;
  }): Promise<ApiResponse> => {
    try {
      includeToken();
      let filter = options.filter ? 'filter=' + options.filter : '';
      let equal = options.equal ? '&equal=' + options.equal : '';
      let query = `?${filter}${equal}`;

      const response = await axios.get(entity + '/filter' + query);
      successHandler(response, {
        notifyOnSuccess: false,
        notifyOnFailed: false,
      });
      return response.data;
    } catch (error) {
      return errorHandler(error) as ApiResponse;
    }
  },

  search: async ({
    entity,
    options = {},
  }: {
    entity: string;
    options?: Record<string, unknown>;
  }): Promise<ApiResponse> => {
    try {
      includeToken();
      let query = '?';
      for (var key in options) {
        query += key + '=' + options[key] + '&';
      }
      query = query.slice(0, -1);
      const response = await axios.get(entity + '/search' + query);

      successHandler(response, {
        notifyOnSuccess: false,
        notifyOnFailed: false,
      });
      return response.data;
    } catch (error) {
      return errorHandler(error) as ApiResponse;
    }
  },

  list: async ({
    entity,
    options = {},
  }: {
    entity: string;
    options?: Record<string, unknown>;
  }): Promise<ApiResponse> => {
    try {
      includeToken();
      let query = '?';
      for (var key in options) {
        query += key + '=' + options[key] + '&';
      }
      query = query.slice(0, -1);

      const response = await axios.get(entity + '/list' + query);

      successHandler(response, {
        notifyOnSuccess: false,
        notifyOnFailed: false,
      });
      return response.data;
    } catch (error) {
      return errorHandler(error) as ApiResponse;
    }
  },
  listAll: async ({ entity, options = {} }: { entity: string; options?: Record<string, unknown> }): Promise<ApiResponse> => {
    try {
      includeToken();
      let query = '?';
      for (var key in options) {
        query += key + '=' + options[key] + '&';
      }
      query = query.slice(0, -1);

      const response = await axios.get(entity + '/listAll' + query);

      successHandler(response, {
        notifyOnSuccess: false,
        notifyOnFailed: false,
      });
      return response.data;
    } catch (error) {
      return errorHandler(error) as ApiResponse;
    }
  },

  post: async ({ entity, jsonData }: { entity: string; jsonData: Record<string, unknown> }): Promise<ApiResponse> => {
    try {
      includeToken();
      const response = await axios.post(entity, jsonData);

      return response.data;
    } catch (error) {
      return errorHandler(error) as ApiResponse;
    }
  },
  get: async ({ entity }: { entity: string }): Promise<ApiResponse> => {
    try {
      includeToken();
      const response = await axios.get(entity);
      return response.data;
    } catch (error) {
      return errorHandler(error) as ApiResponse;
    }
  },
  patch: async ({
    entity,
    jsonData,
  }: {
    entity: string;
    jsonData: Record<string, unknown>;
  }): Promise<ApiResponse> => {
    try {
      includeToken();
      const response = await axios.patch(entity, jsonData);
      successHandler(response, {
        notifyOnSuccess: true,
        notifyOnFailed: true,
      });
      return response.data;
    } catch (error) {
      return errorHandler(error) as ApiResponse;
    }
  },

  upload: async ({
    entity,
    id,
    jsonData,
  }: {
    entity: string;
    id: string;
    jsonData: Record<string, unknown>;
  }): Promise<ApiResponse> => {
    try {
      includeToken();
      const response = await axios.patch(entity + '/upload/' + id, jsonData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      successHandler(response, {
        notifyOnSuccess: true,
        notifyOnFailed: true,
      });
      return response.data;
    } catch (error) {
      return errorHandler(error) as ApiResponse;
    }
  },

  source: () => {
    const CancelToken = axios.CancelToken;
    const source = CancelToken.source();
    return source;
  },

  summary: async ({
    entity,
    options = {},
  }: {
    entity: string;
    options?: Record<string, unknown>;
  }): Promise<ApiResponse> => {
    try {
      includeToken();
      let query = '?';
      for (var key in options) {
        query += key + '=' + options[key] + '&';
      }
      query = query.slice(0, -1);
      const response = await axios.get(entity + '/summary' + query);

      successHandler(response, {
        notifyOnSuccess: false,
        notifyOnFailed: false,
      });

      return response.data;
    } catch (error) {
      return errorHandler(error) as ApiResponse;
    }
  },

  setupStatus: async (): Promise<ApiResponse> => {
    try {
      const response = await axios.get(API_BASE_URL + 'setup/status');
      return response.data;
    } catch (error) {
      // Don't show notifications for status checks
      return errorHandler(error, { notifyOnFailed: false }) as ApiResponse;
    }
  },

  setup: async ({ jsonData }: { jsonData: Record<string, unknown> }): Promise<ApiResponse> => {
    try {
      const response = await axios.post(API_BASE_URL + 'setup', jsonData);
      successHandler(response, {
        notifyOnSuccess: true,
        notifyOnFailed: true,
      });
      return response.data;
    } catch (error) {
      return errorHandler(error) as ApiResponse;
    }
  },

  mail: async ({
    entity,
    jsonData,
  }: {
    entity: string;
    jsonData: Record<string, unknown>;
  }): Promise<ApiResponse> => {
    try {
      includeToken();
      const response = await axios.post(entity + '/mail/', jsonData);
      successHandler(response, {
        notifyOnSuccess: true,
        notifyOnFailed: true,
      });
      return response.data;
    } catch (error) {
      return errorHandler(error) as ApiResponse;
    }
  },

  convert: async ({ entity, id }: { entity: string; id: string }): Promise<ApiResponse> => {
    try {
      includeToken();
      const response = await axios.get(`${entity}/convert/${id}`);
      successHandler(response, {
        notifyOnSuccess: true,
        notifyOnFailed: true,
      });
      return response.data;
    } catch (error) {
      return errorHandler(error) as ApiResponse;
    }
  },
};
export default request;
