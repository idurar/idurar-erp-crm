const fs = require('fs');
const path = require('path');
const { globSync } = require('glob');
const mongoose = require('mongoose');
const { generate: uniqueId } = require('shortid');

const Admin = require('../models/coreModels/Admin');
const AdminPassword = require('../models/coreModels/AdminPassword');
const Setting = require('../models/coreModels/Setting');

const SETTINGS_DIR = path.resolve(__dirname, 'defaultSettings');
const LOCK_COLLECTION = 'setup_lock';
const LOCK_TTL_MS = 5 * 60 * 1000;

class SetupError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'SetupError';
    this.code = code;
  }
}

const isInstalled = async () => (await Admin.countDocuments({})) > 0;

function loadDefaultSettings(overrides: Record<string, unknown> = {}, settingsDir: string = SETTINGS_DIR) {
  const files = globSync('**/*.json', { cwd: settingsDir, absolute: true });
  if (files.length === 0) {
    throw new SetupError('SETTINGS_DIR_MISSING', `No default settings files found in ${settingsDir}.`);
  }

  const settings = [];

  for (const file of files) {
    let content;
    try {
      content = JSON.parse(fs.readFileSync(file, 'utf-8'));
    } catch (error: unknown) {
      const err = error as { message?: string };
      throw new SetupError('SETTINGS_UNREADABLE', `Cannot read ${path.basename(file)}: ${err?.message}`);
    }
    const items = Array.isArray(content) ? content : [];
    if (items.length === 0) {
      throw new SetupError('SETTINGS_EMPTY', `${path.basename(file)} contains no settings to seed.`);
    }
    for (const item of items) {
      if (!item || !item.settingKey) {
        throw new SetupError('SETTINGS_INVALID_KEY', `${path.basename(file)} has an item without settingKey.`);
      }
      const value = overrides[item.settingKey];
      settings.push(value ? { ...item, settingValue: value } : { ...item });
    }
  }

  if (settings.length === 0) {
    throw new SetupError('SETTINGS_MISSING', 'No default settings found to seed.');
  }
  return settings;
}

// MongoDB-level lock so two instances (App Platform may run several) cannot install at once.
async function acquireLock() {
  const locks = mongoose.connection.collection(LOCK_COLLECTION);
  const attempt = () => locks.insertOne({ _id: 'install', createdAt: new Date() });

  try {
    await attempt();
  } catch (error: unknown) {
    const err = error as { code?: number };
    if (err?.code !== 11000) throw error;
    const stale = await locks.deleteOne({
      _id: 'install',
      createdAt: { $lt: new Date(Date.now() - LOCK_TTL_MS) },
    });
    if (!stale.deletedCount) {
      throw new SetupError('IN_PROGRESS', 'Setup is already running.');
    }
    await attempt().catch((retryError: unknown) => {
      const retryErr = retryError as { code?: number };
      if (retryErr?.code === 11000) throw new SetupError('IN_PROGRESS', 'Setup is already running.');
      throw retryError;
    });
  }
  return () => locks.deleteOne({ _id: 'install' }).catch(() => {});
}

/**
 * Creates the owner account and default settings. Everything is stored in MongoDB only,
 * so it survives redeploys on platforms with an ephemeral filesystem.
 */
interface InstallInput {
  name: string;
  email: string;
  password: string;
  language?: string;
  timezone?: string;
  country?: string;
  companyName?: string;
  currency?: string;
  surname?: string;
}

async function install(
  { name, email, password, language = 'en_us', timezone, country, companyName, currency, surname }: InstallInput,
  { settingsDir = SETTINGS_DIR }: { settingsDir?: string } = {}
) {
  // Ids are assigned up front so a partially inserted batch can still be rolled back.
  const settingData = loadDefaultSettings(
    {
      idurar_app_email: email,
      idurar_app_company_email: email,
      idurar_app_timezone: timezone || undefined,
      idurar_app_country: country || undefined,
      idurar_app_language: language || 'en_us',
      company_name: companyName || undefined,
      default_currency_code: currency || undefined,
    },
    settingsDir
  ).map((setting) => ({ ...setting, _id: new mongoose.Types.ObjectId() }));
  const settingIds = settingData.map((setting) => setting._id);

  const release = await acquireLock();
  const created: {
    admin: { _id: string } | null;
    password: { _id: string } | null;
  } = { admin: null, password: null };

  try {
    if (await isInstalled()) {
      throw new SetupError('ALREADY_INSTALLED', 'Application is already installed.');
    }

    const salt = uniqueId();
    const hash = new AdminPassword().generateHash(salt, password);

    created.admin = await new Admin({ email, name, surname, enabled: true, role: 'owner' }).save();
    created.password = await new AdminPassword({
      password: hash,
      emailVerified: true,
      salt,
      user: created.admin!._id,
    }).save();
    const settings = await Setting.insertMany(settingData);

    return { adminId: created.admin!._id, settingsCount: settings.length };
  } catch (error: unknown) {
    // Undo partial writes (including a half-inserted settings batch) so a retry starts from a clean database.
    await Promise.allSettled([
      Setting.deleteMany({ _id: { $in: settingIds } }),
      created.password && AdminPassword.deleteOne({ _id: created.password._id }),
      created.admin && Admin.deleteOne({ _id: created.admin!._id }),
    ]);
    throw error;
  } finally {
    await release();
  }
}

module.exports = { install, isInstalled, loadDefaultSettings, SetupError };

export {};
