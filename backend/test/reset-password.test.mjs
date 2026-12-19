import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import { backendDir, require } from './load-source.mjs';

const mongoose = require('mongoose');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// Register the models the auth controllers resolve at call time.
const AdminPassword = require(resolve(backendDir, 'src/models/coreModels/AdminPassword.ts'));
mongoose.models.Admin ||
  mongoose.model('Admin', new mongoose.Schema({}, { strict: false, collection: 'admins' }));
mongoose.models.Setting ||
  mongoose.model('Setting', new mongoose.Schema({}, { strict: false, collection: 'settings' }));

// Stub the mailer before loading forgetPassword so the tests never call Resend.
const mailCalls = [];
const sendMailPath = require.resolve(
  resolve(backendDir, 'src/controllers/middlewaresControllers/createAuthMiddleware/sendMail.ts')
);
require.cache[sendMailPath] = {
  id: sendMailPath,
  filename: sendMailPath,
  loaded: true,
  exports: async (mail) => {
    mailCalls.push(mail);
    return {};
  },
};

const forgetPassword = require(
  resolve(backendDir, 'src/controllers/middlewaresControllers/createAuthMiddleware/forgetPassword.ts')
);
const resetPassword = require(
  resolve(backendDir, 'src/controllers/middlewaresControllers/createAuthMiddleware/resetPassword.ts')
);

const userId = new mongoose.Types.ObjectId().toString();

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

const createUser = (overrides = {}) => ({
  _id: userId,
  name: 'Owner',
  surname: 'User',
  email: 'owner@example.com',
  role: 'owner',
  photo: '',
  enabled: true,
  ...overrides,
});

const stubUserQuery = (user) => {
  mongoose.model('Admin').findOne = () => ({ exec: async () => user });
};

const stubUserLookup = (user) => {
  mongoose.model('Admin').findOne = async () => user;
};

const stubPasswordLookup = (passwordDocument) => {
  AdminPassword.findOne = async () => passwordDocument;
};

const stubPasswordUpdate = (result = { _id: 'password-id' }) => {
  const calls = [];
  AdminPassword.findOneAndUpdate = (filter, update) => {
    calls.push({ filter, update });
    return { exec: async () => result };
  };
  return calls;
};

const forbidPasswordUpdate = () => {
  AdminPassword.findOneAndUpdate = () => {
    throw new Error('the password document must not be updated');
  };
};

test('AdminPassword schema persists the reset token expiry', () => {
  const expiryPath = AdminPassword.schema.path('resetTokenExpires');
  assert.ok(expiryPath, 'resetTokenExpires should exist on the schema');
  assert.equal(expiryPath.instance, 'Date');
});

