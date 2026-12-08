import type { CorsOptions } from 'cors';

// Comma-separated list of allowed origins from env (default: local dev SPA).
// Reflecting every origin (`origin: true`) with `credentials: true` lets any
// website make authenticated cross-origin requests to this API.
const allowedOrigins = (
  process.env.CORS_ORIGINS ||
  process.env.CORS_ORIGIN ||
  'http://localhost:3000'
)
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const createCorsOptions = (): CorsOptions => {
  return {
    credentials: true,
    // When `credentials: true` the CORS spec forbids a wildcard (*). An array
    // of origins makes cors echo the matching origin back to the browser.
    origin: allowedOrigins.length ? allowedOrigins : false,
  };
};

export { createCorsOptions };
