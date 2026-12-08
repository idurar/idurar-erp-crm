import type { CorsOptions } from 'cors';

const createCorsOptions = (): CorsOptions => ({
  credentials: true,
  // Accepts every origin. With `credentials: true` the CORS spec forbids a
  // literal `*`, so the cors middleware echoes the request origin back instead.
  origin: (_origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
    return callback(null, true);
  },
});

export { createCorsOptions };
