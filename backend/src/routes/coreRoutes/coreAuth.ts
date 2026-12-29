import express from 'express';

const router = express.Router();

const { catchErrors } = require('@/handlers/errorHandlers');
const adminAuth = require('@/controllers/coreControllers/adminAuth');
const setup = require('@/controllers/coreControllers/setup');
const { requireDatabase } = require('@/config/database');

const rateLimit = require('express-rate-limit');

const setupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    result: null,
    message: 'Too many requests, please try again later.',
  },
});

router.route('/setup/status').get(catchErrors(setup.setupStatus));
router.route('/setup').post(catchErrors(setup.runSetup));

router.use(requireDatabase);

router.route('/login').post(catchErrors(adminAuth.login));

router.route('/forgetpassword').post(passwordResetLimiter, catchErrors(adminAuth.forgetPassword));
router.route('/resetpassword').post(passwordResetLimiter, catchErrors(adminAuth.resetPassword));

router.route('/logout').post(adminAuth.isValidAuthToken, catchErrors(adminAuth.logout));

module.exports = router;

export {};