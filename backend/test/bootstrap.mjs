/* ------------------------------------------------------------------ */
/* Shared test bootstrap for setup tests                              */
/*                                                                    */
/* Loads tsx (so .ts sources can be required), activates the in-memory */
/* Mongoose mock, then requires the setup installer. Every setup test */
/* file imports from here instead of repeating the mock + require.    */
/* ------------------------------------------------------------------ */

import { readFileSync } from 'node:fs';
import { globSync } from 'glob';
import { resolve } from 'node:path';
import { backendDir, require } from './load-source.mjs';
import { mockMongoose } from './mongoose-mock.mjs';

const installerPath = resolve(backendDir, 'src/setup/installer.ts');
const settingsDir = resolve(backendDir, 'src/setup/defaultSettings');

/* Require installer AFTER Module._load interception is active so the
   core models (Admin, AdminPassword, Setting) bind to the mock.      */
const { install, isInstalled, SetupError } = require(installerPath);

/* Schema methods are captured when installer.ts requires the model
   files (mongoose.model(name, schema)), so the cached models are now
   schema-aware. Grab references for the tests.                       */
const mockModels = {
  Admin: mockMongoose.model('Admin'),
  AdminPassword: mockMongoose.model('AdminPassword'),
  Setting: mockMongoose.model('Setting'),
};

const expectedSettingsCount = () =>
  globSync('**/*.json', { cwd: settingsDir, absolute: true }).reduce(
    (total, file) => total + JSON.parse(readFileSync(file, 'utf8')).length,
    0
  );

const resetModels = async () => {
  await mockModels.Admin.clear();
  await mockModels.AdminPassword.clear();
  await mockModels.Setting.clear();
};

const baseInput = {
  name: 'Owner',
  surname: 'One',
  email: 'owner@example.com',
  password: 'secret123',
};

export {
  installerPath,
  mockMongoose,
  mockModels,
  install,
  isInstalled,
  SetupError,
  resetModels,
  baseInput,
  expectedSettingsCount,
};
