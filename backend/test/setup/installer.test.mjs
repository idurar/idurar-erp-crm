import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test, { after, afterEach, before, beforeEach } from 'node:test';
import { backendDir, require } from '../load-source.mjs';
import {
  clearFailpoints,
  connect,
  coreModels,
  disconnect,
  failNextWrite,
  lockCollection,
  resetDatabase,
  startMongo,
} from './helpers/mongo.mjs';
import { readSeedSettings } from './helpers/seed.mjs';

// Real installer + real Mongoose models + real mongod. Nothing in the data path is mocked.
let mongo;
let Admin;
let AdminPassword;
let Setting;
const { install, isInstalled, loadDefaultSettings, SetupError } = require(resolve(backendDir, 'src/setup/installer.ts'));
const loadSettings = require(resolve(backendDir, 'src/middlewares/settings/loadSettings.ts'));
const increaseBySettingKey = require(resolve(backendDir, 'src/middlewares/settings/increaseBySettingKey.ts'));
const useMoney = require(resolve(backendDir, 'src/settings/useMoney.ts'));
const useDate = require(resolve(backendDir, 'src/settings/useDate.ts'));

const owner = { name: 'Jane', surname: 'Owner', email: 'jane@example.com', password: 'Secret123' };
const seedCount = readSeedSettings().length;
const settingValue = async (key) => (await Setting.findOne({ settingKey: key })).settingValue;
const snapshot = async () => ({
  admins: await Admin.countDocuments({}),
  passwords: await AdminPassword.countDocuments({}),
  settings: await Setting.countDocuments({}),
  locks: await lockCollection().countDocuments({}),
});
const nothingWritten = { admins: 0, passwords: 0, settings: 0, locks: 0 };

const isSetupError = (code) => (error) => error instanceof SetupError && error.code === code;

before(async () => {
  mongo = await startMongo({ failpoints: true });
  ({ Admin, AdminPassword, Setting } = coreModels());
  await connect(mongo.uri());
});
beforeEach(resetDatabase);
afterEach(clearFailpoints);
after(async () => {
  await disconnect();
  await mongo.stop();
});

test('first install creates the owner, working credentials and every default setting', async () => {
  const result = await install(owner);
  assert.equal(result.settingsCount, seedCount);

  const admins = await Admin.find({});
  assert.equal(admins.length, 1);
  const [admin] = admins;
  assert.equal(String(result.adminId), String(admin._id));
  assert.deepEqual(
    { email: admin.email, name: admin.name, surname: admin.surname, role: admin.role, enabled: admin.enabled, removed: admin.removed },
    { email: 'jane@example.com', name: 'Jane', surname: 'Owner', role: 'owner', enabled: true, removed: false }
  );

  const passwords = await AdminPassword.find({});
  assert.equal(passwords.length, 1);
  const [credentials] = passwords;
  assert.equal(String(credentials.user), String(admin._id));
  assert.equal(credentials.emailVerified, true);
  assert.equal(credentials.removed, false);
  assert.deepEqual([...credentials.loggedSessions], []);
  assert.notEqual(credentials.password, owner.password);
  assert.equal(credentials.validPassword(credentials.salt, owner.password), true);
  assert.equal(credentials.validPassword(credentials.salt, 'Wrong123'), false);

  const settings = await Setting.find({});
  assert.equal(settings.length, seedCount);
  assert.equal(new Set(settings.map((setting) => setting.settingKey)).size, seedCount, 'duplicate setting keys');
  assert.ok(settings.every((setting) => setting.removed === false && setting.enabled === true));

  assert.equal(await lockCollection().countDocuments({}), 0, 'setup lock must be released');
  assert.equal(await isInstalled(), true);
});

test('the admin email is normalised so the owner can log in with it later', async () => {
  await install({ ...owner, email: '  Jane@Example.COM ' });
  const admin = await Admin.findOne({ email: 'jane@example.com' });
  assert.ok(admin, 'admin must be found by its lower-cased, trimmed email');
});

