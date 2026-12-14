import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import { backendDir, require } from './load-source.mjs';

const express = require('express');
const controllerCalls = { forgetPassword: 0, resetPassword: 0 };
const respondNoContent = (name) => (_req, res) => {
  controllerCalls[name] += 1;
  return res.sendStatus(204);
};

const replaceModule = (relativePath, exports) => {
  const modulePath = require.resolve(resolve(backendDir, relativePath));
  require.cache[modulePath] = {
    id: modulePath,
    filename: modulePath,
    loaded: true,
    exports,
  };
};

replaceModule('src/controllers/coreControllers/adminAuth/index.ts', {
  login: respondNoContent('login'),
  forgetPassword: respondNoContent('forgetPassword'),
  resetPassword: respondNoContent('resetPassword'),
  logout: respondNoContent('logout'),
  isValidAuthToken: (_req, _res, next) => next(),
});
replaceModule('src/controllers/coreControllers/setup.ts', {
  setupStatus: respondNoContent('setupStatus'),
  runSetup: respondNoContent('runSetup'),
});
replaceModule('src/config/database.ts', {
  requireDatabase: (_req, _res, next) => next(),
});

const authRouter = require(resolve(backendDir, 'src/routes/coreRoutes/coreAuth.ts'));

test('forgot-password and reset-password share a 20 requests per 15 minute IP limit', async () => {
  controllerCalls.forgetPassword = 0;
  controllerCalls.resetPassword = 0;

  const app = express();
  app.use('/api', authRouter);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolveListening) => server.once('listening', resolveListening));

  try {
    const { port } = server.address();
    for (let requestNumber = 0; requestNumber < 20; requestNumber += 1) {
      const response = await fetch(`http://127.0.0.1:${port}/api/forgetpassword`, {
        method: 'POST',
      });
      assert.equal(response.status, 204);
    }

    const limitedResponse = await fetch(`http://127.0.0.1:${port}/api/resetpassword`, {
      method: 'POST',
    });

    assert.equal(limitedResponse.status, 429);
    assert.equal(controllerCalls.forgetPassword, 20);
    assert.equal(controllerCalls.resetPassword, 0);
  } finally {
    await new Promise((resolveClosed) => server.close(resolveClosed));
  }
});
