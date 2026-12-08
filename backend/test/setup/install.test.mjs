import assert from 'node:assert/strict';
import test from 'node:test';
import {
  install,
  isInstalled,
  mockModels,
  baseInput,
  resetModels,
  expectedSettingsCount,
  SetupError,
} from '../bootstrap.mjs';

test('setup: install creates admin, password and settings', async () => {
  await resetModels();
  const result = await install(baseInput);

  assert.ok(result.adminId);
  assert.equal(result.settingsCount, expectedSettingsCount());

  const admin = await mockModels.Admin.findOne({ email: 'owner@example.com' });
  assert.ok(admin);
  assert.equal(admin.name, 'Owner');
  assert.equal(admin.role, 'owner');
  assert.equal(admin.enabled, true);

  const password = await mockModels.AdminPassword.findOne({ user: admin._id });
  assert.ok(password);
  assert.equal(password.emailVerified, true);
  assert.ok(password.salt);
  assert.ok(password.password);

  const settings = await mockModels.Setting.countDocuments({});
  assert.equal(settings, expectedSettingsCount());
});

test('setup: install rejects duplicate setup (ALREADY_INSTALLED)', async () => {
  await resetModels();
  await install(baseInput);
  await assert.rejects(
    () => install(baseInput),
    (err) => err instanceof SetupError && err.code === 'ALREADY_INSTALLED'
  );
});

test('setup: isInstalled returns false before install and true after', async () => {
  await resetModels();
  assert.equal(await isInstalled(), false);
  await install(baseInput);
  assert.equal(await isInstalled(), true);
});