test('wizard answers end up in the settings the app reads', async () => {
  await install({
    ...owner,
    companyName: 'Acme Ltd',
    country: 'France',
    timezone: 'Europe/Paris',
    language: 'fr_fr',
    currency: 'EUR',
  });

  assert.equal(await settingValue('idurar_app_email'), 'jane@example.com');
  assert.equal(await settingValue('idurar_app_company_email'), 'jane@example.com');
  assert.equal(await settingValue('company_name'), 'Acme Ltd');
  assert.equal(await settingValue('idurar_app_country'), 'France');
  assert.equal(await settingValue('idurar_app_timezone'), 'Europe/Paris');
  assert.equal(await settingValue('idurar_app_language'), 'fr_fr');
  assert.equal(await settingValue('default_currency_code'), 'EUR');
});

test('optional wizard answers left empty keep the seeded defaults', async () => {
  await install({ ...owner, companyName: '', country: '', timezone: '', language: '', currency: '' });

  assert.equal(await settingValue('company_name'), 'COMPANY Name');
  assert.equal(await settingValue('default_currency_code'), 'USD');
  assert.equal(await settingValue('idurar_app_language'), 'en_us');
  assert.equal(await settingValue('idurar_app_timezone'), null);
  assert.equal(await settingValue('idurar_app_country'), null);
});

test('a fresh install is immediately usable: settings load, money/date format, first document numbers', async () => {
  await install(owner);

  const settings = await loadSettings();
  assert.equal(Object.keys(settings).length, seedCount);
  assert.equal(useMoney({ settings }).moneyFormatter({ amount: 1234.5 }), '$ 1,234.50');
  assert.equal(useDate({ settings }).dateFormat, 'DD/MM/YYYY');

  for (const counter of [
    'last_invoice_number',
    'last_quote_number',
    'last_payment_number',
    'last_pos_order_number',
    'last_sales_order_number',
  ]) {
    assert.equal(await increaseBySettingKey({ settingKey: counter }), 1, `${counter} first value`);
    assert.equal(await increaseBySettingKey({ settingKey: counter }), 2, `${counter} second value`);
  }
});

test('installing twice is refused and leaves the first installation untouched', async () => {
  await install(owner);
  const before = await snapshot();

  await assert.rejects(
    () => install({ ...owner, name: 'Intruder', email: 'intruder@example.com', password: 'Other12345' }),
    isSetupError('ALREADY_INSTALLED')
  );

  assert.deepEqual(await snapshot(), before);
  const admin = await Admin.findOne({});
  assert.equal(admin.email, 'jane@example.com');
  assert.equal(await Setting.countDocuments({ settingKey: 'idurar_app_email', settingValue: 'jane@example.com' }), 1);
});

test('isInstalled reflects the database, including a half-created owner', async () => {
  assert.equal(await isInstalled(), false);
  await new Admin({ name: 'Orphan', email: 'orphan@example.com' }).save();
  assert.equal(await isInstalled(), true);
});

test('a running installation blocks a second one without touching its lock', async () => {
  const lock = { _id: 'install', createdAt: new Date() };
  await lockCollection().insertOne(lock);

  await assert.rejects(() => install(owner), isSetupError('IN_PROGRESS'));

  assert.deepEqual(await snapshot(), { ...nothingWritten, locks: 1 });
  assert.equal(await lockCollection().countDocuments({ _id: 'install' }), 1, 'the other run still owns its lock');
});

test('a lock left behind by a crashed run is taken over once it is stale', async () => {
  const minutesAgo = (minutes) => new Date(Date.now() - minutes * 60 * 1000);

  await lockCollection().insertOne({ _id: 'install', createdAt: minutesAgo(4) });
  await assert.rejects(() => install(owner), isSetupError('IN_PROGRESS'));

  await lockCollection().deleteMany({});
  await lockCollection().insertOne({ _id: 'install', createdAt: minutesAgo(6) });
  const result = await install(owner);

  assert.equal(result.settingsCount, seedCount);
  assert.equal(await lockCollection().countDocuments({}), 0);
});

test('concurrent installs (several app instances) create exactly one owner', async () => {
  const outcomes = await Promise.allSettled(Array.from({ length: 6 }, () => install(owner)));

  const succeeded = outcomes.filter((outcome) => outcome.status === 'fulfilled');
  const failed = outcomes.filter((outcome) => outcome.status === 'rejected');
  assert.equal(succeeded.length, 1);
  for (const { reason } of failed) {
    assert.ok(
      isSetupError('IN_PROGRESS')(reason) || isSetupError('ALREADY_INSTALLED')(reason),
      `unexpected failure: ${reason?.message}`
    );
  }
  assert.deepEqual(await snapshot(), { admins: 1, passwords: 1, settings: seedCount, locks: 0 });
});

