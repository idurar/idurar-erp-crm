import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import { backendDir, require } from './load-source.mjs';

const update = require(
  resolve(backendDir, 'src/controllers/middlewaresControllers/createCRUDController/update.ts')
);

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

const createModel = (paths) => {
  const calls = [];
  return {
    calls,
    schema: { paths: Object.fromEntries(paths.map((path) => [path, {}])) },
    findOneAndUpdate(...args) {
      calls.push(args);
      return { exec: async () => ({ name: 'Updated' }) };
    },
  };
};

test('generic update rejects MongoDB operators, including nested operators', async () => {
  for (const body of [
    { $set: { name: 'Injected' } },
    { profile: { $unset: { name: 1 } } },
    { 'profile.name': 'Injected' },
    { profile: { 'profile.name': 'Injected' } },
  ]) {
    const Model = createModel(['name', 'profile.name']);
    const response = createResponse();

    await update(Model, { body, params: { id: 'record-id' } }, response);

    assert.equal(response.statusCode, 400);
    assert.equal(Model.calls.length, 0);
  }
});

test('generic update sets only allowlisted, non-protected schema fields', async () => {
  const Model = createModel([
    'name',
    'removed',
    'createdBy',
    'created',
    'updated',
    'profile.name',
    '_id',
  ]);
  const body = {
    name: 'Updated',
    removed: true,
    createdBy: 'other-owner',
    created: '2025-01-01',
    updated: '2025-01-02',
    _id: 'other-id',
    profile: { name: 'Nested update' },
    unknownField: 'ignored',
  };
  const response = createResponse();

  await update(Model, { body, params: { id: 'record-id' } }, response);

  assert.equal(response.statusCode, 200);
  assert.deepEqual(Model.calls[0][0], { _id: 'record-id', removed: false });
  const updateOp = Model.calls[0][1];
  assert.deepEqual(updateOp.$set.name, 'Updated');
  assert.deepEqual(updateOp.$set.profile, { name: 'Nested update' });
  assert.ok(updateOp.$set.updated instanceof Date, 'updated timestamp should be set');
  assert.deepEqual(updateOp.$set.removed, undefined);
  assert.deepEqual(updateOp.$set.createdBy, undefined);
  assert.deepEqual(body, {
    name: 'Updated',
    removed: true,
    createdBy: 'other-owner',
    created: '2025-01-01',
    updated: '2025-01-02',
    _id: 'other-id',
    profile: { name: 'Nested update' },
    unknownField: 'ignored',
  });
  assert.deepEqual(body, {
    name: 'Updated',
    removed: true,
    createdBy: 'other-owner',
    created: '2025-01-01',
    updated: '2025-01-02',
    _id: 'other-id',
    profile: { name: 'Nested update' },
    unknownField: 'ignored',
  });
});
