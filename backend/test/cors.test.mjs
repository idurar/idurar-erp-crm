import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import { backendDir, require } from './load-source.mjs';

const { createCorsOptions, parseAllowedOrigins } = require(resolve(backendDir, 'src/config/cors.ts'));

const checkOrigin = (options, origin) => {
  let result;
  options.origin(origin, (error, allow) => {
    assert.equal(error, null);
    result = allow;
  });
  return result;
};

test('CORS origins default to the local frontend', () => {
  assert.deepEqual(parseAllowedOrigins(undefined), [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]);

  const options = createCorsOptions({});
  assert.equal(options.credentials, true);
  assert.equal(checkOrigin(options, 'http://localhost:3000'), true);
  assert.equal(checkOrigin(options, 'http://127.0.0.1:3000'), true);
  assert.equal(checkOrigin(options, undefined), true);
});

test('CORS_ORIGINS accepts a comma-separated exact-origin allowlist', () => {
  const options = createCorsOptions({
    CORS_ORIGINS: 'https://erp.example, https://admin.example/',
  });

  assert.equal(checkOrigin(options, 'https://erp.example'), true);
  assert.equal(checkOrigin(options, 'https://admin.example'), true);
  assert.equal(checkOrigin(options, 'https://evil.example'), false);
});
