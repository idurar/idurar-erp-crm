import assert from 'node:assert/strict';
import test from 'node:test';
import {
  install,
  mockModels,
  baseInput,
  resetModels,
  SetupError,
} from '../bootstrap.mjs';

test('setup: SetupError carries code and message', () => {
  const err = new SetupError('TEST_CODE', 'test message');
  assert.equal(err.name, 'SetupError');
  assert.equal(err.code, 'TEST_CODE');
  assert.equal(err.message, 'test message');
});

test('setup: rollback removes partial writes when save fails', async () => {
  await resetModels();
  // Make Setting.insertMany fail so install aborts after the admin +
  // password are created.
  const realInsertMany = mockModels.Setting.insertMany;
  mockModels.Setting.insertMany = async () => {
    throw new Error('db write failed');
  };

  await assert.rejects(() => install(baseInput), /db write failed/);
  mockModels.Setting.insertMany = realInsertMany;

  // Admin and AdminPassword should have been rolled back; no settings inserted.
  const adminCount = await mockModels.Admin.countDocuments();
  const passwordCount = await mockModels.AdminPassword.countDocuments();
  const settingCount = await mockModels.Setting.countDocuments();
  assert.equal(adminCount, 0);
  assert.equal(passwordCount, 0);
  assert.equal(settingCount, 0);
});
