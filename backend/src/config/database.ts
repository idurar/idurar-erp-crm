const mongoose = require('mongoose');

import type { Request, Response, NextFunction } from 'express';

const MONGO_URI_PATTERN = /^mongodb(\+srv)?:\/\//;

let activeConnectionPromise: Promise<unknown> | null = null;
let lastConnectionError: unknown = null;

// DATABASE must always come from the environment (.env or server env). It is
// never accepted from the setup wizard and never stored in the database.
const getDatabaseUrl = () => String(process.env.DATABASE || '').trim();
const isConfiguredByEnv = () => Boolean(String(process.env.DATABASE || '').trim());
const isConfigured = isConfiguredByEnv;
const isConnected = () => mongoose.connection.readyState === 1;
const getLastConnectionError = () => lastConnectionError;

const isValidDatabaseUrl = (uri: string | undefined) => MONGO_URI_PATTERN.test(String(uri || '').trim());

// Hides the password in mongodb+srv://user:PASS@host/db so the URL is safe to log or return.
const maskDatabaseUrl = (uri: string | undefined) =>
  String(uri || '')
    .trim()
    .replace(/:\/\/([^:/@]+):([^@/]+)@/, '://$1:****@');

async function connectDatabase(override: string | undefined) {
  const uri = String(override || getDatabaseUrl()).trim();
  if (!uri) {
    lastConnectionError = new Error('DATABASE environment variable is missing. Add it to backend/.env or the server environment.');
    throw lastConnectionError;
  }
  if (!isValidDatabaseUrl(uri)) {
    lastConnectionError = new Error('Invalid DATABASE. Use mongodb:// or mongodb+srv://.');
    throw lastConnectionError;
  }
  if (isConnected()) {
    lastConnectionError = null;
    return mongoose.connection;
  }

  if (!activeConnectionPromise) {
    activeConnectionPromise = mongoose
      .connect(uri, { serverSelectionTimeoutMS: 10000 })
      .then(() => {
        lastConnectionError = null;
      })
      .catch((error: unknown) => {
        lastConnectionError = error;
        throw error;
      })
      .finally(() => {
        activeConnectionPromise = null;
      });
  }
  await activeConnectionPromise;
  return mongoose.connection;
}

const requireDatabase = (req: Request, res: Response, next: NextFunction) => {
  if (isConnected()) return next();
  const configured = isConfigured();
  return res.status(503).json({
    success: false,
    result: null,
    message: configured
      ? 'Database is not connected yet. Please retry shortly.'
      : 'DATABASE environment variable is not set. Add it to backend/.env or the server environment.',
    setupRequired: !configured,
    connected: false,
    configured,
  });
};

module.exports = {
  isConfigured,
  isConfiguredByEnv,
  isValidDatabaseUrl,
  maskDatabaseUrl,
  isConnected,
  getLastConnectionError,
  connectDatabase,
  requireDatabase,
};

export {};
