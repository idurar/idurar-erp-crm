import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import test from 'node:test';
import { globSync } from 'glob';
import { backendDir } from '../load-source.mjs';
import { loadModel } from './helpers/mongo.mjs';
import { settingsDir } from './helpers/seed.mjs';

// The seed files are what a brand-new database is populated with, so a typo here breaks
// every first install. These checks run the real Setting schema over the real files.
const Setting = loadModel('src/models/coreModels/Setting.ts');

const seedFiles = globSync('**/*.json', { cwd: settingsDir, absolute: true }).sort();
const parsed = seedFiles.map((file) => ({
  name: basename(file),
  content: JSON.parse(readFileSync(file, 'utf8')),
}));
const allSettings = parsed.flatMap(({ name, content }) => content.map((item) => ({ ...item, file: name })));

const valueMatchesType = {
  string: (value) => value === null || typeof value === 'string',
  image: (value) => value === null || typeof value === 'string',
  number: (value) => typeof value === 'number',
  boolean: (value) => typeof value === 'boolean',
  array: (value) => Array.isArray(value),
};

test('seed files: every file is a non-empty array of settings', () => {
  assert.ok(parsed.length > 0, 'no seed files found');
  for (const { name, content } of parsed) {
    assert.ok(Array.isArray(content), `${name} must be a JSON array`);
    assert.ok(content.length > 0, `${name} must not be empty`);
  }
});

test('seed files: every setting passes the real Setting schema', () => {
  for (const item of allSettings) {
    const { file, ...doc } = item;
    const error = new Setting(doc).validateSync();
    assert.equal(error, undefined, `${file} → ${doc.settingKey}: ${error?.message}`);
    assert.ok(doc.settingKey === doc.settingKey.toLowerCase(), `${file} → ${doc.settingKey} must be lower_snake_case`);
    assert.ok(Object.hasOwn(doc, 'settingValue'), `${file} → ${doc.settingKey} must declare settingValue`);
  }
});

test('seed files: setting keys are unique across all files', () => {
  const seen = new Map();
  for (const { settingKey, file } of allSettings) {
    assert.ok(!seen.has(settingKey), `${settingKey} is defined in both ${seen.get(settingKey)} and ${file}`);
    seen.set(settingKey, file);
  }
});

test('seed files: valueType agrees with the seeded value', () => {
  for (const { settingKey, settingValue, valueType, file } of allSettings) {
    assert.ok(valueType, `${file} → ${settingKey} must declare valueType`);
    const check = valueMatchesType[valueType];
    assert.ok(check, `${file} → ${settingKey} has unknown valueType "${valueType}"`);
    assert.ok(check(settingValue), `${file} → ${settingKey} is declared ${valueType} but seeded as ${JSON.stringify(settingValue)}`);
  }
});

test('seed files: every settings group the app loads at startup is seeded', () => {
  const categories = new Set(allSettings.map((item) => item.settingCategory));
  for (const category of [
    'app_settings',
    'company_settings',
    'money_format_settings',
    'finance_settings',
    'client_settings',
    'invoice_settings',
    'quote_settings',
  ]) {
    assert.ok(categories.has(category), `missing settings category ${category}`);
  }
});

test('seed files: the keys consumed by money, date and email code exist', () => {
  const keys = new Set(allSettings.map((item) => item.settingKey));
  const required = [
    // settings/useMoney.ts
    'default_currency_code',
    'currency_symbol',
    'currency_position',
    'decimal_sep',
    'thousand_sep',
    'cent_precision',
    'zero_format',
    // settings/useDate.ts
    'idurar_app_date_format',
    // keys the installer fills from the wizard
    'idurar_app_email',
    'idurar_app_company_email',
    'idurar_app_timezone',
    'idurar_app_country',
    'idurar_app_language',
    'company_name',
  ];
  for (const key of required) assert.ok(keys.has(key), `missing default setting ${key}`);
});

test('seed files: every document counter referenced by the backend code is seeded', () => {
  const sources = globSync('src/{controllers,middlewares,services}/**/*.ts', { cwd: backendDir, absolute: true });
  const referenced = new Set();
  for (const file of sources) {
    for (const [, key] of readFileSync(file, 'utf8').matchAll(/'(last_[a-z_]+_number)'/g)) referenced.add(key);
  }
  assert.ok(referenced.size >= 4, `expected to find several counters, found ${[...referenced]}`);

  const keys = new Set(allSettings.map((item) => item.settingKey));
  for (const key of referenced) assert.ok(keys.has(key), `${key} is used by the backend but never seeded`);
});
