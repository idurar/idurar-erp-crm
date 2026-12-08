import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { startApp } from './helpers/app.mjs';

let app;

before(async () => {
  process.env.DATABASE = '';
  app = await startApp();
});
after(() => app.close());

test('the setup endpoint is rate limited to 10 attempts per window', async () => {
  const statuses = [];
  for (let attempt = 0; attempt < 11; attempt += 1) {
    const { status } = await app.request('POST', '/api/setup', { body: { name: '' } });
    statuses.push(status);
  }
  assert.deepEqual(statuses, [...Array(10).fill(400), 429]);

  // The read-only status endpoint is not part of the limiter.
  assert.equal((await app.request('GET', '/api/setup/status')).status, 200);
});
