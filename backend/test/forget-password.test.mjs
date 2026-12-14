import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import { backendDir, require } from './load-source.mjs';

const mongoose = require('mongoose');
const Admin =
  mongoose.models.Admin || mongoose.model('Admin', new mongoose.Schema({}, { strict: false }));
const AdminPassword =
  mongoose.models.AdminPassword ||
  mongoose.model('AdminPassword', new mongoose.Schema({}, { strict: false }));

const mailCalls = [];
let mailError = null;
let mailGate = null;
const sendMailPath = require.resolve(
  resolve(backendDir, 'src/controllers/middlewaresControllers/createAuthMiddleware/sendMail.ts')
);
require.cache[sendMailPath] = {
  id: sendMailPath,
  filename: sendMailPath,
  loaded: true,
  exports: async (mail) => {
    mailCalls.push(mail);
    if (mailError) throw mailError;
    if (mailGate) await mailGate;
    return {};
  },
};

const forgetPassword = require(
  resolve(backendDir, 'src/controllers/middlewaresControllers/createAuthMiddleware/forgetPassword.ts')
);

const userId = new mongoose.Types.ObjectId().toString();
const expectedResponse = {
  success: true,
  result: null,
  message: 'If an account exists for this email, a password-reset link has been sent.',
};

const createResponse = () => ({
  statusCode: null,
  body: null,
  status(statusCode) {
    this.statusCode = statusCode;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

const createUser = () => ({
  _id: userId,
  name: 'Owner',
  email: 'owner@example.com',
});

const stubPasswordUpdate = (result = { _id: 'password-id' }) => {
  const calls = [];
  AdminPassword.findOneAndUpdate = (filter, update) => {
    calls.push({ filter, update });
    return { exec: async () => result };
  };
  return calls;
};

test('forgetPassword returns the same generic success for known and unknown emails', async () => {
  mailCalls.length = 0;
  mailError = null;
  mailGate = null;

  let passwordLookups = 0;
  Admin.findOne = async ({ email }) => (email === 'owner@example.com' ? createUser() : null);
  AdminPassword.findOne = async () => {
    passwordLookups += 1;
    return { _id: 'password-id' };
  };
  const updates = stubPasswordUpdate();

  const unknownResponse = createResponse();
  await forgetPassword({ body: { email: 'missing@example.com' } }, unknownResponse, {
    userModel: 'Admin',
  });

  const knownResponse = createResponse();
  await forgetPassword({ body: { email: 'owner@example.com' } }, knownResponse, {
    userModel: 'Admin',
  });

  assert.equal(unknownResponse.statusCode, 200);
  assert.deepEqual(unknownResponse.body, expectedResponse);
  assert.equal(knownResponse.statusCode, 200);
  assert.deepEqual(knownResponse.body, expectedResponse);
  assert.equal(passwordLookups, 0, 'reset flow should not make a redundant password lookup');
  assert.equal(updates.length, 1, 'unknown emails should not create or update reset tokens');
  assert.deepEqual(updates[0].filter, { user: userId, removed: false });
  assert.equal(mailCalls.length, 1, 'only the registered address should receive reset mail');
});

test('forgetPassword keeps the generic response when reset-email delivery fails', async () => {
  mailCalls.length = 0;
  mailError = new Error('mail service unavailable');
  mailGate = null;
  Admin.findOne = async () => createUser();
  AdminPassword.findOne = async () => ({ _id: 'password-id' });
  stubPasswordUpdate();

  const originalConsoleError = console.error;
  console.error = () => {};
  try {
    const response = createResponse();
    await forgetPassword({ body: { email: 'owner@example.com' } }, response, {
      userModel: 'Admin',
    });
    await new Promise((resolveImmediate) => setImmediate(resolveImmediate));

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body, expectedResponse);
    assert.equal(mailCalls.length, 1);
  } finally {
    console.error = originalConsoleError;
    mailError = null;
  }
});

test('forgetPassword does not send mail when the account has no password document', async () => {
  mailCalls.length = 0;
  mailError = null;
  mailGate = null;
  Admin.findOne = async () => createUser();
  let updateCalls = 0;
  AdminPassword.findOneAndUpdate = () => {
    updateCalls += 1;
    return { exec: async () => null };
  };

  const response = createResponse();
  await forgetPassword({ body: { email: 'owner@example.com' } }, response, {
    userModel: 'Admin',
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, expectedResponse);
  assert.equal(updateCalls, 1);
  assert.equal(mailCalls.length, 0);
});

test('forgetPassword responds without waiting for email delivery', async () => {
  mailCalls.length = 0;
  mailError = null;
  let releaseMail;
  mailGate = new Promise((resolveMail) => {
    releaseMail = resolveMail;
  });
  Admin.findOne = async () => createUser();
  AdminPassword.findOneAndUpdate = () => ({ exec: async () => ({ _id: 'password-id' }) });

  let timeout;
  try {
    const responsePromise = forgetPassword({ body: { email: 'owner@example.com' } }, createResponse(), {
      userModel: 'Admin',
    });
    const response = await Promise.race([
      responsePromise,
      new Promise((resolveTimeout) => {
        timeout = setTimeout(() => resolveTimeout(null), 1000);
      }),
    ]);

    assert.ok(response, 'response should not wait for the email provider');
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body, expectedResponse);
    assert.equal(mailCalls.length, 1);
  } finally {
    clearTimeout(timeout);
    releaseMail({});
    mailGate = null;
  }
});