test('invalid owner data is rejected, writes nothing, and a corrected retry succeeds', async () => {
  for (const invalid of [{ name: '' }, { email: '' }, { name: undefined }]) {
    await assert.rejects(() => install({ ...owner, ...invalid }), { name: 'ValidationError' });
    assert.deepEqual(await snapshot(), nothingWritten);
  }

  const result = await install(owner);
  assert.equal(result.settingsCount, seedCount);
});

test('a failure while saving the password rolls the admin back', async () => {
  await failNextWrite({ collection: AdminPassword.collection.collectionName });

  await assert.rejects(() => install(owner), /failCommand/);

  assert.deepEqual(await snapshot(), nothingWritten);
  assert.equal((await install(owner)).settingsCount, seedCount, 'retry from a clean database');
});

test('a failure while seeding settings rolls the admin and password back', async () => {
  await failNextWrite({ collection: Setting.collection.collectionName });

  await assert.rejects(() => install(owner), /failCommand/);

  assert.deepEqual(await snapshot(), nothingWritten);
  assert.equal((await install(owner)).settingsCount, seedCount, 'retry from a clean database');
  assert.equal(await Setting.countDocuments({}), seedCount, 'no duplicated settings after the retry');
});

test('a half-inserted settings batch is rolled back too, without touching unrelated settings', async () => {
  const lastKey = loadDefaultSettings().at(-1).settingKey;
  await Setting.collection.createIndex({ settingKey: 1 }, { unique: true });
  try {
    // A leftover with the key that is inserted last makes the ordered insert fail after N-1 writes.
    await Setting.collection.insertOne({ settingKey: lastKey, settingCategory: 'leftover', settingValue: 'keep me' });

    await assert.rejects(() => install(owner), { code: 11000 });

    assert.deepEqual(await snapshot(), { ...nothingWritten, settings: 1 });
    assert.equal(await settingValue(lastKey), 'keep me');
  } finally {
    await Setting.collection.dropIndex('settingKey_1');
  }

  await Setting.deleteMany({});
  assert.equal((await install(owner)).settingsCount, seedCount);
});

test('broken seed files abort before anything is written or locked', async (t) => {
  const seedDir = mkdtempSync(join(tmpdir(), 'idurar-seed-'));
  t.after(() => rmSync(seedDir, { recursive: true, force: true }));
  const withSeed = (files) => {
    rmSync(seedDir, { recursive: true, force: true });
    mkdirSync(seedDir);
    for (const [name, content] of Object.entries(files)) writeFileSync(join(seedDir, name), content);
    return () => install(owner, { settingsDir: seedDir });
  };
  const valid = JSON.stringify([{ settingKey: 'ok', settingCategory: 'app_settings', settingValue: 1 }]);

  const cases = [
    ['SETTINGS_DIR_MISSING', {}],
    ['SETTINGS_UNREADABLE', { 'broken.json': '{ not json' }],
    // A single object instead of an array: the exact shape that once broke salesOrderSettings.json.
    ['SETTINGS_EMPTY', { 'object.json': JSON.stringify({ settingKey: 'x', settingCategory: 'c', settingValue: 1 }) }],
    ['SETTINGS_EMPTY', { 'empty.json': '[]', 'valid.json': valid }],
    ['SETTINGS_INVALID_KEY', { 'nokey.json': JSON.stringify([{ settingCategory: 'c', settingValue: 1 }]) }],
  ];
  for (const [code, files] of cases) {
    await assert.rejects(withSeed(files), isSetupError(code), code);
    assert.deepEqual(await snapshot(), nothingWritten, code);
  }

  const result = await withSeed({ 'valid.json': valid })();
  assert.equal(result.settingsCount, 1, 'a valid custom seed dir installs');
});

test('seed errors name the offending file', () => {
  const seedDir = mkdtempSync(join(tmpdir(), 'idurar-seed-'));
  try {
    writeFileSync(join(seedDir, 'finance.json'), '[]');
    assert.throws(() => loadDefaultSettings({}, seedDir), /finance\.json contains no settings/);
  } finally {
    rmSync(seedDir, { recursive: true, force: true });
  }
});
