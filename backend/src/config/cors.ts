import type { CorsOptions } from 'cors';

const DEFAULT_CORS_ORIGINS = ['http://localhost:3000', 'http://127.0.0.1:3000'];

const parseAllowedOrigins = (value: string | undefined): string[] => {
  const origins = String(value || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  return origins.length > 0 ? [...new Set(origins)] : DEFAULT_CORS_ORIGINS;
};

const createCorsOptions = (env: NodeJS.ProcessEnv = process.env): CorsOptions => {
  const allowedOrigins = new Set(parseAllowedOrigins(env.CORS_ORIGINS));

  return {
    credentials: true,
    origin(origin, callback) {
      // Requests without an Origin header (for example, curl and server-to-server
      // requests) are not browser cross-origin requests and remain supported.
      if (!origin || allowedOrigins.has(origin.replace(/\/+$/, ''))) {
        return callback(null, true);
      }

      // Do not reflect arbitrary origins or turn a disallowed browser origin into
      // a server error; simply omit the permissive CORS response headers.
      return callback(null, false);
    },
  };
};

export { createCorsOptions, parseAllowedOrigins };
