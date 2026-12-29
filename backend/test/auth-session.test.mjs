import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import { backendDir, require } from './load-source.mjs';

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const AdminPassword = require(resolve(backendDir, 'src/models/coreModels/AdminPassword.ts'));
mongoose.models.Admin ||
  mongoose.model('Admin', new mongoose.Schema({}, { strict: false, collection: 'admins' }));

const authUser = require(
  resolve(backendDir, 'src/controllers/middlewaresControllers/createAuthMiddleware/authUser.ts')
);
const isValidAuthToken = require(
  resolve(backendDir, 'src/controllers/middlewaresControllers/createAuthMiddleware/isValidAuthToken.ts')
);

process.env.JWT_SECRET = 'auth-session-test-secret';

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

const createUser = () => ({
  _id: userId,
  name: 'Owner',
  surname: 'User',
  role: 'owner',
  email: 'owner@example.com',
  photo: '',
});

const createPasswordDocument = (sessionVersion) => {
  const salt = 'login-test-salt';
  const passwordDocument = {
    _id: 'password-id',
    user: userId,
    salt,
    password: bcrypt.hashSync(salt + 'current-password'),
    loggedSessions: [],
  };

  if (sessionVersion !== undefined) passwordDocument.sessionVersion = sessionVersion;
  return passwordDocument;
};

test('authUser pushes the new session while the verified session version is current', async () => {
  const passwordDocument = createPasswordDocument(3);
  let filter;
  let update;
  AdminPassword.findOneAndUpdate = (query, body) => {
    filter = query;
    update = body;
    return { exec: async () => ({ ...passwordDocument, ...body }) };
  };

  const response = createResponse();
  await authUser(
    { body: { password: 'current-password' } },
    response,
    {
      user: createUser(),
      databasePassword: passwordDocument,
      password: 'current-password',
      UserPasswordModel: AdminPassword,
    }
  );

  assert.equal(response.statusCode, 200);
  assert.deepEqual(filter, { user: userId, removed: false, sessionVersion: 3 });
  assert.deepEqual(update, { $push: { loggedSessions: response.body.result.token } });
});

test('authUser treats a missing sessionVersion as zero for existing documents', async () => {
  const passwordDocument = createPasswordDocument();
  let filter;
  AdminPassword.findOneAndUpdate = (query) => {
    filter = query;
    return { exec: async () => ({ ...passwordDocument }) };
  };

  const response = createResponse();
  await authUser(
    { body: { password: 'current-password' } },
    response,
    {
      user: createUser(),
      databasePassword: passwordDocument,
      password: 'current-password',
      UserPasswordModel: AdminPassword,
    }
  );

  assert.equal(response.statusCode, 200);
  assert.deepEqual(filter, {
    user: userId,
    removed: false,
    $or: [{ sessionVersion: 0 }, { sessionVersion: { $exists: false } }],
  });
});

test('authUser refuses a login that loses the race with a password reset', async () => {
  const passwordDocument = createPasswordDocument(0);
  let attempted = false;
  AdminPassword.findOneAndUpdate = () => {
    attempted = true;
    return { exec: async () => null };
  };

  const response = createResponse();
  await authUser(
    { body: { password: 'current-password' } },
    response,
    {
      user: createUser(),
      databasePassword: passwordDocument,
      password: 'current-password',
      UserPasswordModel: AdminPassword,
    }
  );

  assert.equal(attempted, true);
  assert.equal(response.statusCode, 403);
  assert.equal(response.body.success, false);
  assert.equal(response.body.message, 'Invalid credentials.');
});

const signToken = (payload) => jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1h' });

const stubSession = (sessionVersion, token) => {
  const user = createUser();
  AdminPassword.findOne = async () => ({ loggedSessions: [token], sessionVersion });
  mongoose.model('Admin').findOne = async () => user;
  return user;
};

test('isValidAuthToken rejects a session token issued before a password reset', async () => {
  const token = signToken({ id: userId, sessionVersion: 0 });
  stubSession(1, token);

  const response = createResponse();
  let nextCalled = false;
  await isValidAuthToken(
    { headers: { authorization: `Bearer ${token}` } },
    response,
    () => {
      nextCalled = true;
    },
    { userModel: 'Admin' }
  );

  assert.equal(response.statusCode, 401);
  assert.equal(nextCalled, false);
});

test('isValidAuthToken accepts a session token for the current password version', async () => {
  const token = signToken({ id: userId, sessionVersion: 2 });
  const user = stubSession(2, token);

  const request = { headers: { authorization: `Bearer ${token}` } };
  const response = createResponse();
  let nextCalled = false;
  await isValidAuthToken(
    request,
    response,
    () => {
      nextCalled = true;
    },
    { userModel: 'Admin' }
  );

  assert.equal(nextCalled, true);
  assert.equal(request.admin, user);
});
