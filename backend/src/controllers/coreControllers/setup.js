const Joi = require('joi');
const { install, isInstalled, SetupError } = require('@/setup/installer');
const {
  isConnected,
  isConfigured,
  isConfiguredByEnv,
  isValidDatabaseUrl,
  connectDatabase,
} = require('@/config/database');

const appInfo = { name: 'IDURAR', version: '4.1.0' };

const setupStatus = async (req, res) => {
  if (!isConfigured()) {
    return res.status(200).json({
      success: true,
      result: {
        installed: false,
        configured: false,
        needsDatabaseUrl: true,
        connected: false,
        app: appInfo,
      },
      message: 'MongoDB URL required',
    });
  }

  if (!isConnected()) {
    try {
      await connectDatabase();
    } catch (error) {
      return res.status(503).json({
        success: false,
        result: { installed: false, configured: true, connected: false, app: appInfo },
        message: `Cannot connect to MongoDB: ${error.message}`,
      });
    }
  }

  const installed = await isInstalled();
  return res.status(200).json({
    success: true,
    result: { installed, configured: true, connected: true, app: appInfo },
    message: 'Setup status',
  });
};

const schema = Joi.object({
  name: Joi.string().trim().min(1).max(120).required(),
  email: Joi.string().email({ tlds: { allow: true } }).lowercase().trim().required(),
  password: Joi.string()
    .min(8)
    .max(128)
    .pattern(/[a-z]/, 'lowercase')
    .pattern(/[0-9]/, 'number')
    .required()
    .messages({
      'string.pattern.name': 'Password must contain at least one {#name} character.',
      'string.min': 'Password must be at least 8 characters.',
    }),
  confirmPassword: Joi.string().valid(Joi.ref('password')).required().messages({
    'any.only': 'Passwords do not match.',
  }),
  companyName: Joi.string().trim().max(160).allow(''),
  country: Joi.string().trim().max(80).allow(''),
  timezone: Joi.string().trim().max(80).allow(''),
  language: Joi.string().trim().max(20).allow(''),
  currency: Joi.string().trim().max(10).allow(''),
  databaseUrl: Joi.string().trim().allow(''),
});

const statusByCode = { ALREADY_INSTALLED: 409, IN_PROGRESS: 409 };

const runSetup = async (req, res) => {
  const { error, value } = schema.validate(req.body, { abortEarly: false, stripUnknown: true });
  if (error) {
    return res.status(400).json({
      success: false,
      result: null,
      message: 'Invalid setup data.',
      errorMessage: error.details.map((d) => d.message).join('; '),
    });
  }

  const { databaseUrl, ...installData } = value;
  // An env DATABASE always wins; the wizard URL is only for servers without one.
  const urlToUse = isConfiguredByEnv() ? '' : databaseUrl;

  if (!isConfigured() && !urlToUse) {
    return res.status(400).json({
      success: false,
      result: null,
      message: 'MongoDB URL is required.',
    });
  }
  if (urlToUse && !isValidDatabaseUrl(urlToUse)) {
    return res.status(400).json({
      success: false,
      result: null,
      message: 'Invalid MongoDB URL. Use mongodb:// or mongodb+srv://.',
    });
  }

  if (!isConnected()) {
    try {
      await connectDatabase(urlToUse);
    } catch (dbError) {
      return res.status(503).json({
        success: false,
        result: null,
        message: `Cannot connect to MongoDB: ${dbError.message}`,
      });
    }
  }

  try {
    await install(installData);
    return res.status(200).json({
      success: true,
      result: {
        installed: true,
        warnings: isConfiguredByEnv()
          ? []
          : ['Set the DATABASE environment variable, or the app cannot reconnect after a restart.'],
      },
      message: 'Successfully IDURAR App Setup',
    });
  } catch (err) {
    if (err instanceof SetupError) {
      return res.status(statusByCode[err.code] || 500).json({
        success: false,
        result: null,
        message: err.message,
      });
    }
    return res.status(500).json({
      success: false,
      result: null,
      message: err.message || 'Unexpected setup error.',
      controller: 'runSetup',
    });
  }
};

module.exports = { setupStatus, runSetup };
