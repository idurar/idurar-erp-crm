
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import { backendDir, require } from './load-source.mjs';

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const AdminPassword = require(
  resolve(backendDir, 'src/models/coreModels/AdminPassword.ts')
);

const Admin =
  mongoose.models.Admin ||
  mongoose.model(
    'Admin',
    new mongoose.Schema({}, { strict: false, collection: 'admins' })
  );

const read = require(
  resolve(
    backendDir,
    'src/controllers/middlewaresControllers/createUserController/read.ts'
  )
);

const updatePassword = require(
  resolve(
    backendDir,
    'src/controllers/middlewaresControllers/createUserController/updatePassword.ts'
  )
);

const userId = new mongoose.Types.ObjectId();
const otherUserId = new mongoose.Types.ObjectId();

const createUser = () => ({
  _id: userId,
  name: 'Test',
  surname: 'Owner',
  email: 'owner@example.com',
  role: 'owner',
  enabled: true,
});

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

// Read authorization tests

test('admin read allows access to the authenticated account', async (t) => {
  const user = createUser();

  const findOne = t.mock.method(Admin, 'findOne', () => ({
    exec: async () => user,
  }));

  const response = createResponse();

  await read(
    'Admin',
    {
      admin: user,
      params: { id: userId.toString() },
    },
    response
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.result.email, user.email);
  assert.equal(findOne.mock.callCount(), 1);
  assert.deepEqual(findOne.mock.calls[0].arguments[0], {
    _id: userId.toString(),
    removed: false,
  });
});

test('admin read rejects access to another account', async (t) => {
  const findOne = t.mock.method(Admin, 'findOne', () => {
    assert.fail('Unauthorized read must not query the database');
  });

  const response = createResponse();

  await read(
    'Admin',
    {
      admin: createUser(),
      params: { id: otherUserId.toString() },
    },
    response
  );

  assert.equal(response.statusCode, 403);
  assert.equal(response.body.success, false);
  assert.equal(response.body.result, null);
  assert.equal(findOne.mock.callCount(), 0);
});

test('admin read rejects a missing authenticated account', async (t) => {
  const findOne = t.mock.method(Admin, 'findOne', () => {
    assert.fail('Unauthenticated read must not query the database');
  });

  const response = createResponse();

  await read(
    'Admin',
    { params: { id: userId.toString() } },
    response
  );

  assert.equal(response.statusCode, 403);
  assert.equal(response.body.success, false);
  assert.equal(findOne.mock.callCount(), 0);
});

// Password update authorization tests

test('admin password update allows updating the authenticated account', async (t) => {
  const previousDemo = process.env.DEMO;
  delete process.env.DEMO;

  t.after(() => {
    if (previousDemo === undefined) {
      delete process.env.DEMO;
    } else {
      process.env.DEMO = previousDemo;
    }
  });

  const findOneAndUpdate = t.mock.method(
    AdminPassword,
    'findOneAndUpdate',
    () => ({
      exec: async () => ({ user: userId }),
    })
  );

  const response = createResponse();
  const password = 'new-password-123';

  await updatePassword(
    'Admin',
    {
      admin: createUser(),
      params: { id: userId.toString() },
      body: { password },
    },
    response
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.success, true);
  assert.equal(findOneAndUpdate.mock.callCount(), 1);

  const [filter, update] =
    findOneAndUpdate.mock.calls[0].arguments;

  assert.deepEqual(filter, {
    user: userId.toString(),
    removed: false,
  });

  assert.ok(
    bcrypt.compareSync(
      update.$set.salt + password,
      update.$set.password
    )
  );
});

test('admin password update rejects another account', async (t) => {
  const findOneAndUpdate = t.mock.method(
    AdminPassword,
    'findOneAndUpdate',
    () => {
      assert.fail('Unauthorized password update must not access the database');
    }
  );

  const response = createResponse();

  await updatePassword(
    'Admin',
    {
      admin: createUser(),
      params: { id: otherUserId.toString() },
      body: { password: 'new-password-123' },
    },
    response
  );

  assert.equal(response.statusCode, 403);
  assert.equal(response.body.success, false);
  assert.equal(response.body.result, null);
  assert.equal(findOneAndUpdate.mock.callCount(), 0);
});

test('admin password update rejects a missing authenticated account', async (t) => {
  const findOneAndUpdate = t.mock.method(
    AdminPassword,
    'findOneAndUpdate',
    () => {
      assert.fail('Unauthenticated password update must not access the database');
    }
  );

  const response = createResponse();

  await updatePassword(
    'Admin',
    {
      params: { id: userId.toString() },
      body: { password: 'new-password-123' },
    },
    response
  );

  assert.equal(response.statusCode, 403);
  assert.equal(response.body.success, false);
  assert.equal(findOneAndUpdate.mock.callCount(), 0);
});

test('admin password update preserves demo account restrictions', async (t) => {
  const findOneAndUpdate = t.mock.method(
    AdminPassword,
    'findOneAndUpdate',
    () => {
      assert.fail('Demo account password must not be updated');
    }
  );

  const response = createResponse();

  await updatePassword(
    'Admin',
    {
      admin: {
        ...createUser(),
        email: 'admin@admin.com',
      },
      params: { id: userId.toString() },
      body: { password: 'new-password-123' },
    },
    response
  );

  assert.equal(response.statusCode, 403);
  assert.equal(response.body.success, false);
  assert.equal(
    response.body.message,
    "you couldn't update demo password"
  );
  assert.equal(findOneAndUpdate.mock.callCount(), 0);
});

test('admin password update preserves password length validation', async (t) => {
  const findOneAndUpdate = t.mock.method(
    AdminPassword,
    'findOneAndUpdate',
    () => {
      assert.fail('Invalid password must not be saved');
    }
  );

  const response = createResponse();

  await updatePassword(
    'Admin',
    {
      admin: createUser(),
      params: { id: userId.toString() },
      body: { password: 'short' },
    },
    response
  );

  assert.equal(response.statusCode, 400);
  assert.equal(findOneAndUpdate.mock.callCount(), 0);
});
