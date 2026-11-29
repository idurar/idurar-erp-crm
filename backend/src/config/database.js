const mongoose = require('mongoose');

const MONGO_URI_PATTERN = /^mongodb(\+srv)?:\/\//;

let activeConnectionPromise = null;
let runtimeUrl = '';

// DATABASE should come from the environment. App Platform wipes the local
// filesystem on every deploy, so a URL entered in the setup wizard is kept in
// memory only and must be copied into the DATABASE env var.
const getDatabaseUrl = () => String(process.env.DATABASE || runtimeUrl || '').trim();
const isConfiguredByEnv = () => Boolean(String(process.env.DATABASE || '').trim());
const isConfigured = () => Boolean(getDatabaseUrl());
const isConnected = () => mongoose.connection.readyState === 1;

const isValidDatabaseUrl = (uri) => MONGO_URI_PATTERN.test(String(uri || '').trim());

async function connectDatabase(override) {
  const uri = String(override || getDatabaseUrl()).trim();
  if (!uri) throw new Error('DATABASE environment variable is missing.');
  if (!isValidDatabaseUrl(uri)) {
    throw new Error('Invalid DATABASE. Use mongodb:// or mongodb+srv://.');
  }
  if (isConnected()) return mongoose.connection;

  if (!activeConnectionPromise) {
    activeConnectionPromise = mongoose
      .connect(uri, { serverSelectionTimeoutMS: 10000 })
      .then(() => {
        runtimeUrl = uri;
      })
      .finally(() => {
        activeConnectionPromise = null;
      });
  }
  await activeConnectionPromise;
  return mongoose.connection;
}

const requireDatabase = (req, res, next) => {
  if (isConnected()) return next();
  const configured = isConfigured();
  return res.status(503).json({
    success: false,
    result: null,
    message: configured
      ? 'Database is not connected yet. Please retry shortly.'
      : 'DATABASE environment variable is not set.',
    setupRequired: !configured,
  });
};

module.exports = {
  isConfigured,
  isConfiguredByEnv,
  isValidDatabaseUrl,
  isConnected,
  connectDatabase,
  requireDatabase,
};
