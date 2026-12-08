import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import { backendDir, require } from './load-source.mjs';

const { createCorsOptions } = require(resolve(backendDir, 'src/config/cors.ts'));

const checkOrigin = (options, origin) => {
  let result;
  options.origin(origin, (error, allow) => {
    assert.equal(error, null);
    result = allow;
  });
  return result;
};

test('CORS accepts any origin and keeps credentials enabled', () => {
  const options = createCorsOptions();
  assert.equal(options.credentials, true);
  assert.equal(checkOrigin(options, 'http://localhost:3000'), true);
  assert.equal(checkOrigin(options, 'https://evil.example'), true);
  assert.equal(checkOrigin(options, undefined), true);
});
