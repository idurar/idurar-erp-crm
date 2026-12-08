import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { startApp, validWizardPayload } from './helpers/app.mjs';

// Payload validation happens before any database work, so no mongod is needed here.
// (POST /api/setup is rate limited to 10 per process: this file sends exactly 10.)
let app;

before(async () => {
  process.env.DATABASE = '';
  app = await startApp();
});
after(() => app.close());

const rejected = async (overrides, expectedMessage) => {
  const { status, body } = await app.request('POST', '/api/setup', { body: validWizardPayload(overrides) });
  assert.equal(status, 400, `expected 400 for ${JSON.stringify(overrides)}, got ${status}: ${JSON.stringify(body)}`);
  assert.equal(body.success, false);
  assert.equal(body.message, 'Invalid setup data.');
  assert.match(body.errorMessage, expectedMessage);
};

test('missing required fields are all reported at once', async () => {
  const { status, body } = await app.request('POST', '/api/setup', { body: { companyName: 'Acme' } });
  assert.equal(status, 400);
  for (const message of ['Full name is required.', 'Email is required.', 'Password is required.', 'Please confirm your password.']) {
    assert.ok(body.errorMessage.includes(message), `missing "${message}" in "${body.errorMessage}"`);
  }
});

test('a blank full name is rejected', () => rejected({ name: '   ' }, /Full name is required\./));

test('an over-long full name is rejected', () => rejected({ name: 'x'.repeat(121) }, /120/));

test('an invalid email is rejected', () => rejected({ email: 'not-an-email' }, /valid email address/));

test('a password shorter than 8 characters is rejected', () =>
  rejected({ password: 'Ab1cdef', confirmPassword: 'Ab1cdef' }, /at least 8 characters/));

test('a password without a number is rejected', () =>
  rejected({ password: 'Abcdefgh', confirmPassword: 'Abcdefgh' }, /at least one number/));

test('a password without a lowercase letter is rejected', () =>
  rejected({ password: 'ABCDEFG1', confirmPassword: 'ABCDEFG1' }, /at least one lowercase/));

test('a password longer than 128 characters is rejected', () => {
  const password = `a1${'x'.repeat(127)}`;
  return rejected({ password, confirmPassword: password }, /128/);
});

test('a confirmation that does not match is rejected', () => rejected({ confirmPassword: 'Different123' }, /Passwords do not match/));

test('blank optional fields and unknown fields pass validation (and then stop at the missing DATABASE)', async () => {
  const { status, body } = await app.request('POST', '/api/setup', {
    body: validWizardPayload({ companyName: '', country: '', timezone: '', language: '', currency: '', role: 'admin', removed: true }),
  });
  assert.equal(status, 503, JSON.stringify(body));
  assert.match(body.message, /DATABASE environment variable is not set/);
});
