const Joi = require('joi');
const { install, isInstalled, SetupError } = require('@/setup/installer');
const {
  isConnected,
  isConfigured,
  isConfiguredByEnv,
  isValidDatabaseUrl,
  getLastConnectionError,
  connectDatabase,
} = require('@/config/database');

import type { Request, Response } from 'express';

const appInfo = { name: 'IDURAR', version: '4.1.0' };

const errorFor = (error: unknown) => {
  const err = error as { name?: string; message?: string };
  if (!error) return 'Unknown error.';
  if (err.name === 'MongoServerSelectionError') {
    return 'Cannot connect to MongoDB. Make sure MongoDB is running and your DATABASE url in backend/.env is correct.';
  }
  if (err.message && err.message.includes('ECONNREFUSED')) {
    return 'Connection refused. Make sure MongoDB is running and reachable at the configured DATABASE url.';
  }
  if (err.message && err.message.includes('failed to connect')) {
    return 'Failed to connect to MongoDB. Check your DATABASE url and network.';
  }
  if (err.message && err.message.includes('Invalid DATABASE')) {
    return 'Invalid DATABASE url. Use mongodb:// or mongodb+srv://.';
  }
  return err.message || 'Unexpected error.';
};

const setupStatus = async (req: Request, res: Response) => {
  const configured = isConfigured();

  if (!configured) {
    return res.status(200).json({
      success: true,
      result: {
        installed: false,
        configured: false,
        connected: false,
        needsDatabaseUrl: true,
        connectionError: 'DATABASE environment variable is not set.',
        app: appInfo,
      },
      message: 'MongoDB URL required',
    });
  }

  const lastError = getLastConnectionError();

  if (!isConnected()) {
    // Try to connect once so status reflects reality.
    try {
      await connectDatabase();
    } catch (error: unknown) {
      return res.status(503).json({
        success: false,
        result: {
          installed: false,
          configured: true,
          connected: false,
          needsDatabaseUrl: false,
          connectionError: errorFor(error),
          databaseUrl: getDatabaseUrlSafe(),
          app: appInfo,
        },
        message: 'Cannot connect to MongoDB',
      });
    }
  }

  const installed = await isInstalled();
  return res.status(200).json({
    success: true,
    result: {
      installed,
      configured: true,
      connected: isConnected(),
      needsDatabaseUrl: false,
      connectionError: null,
      app: appInfo,
    },
    message: 'Setup status',
  });
};

const getDatabaseUrlSafe = () => {
  const url = String(process.env.DATABASE || '').trim();
  if (!url) return '';
  // Mask credentials in logs/responses: mongodb+srv://user:PASS@host/db
  return url.replace(/:\/\/([^:]+):([^@]+)@/, '://$1:****@');
};

const schema = Joi.object({
  name: Joi.string().trim().min(1).max(120).required().messages({
    'string.empty': 'Full name is required.',
    'any.required': 'Full name is required.',
  }),
  email: Joi.string().email({ tlds: { allow: true } }).lowercase().trim().required().messages({
    'string.email': 'Please enter a valid email address.',
    'any.required': 'Email is required.',
  }),
  password: Joi.string()
    .min(8)
    .max(128)
    .pattern(/[a-z]/, 'lowercase')
    .pattern(/[0-9]/, 'number')
    .required()
    .messages({
      'string.pattern.name': 'Password must contain at least one {#name} character.',
      'string.min': 'Password must be at least 8 characters.',
      'any.required': 'Password is required.',
    }),
  confirmPassword: Joi.string().valid(Joi.ref('password')).required().messages({
    'any.only': 'Passwords do not match.',
    'any.required': 'Please confirm your password.',
  }),
  companyName: Joi.string().trim().max(160).allow(''),
  country: Joi.string().trim().max(80).allow(''),
  timezone: Joi.string().trim().max(80).allow(''),
  language: Joi.string().trim().max(20).allow(''),
  currency: Joi.string().trim().max(10).allow(''),
});

const statusByCode: Record<string, number> = { ALREADY_INSTALLED: 409, IN_PROGRESS: 409 };

const runSetup = async (req: Request, res: Response) => {
  const { error, value } = schema.validate(req.body, { abortEarly: false, stripUnknown: true });
  if (error) {
    return res.status(400).json({
      success: false,
      result: null,
      message: 'Invalid setup data.',
      errorMessage: error.details.map((d: { message: string }) => d.message).join('; '),
    });
  }

  const installData = value;

  if (!isConfigured()) {
    return res.status(503).json({
      success: false,
      result: null,
      configured: false,
      message:
        'DATABASE environment variable is not set. Add it to backend/.env or the server environment, then restart the server.',
    });
  }

  // Validate DATABASE url format before attempting to connect.
  const databaseUrl = String(process.env.DATABASE || '').trim();
  if (!isValidDatabaseUrl(databaseUrl)) {
    return res.status(503).json({
      success: false,
      result: null,
      configured: true,
      message: 'Invalid DATABASE url. Use mongodb:// or mongodb+srv:// (e.g. mongodb://localhost:27017/idurar).',
    });
  }

  if (!isConnected()) {
    try {
      await connectDatabase();
    } catch (dbError: unknown) {
      return res.status(503).json({
        success: false,
        result: null,
        configured: true,
        connected: false,
        connectionError: errorFor(dbError),
        message: 'Cannot connect to MongoDB. Make sure MongoDB is running and your DATABASE url is correct.',
      });
    }
  }

  try {
    await install(installData);
    return res.status(200).json({
      success: true,
      result: {
        installed: true,
        configured: true,
        connected: true,
        warnings: [],
      },
      message: 'Successfully IDURAR App Setup',
    });
  } catch (err: unknown) {
    const setupErr = err as { code?: string; message?: string };
    if (err instanceof SetupError) {
      return res.status(statusByCode[setupErr.code ?? ''] || 500).json({
        success: false,
        result: null,
        message: setupErr.message,
      });
    }
    return res.status(500).json({
      success: false,
      result: null,
      message: setupErr.message || 'Unexpected setup error.',
      controller: 'runSetup',
    });
  }
};

module.exports = { setupStatus, runSetup };

export {};
