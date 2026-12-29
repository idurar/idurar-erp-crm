// Real MongoDB for the setup tests: a throwaway mongod (mongodb-memory-server) that the
// real Mongoose models and the real installer talk to. Set MONGOMS_SYSTEM_BINARY to use a
// locally installed mongod instead of downloading one on the first run.
import { globSync } from 'glob';
import { resolve } from 'node:path';
import { backendDir, require } from '../../load-source.mjs';

const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');

const FAILPOINT_ERROR_CODE = 2;
const DEFAULT_DB_NAME = 'idurar_setup_test';

const loadModel = (relativePath) => require(resolve(backendDir, relativePath));

const startMongo = async ({ failpoints = false } = {}) => {
  const server = await MongoMemoryServer.create({
    instance: { args: failpoints ? ['--setParameter', 'enableTestCommands=1'] : [] },
  });
  return {
    uri: (dbName = DEFAULT_DB_NAME) => `${server.getUri()}${dbName}`,
    stop: () => server.stop(),
  };
};

// Same discovery the server performs at boot, so the whole app can be required afterwards.
const registerAllModels = () => {
  const files = globSync('src/models/{appModels,coreModels}/*.ts', { cwd: backendDir, absolute: true });
  files.forEach((file) => require(file));
};

const coreModels = () => ({
  Admin: loadModel('src/models/coreModels/Admin.ts'),
  AdminPassword: loadModel('src/models/coreModels/AdminPassword.ts'),
  Setting: loadModel('src/models/coreModels/Setting.ts'),
});

const lockCollection = () => mongoose.connection.collection('setup_lock');

const connect = async (uri) => {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  // Build the real indexes (e.g. the unique AdminPassword.user) before any test writes.
  await Promise.all(Object.values(coreModels()).map((Model) => Model.init()));
};

const disconnect = () => mongoose.disconnect();

const resetDatabase = async () => {
  const { Admin, AdminPassword, Setting } = coreModels();
  await Promise.all([
    Admin.deleteMany({}),
    AdminPassword.deleteMany({}),
    Setting.deleteMany({}),
    lockCollection().deleteMany({}),
  ]);
};

// Makes the next matching write fail inside mongod itself (needs startMongo({ failpoints: true })).
const failNextWrite = async ({ collection, command = 'insert', times = 1 }) => {
  const namespace = `${mongoose.connection.db.databaseName}.${collection}`;
  await mongoose.connection.db.admin().command({
    configureFailPoint: 'failCommand',
    mode: { times },
    data: { failCommands: [command], errorCode: FAILPOINT_ERROR_CODE, namespace },
  });
};

const clearFailpoints = () =>
  mongoose.connection.db.admin().command({ configureFailPoint: 'failCommand', mode: 'off' });

export {
  startMongo,
  registerAllModels,
  coreModels,
  lockCollection,
  connect,
  disconnect,
  resetDatabase,
  failNextWrite,
  clearFailpoints,
  loadModel,
};