test('forgetPassword keeps the same success response for an unknown email', async () => {
  mailCalls.length = 0;
  stubUserLookup(null);
  forbidPasswordUpdate();

  const response = createResponse();
  await forgetPassword({ body: { email: 'missing@example.com' } }, response, {
    userModel: 'Admin',
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.message, 'Check your email inbox , to reset your password');
  assert.equal(mailCalls.length, 0);
});

test('forgetPassword keeps the same success response when the password document is missing', async () => {
  mailCalls.length = 0;
  stubUserLookup(createUser());
  stubPasswordUpdate(null);

  const response = createResponse();
  await forgetPassword({ body: { email: 'owner@example.com' } }, response, {
    userModel: 'Admin',
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.success, true);
  assert.equal(mailCalls.length, 0);
});

test('forgetPassword issues a crypto-random token with a 15 minute expiry', async () => {
  mailCalls.length = 0;
  stubUserLookup(createUser());
  const updates = stubPasswordUpdate();

  const before = Date.now();
  const response = createResponse();
  await forgetPassword({ body: { email: 'owner@example.com' } }, response, {
    userModel: 'Admin',
  });

  assert.equal(response.statusCode, 200);
  assert.equal(updates.length, 1);
  assert.deepEqual(updates[0].filter, { user: userId, removed: false });

  const { resetToken, resetTokenExpires } = updates[0].update.$set;
  assert.match(resetToken, /^[0-9a-f]{64}$/, 'token should be 32 crypto-random bytes as hex');
  assert.ok(resetTokenExpires instanceof Date);
  const ttl = resetTokenExpires.getTime() - before;
  assert.ok(ttl > 14 * 60 * 1000, `unexpected ttl ${ttl}`);
  assert.ok(ttl <= 15 * 60 * 1000 + 1000, `unexpected ttl ${ttl}`);

  assert.equal(mailCalls.length, 1);
  assert.ok(mailCalls[0].link.endsWith(`/resetpassword/${userId}/${resetToken}`));
});

test('resetPassword accepts a valid token, rotates the password, and revokes old sessions', async () => {
  const resetToken = crypto.randomBytes(32).toString('hex');
  const passwordDocument = {
    _id: 'password-id',
    user: userId,
    password: 'old-hash',
    salt: 'old-salt',
    resetToken,
    resetTokenExpires: new Date(Date.now() + 5 * 60 * 1000),
    sessionVersion: 4,
    loggedSessions: ['existing-session'],
  };
  stubPasswordLookup(passwordDocument);
  stubUserQuery(createUser());
  const updates = stubPasswordUpdate();

  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'reset-password-test-secret';
  try {
    const response = createResponse();
    await resetPassword(
      { body: { password: 'new-password', userId, resetToken } },
      response,
      { userModel: 'Admin' }
    );

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.success, true);
    assert.equal(updates.length, 1);
    assert.equal(updates[0].filter.user, userId);
    assert.equal(updates[0].filter.removed, false);
    assert.equal(updates[0].filter.resetToken, resetToken);
    assert.ok(updates[0].filter.resetTokenExpires.$gt instanceof Date);
    assert.ok(updates[0].filter.resetTokenExpires.$gt.getTime() <= Date.now());
    assert.deepEqual(updates[0].update.$inc, { sessionVersion: 1 });
    assert.deepEqual(updates[0].update.$unset, { resetToken: '', resetTokenExpires: '' });

    const { password, salt, loggedSessions, emailVerified } = updates[0].update.$set;
    assert.notEqual(password, passwordDocument.password);
    assert.ok(bcrypt.compareSync(salt + 'new-password', password));
    assert.equal(emailVerified, true);
    assert.deepEqual(loggedSessions, [response.body.result.token]);
    assert.ok(!loggedSessions.includes('existing-session'));

    const decoded = jwt.verify(response.body.result.token, 'reset-password-test-secret');
    assert.equal(decoded.id, userId);
    assert.equal(decoded.sessionVersion, 5);
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});

test('resetPassword rejects a token that was already consumed', async () => {
  stubPasswordLookup({
    user: userId,
    resetToken: undefined,
    resetTokenExpires: undefined,
  });
  stubUserQuery(createUser());
  forbidPasswordUpdate();

  const response = createResponse();
  await resetPassword(
    { body: { password: 'another-password', userId, resetToken: crypto.randomBytes(32).toString('hex') } },
    response,
    { userModel: 'Admin' }
  );

  assert.equal(response.statusCode, 403);
  assert.match(response.body.message, /invalid or expired/i);
});

test('resetPassword rejects an expired token', async () => {
  const resetToken = crypto.randomBytes(32).toString('hex');
  stubPasswordLookup({
    user: userId,
    resetToken,
    resetTokenExpires: new Date(Date.now() - 1000),
  });
  stubUserQuery(createUser());
  forbidPasswordUpdate();

  const response = createResponse();
  await resetPassword(
    { body: { password: 'another-password', userId, resetToken } },
    response,
    { userModel: 'Admin' }
  );

  assert.equal(response.statusCode, 403);
  assert.match(response.body.message, /invalid or expired/i);
});

test('resetPassword rejects legacy tokens that have no expiry', async () => {
  stubPasswordLookup({
    user: userId,
    resetToken: 'shortid-style-token',
    resetTokenExpires: undefined,
  });
  stubUserQuery(createUser());
  forbidPasswordUpdate();

  const response = createResponse();
  await resetPassword(
    { body: { password: 'another-password', userId, resetToken: 'shortid-style-token' } },
    response,
    { userModel: 'Admin' }
  );

  assert.equal(response.statusCode, 403);
  assert.match(response.body.message, /invalid or expired/i);
});

test('resetPassword rejects a mismatched token', async () => {
  stubPasswordLookup({
    user: userId,
    resetToken: crypto.randomBytes(32).toString('hex'),
    resetTokenExpires: new Date(Date.now() + 5 * 60 * 1000),
  });
  stubUserQuery(createUser());
  forbidPasswordUpdate();

  const response = createResponse();
  await resetPassword(
    { body: { password: 'another-password', userId, resetToken: crypto.randomBytes(32).toString('hex') } },
    response,
    { userModel: 'Admin' }
  );

  assert.equal(response.statusCode, 403);
  assert.match(response.body.message, /invalid or expired/i);
});

test('resetPassword rejects malformed multibyte tokens without throwing', async () => {
  stubPasswordLookup({
    user: userId,
    resetToken: crypto.randomBytes(32).toString('hex'),
    resetTokenExpires: new Date(Date.now() + 5 * 60 * 1000),
  });
  stubUserQuery(createUser());
  forbidPasswordUpdate();

  const response = createResponse();
  await resetPassword(
    { body: { password: 'another-password', userId, resetToken: '💩'.repeat(32) } },
    response,
    { userModel: 'Admin' }
  );

  assert.equal(response.statusCode, 403);
  assert.match(response.body.message, /invalid or expired/i);
});

test('resetPassword fails closed when the atomic token consumption matches nothing', async () => {
  const resetToken = crypto.randomBytes(32).toString('hex');
  stubPasswordLookup({
    user: userId,
    resetToken,
    resetTokenExpires: new Date(Date.now() + 5 * 60 * 1000),
  });
  stubUserQuery(createUser());
  stubPasswordUpdate(null);

  const response = createResponse();
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'reset-password-test-secret';
  try {
    await resetPassword(
      { body: { password: 'another-password', userId, resetToken } },
      response,
      { userModel: 'Admin' }
    );

    assert.equal(response.statusCode, 403);
    assert.match(response.body.message, /invalid or expired/i);
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});

test('resetPassword returns 404 for an unknown account instead of a 500', async () => {
  stubPasswordLookup(null);
  stubUserQuery(null);
  forbidPasswordUpdate();

  const response = createResponse();
  await resetPassword(
    { body: { password: 'another-password', userId, resetToken: crypto.randomBytes(32).toString('hex') } },
    response,
    { userModel: 'Admin' }
  );

  assert.equal(response.statusCode, 404);
  assert.equal(response.body.success, false);
});

test('resetPassword rejects a malformed userId before querying the database', async () => {
  const failLookup = () => {
    throw new Error('the database must not be queried');
  };
  AdminPassword.findOne = failLookup;
  mongoose.model('Admin').findOne = failLookup;

  const response = createResponse();
  await resetPassword(
    {
      body: {
        password: 'another-password',
        userId: 'not-an-objectid',
        resetToken: crypto.randomBytes(32).toString('hex'),
      },
    },
    response,
    { userModel: 'Admin' }
  );

  assert.equal(response.statusCode, 409);
  assert.match(response.body.message, /invalid reset password object/i);
});

test('resetPassword rejects disabled accounts', async () => {
  stubPasswordLookup({
    user: userId,
    resetToken: crypto.randomBytes(32).toString('hex'),
    resetTokenExpires: new Date(Date.now() + 5 * 60 * 1000),
  });
  stubUserQuery(createUser({ enabled: false }));
  forbidPasswordUpdate();

  const response = createResponse();
  await resetPassword(
    { body: { password: 'another-password', userId, resetToken: crypto.randomBytes(32).toString('hex') } },
    response,
    { userModel: 'Admin' }
  );

  assert.equal(response.statusCode, 409);
});
