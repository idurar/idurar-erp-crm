import type { CorsOptions } from 'cors';

/**
 * Parse the comma-separated CORS allowlist from an env-like object.
 * Defaults to the local frontend SPA when no allowlist is configured.
 */
export const parseAllowedOrigins = (env: Record<string, string | undefined> = process.env): string[] => {
  const raw =
    env.CORS_ORIGINS ||
    env.CORS_ORIGIN ||
    'http://localhost:3000,http://127.0.0.1:3000';
  return raw
    .split(',')
    .map((o) => String(o).trim().replace(/\/$/, ''))
    .filter(Boolean);
};

const createCorsOptions = (env: Record<string, string | undefined> = process.env): CorsOptions => {
  const allowedOrigins = parseAllowedOrigins(env);
  return {
    credentials: true,
    // When `credentials: true` the CORS spec forbids a wildcard (*). We expose
    // `origin` as a function so it can be invoked directly (and so the cors
    // middleware echoes a matching origin back to the browser).
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      // Non-browser requests (curl, Postman, server-to-server) have no origin.
      if (!origin) {
        return callback(null, true);
      }
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
  };
};

export { createCorsOptions };
