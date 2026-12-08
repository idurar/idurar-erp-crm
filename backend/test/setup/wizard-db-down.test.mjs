import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { startApp, validWizardPayload } from './helpers/app.mjs';
import { disconnect, startMongo } from './helpers/mongo.mjs';

// MongoDB is down when the owner opens the wizard (connections are refused for the full
// 10 s server selection timeout), then comes up and the owner presses "Retry".
let app;
let mongo;
const unreachable = 'mongodb://owner:s3cret-pass@127.0.0.1:1/idurar';

before(async () => {
  process.env.JWT_SECRET = 'test-secret';
  process.env.DATABASE = unreachable;
  mongo = await startMongo();
  app = await startApp();
});
after(async () => {
  await app.close();
  await disconnect();
  await mongo.stop();
});

test('an unreachable MongoDB is reported on status and setup, without leaking the password', async () => {
  // Concurrent on purpose: both share the single in-flight connection attempt.
  const [status, setup] = await Promise.all([
    app.request('GET', '/api/setup/status'),
    app.request('POST', '/api/setup', { body: validWizardPayload() }),
  ]);

  assert.equal(status.status, 503);
  assert.equal(status.body.result.connected, false);
  assert.match(status.body.result.connectionError, /Connection refused/);
  assert.equal(status.body.result.databaseUrl, 'mongodb://owner:****@127.0.0.1:1/idurar');

  assert.equal(setup.status, 503);
  assert.equal(setup.body.connected, false);
  assert.match(setup.body.message, /Cannot connect to MongoDB/);
  assert.match(setup.body.connectionError, /Connection refused/);

  assert.ok(!status.text.includes('s3cret-pass') && !setup.text.includes('s3cret-pass'), 'password leaked');
});

test('the protected API answers 503 (not a crash) while the database is down', async () => {
  const { status, body } = await app.request('GET', '/api/setting/listAll');
  assert.equal(status, 503);
  assert.equal(body.connected, false);
  assert.equal(body.configured, true);
});

test('once MongoDB is reachable, Retry connects and the setup succeeds', async () => {
  process.env.DATABASE = mongo.uri();

  const status = await app.request('GET', '/api/setup/status');
  assert.equal(status.status, 200);
  assert.equal(status.body.result.connected, true);
  assert.equal(status.body.result.installed, false);

  const setup = await app.request('POST', '/api/setup', { body: validWizardPayload() });
  assert.equal(setup.status, 200, setup.text);
});
