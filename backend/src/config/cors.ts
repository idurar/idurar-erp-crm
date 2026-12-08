import type { CorsOptions } from 'cors';

const createCorsOptions = (): CorsOptions => {
  return {
    credentials: true,
    // Accept all origins. With credentials: true the CORS spec forbids a
    // wildcard (*) origin, so we reflect the request origin instead. This
    // echoes back whatever Origin the browser sends, effectively allowing
    // every frontend domain while still permitting cookies/Authorization.
    origin: true,
  };
};

export { createCorsOptions };
