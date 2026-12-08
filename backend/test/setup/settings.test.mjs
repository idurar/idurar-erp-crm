import assert from 'node:assert/strict';
import test from 'node:test';
import {
  install,
  mockModels,
  baseInput,
  resetModels,
  expectedSettingsCount,
} from '../bootstrap.mjs';

test('setup: loadDefaultSettings reads all default settings files', async () => {
  await resetModels();
  const overrides = {
    email: 'override@example.com',
    currency: 'EUR',
  };
  const result = await install({ ...baseInput, ...overrides });

  assert.equal(result.settingsCount, expectedSettingsCount());

  const setting = await mockModels.Setting.findOne({ settingKey: 'idurar_app_email' });
  assert.ok(setting);
  assert.equal(setting.settingValue, 'override@example.com');
});

test('setup: applies overrides from setup env (currency, language)', async () => {
  await resetModels();
  await install({ ...baseInput, language: 'de_de', currency: 'EUR' });

  const lang = await mockModels.Setting.findOne({ settingKey: 'idurar_app_language' });
  const cur = await mockModels.Setting.findOne({ settingKey: 'default_currency_code' });
  assert.equal(lang.settingValue, 'de_de');
  assert.equal(cur.settingValue, 'EUR');
});
