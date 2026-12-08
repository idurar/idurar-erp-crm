import { resolve } from 'node:path';
import { backendDir, require } from '../../load-source.mjs';
import { registerAllModels } from './mongo.mjs';

// Boots the real Express app (all routers, middlewares, controllers) on a random port,
// exactly as server.ts does, and gives the tests a tiny JSON client.
const startApp = async () => {
  registerAllModels();
  const app = require(resolve(backendDir, 'src/app.ts'));
  const server = await new Promise((done) => {
    const listening = app.listen(0, '127.0.0.1', () => done(listening));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const request = async (method, path, { body, token } = {}) => {
    const response = await fetch(baseUrl + path, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await response.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // non-JSON body: tests can inspect `text`
    }
    return { status: response.status, body: json, text };
  };

  const close = () =>
    new Promise((done) => {
      server.close(done);
      server.closeAllConnections();
    });

  return { request, close };
};

const validWizardPayload = (overrides = {}) => ({
  name: 'Jane Owner',
  email: 'jane@example.com',
  password: 'Secret123',
  confirmPassword: 'Secret123',
  companyName: 'Acme Ltd',
  country: 'France',
  timezone: 'Europe/Paris',
  language: 'en_us',
  currency: 'EUR',
  ...overrides,
});

export { startApp, validWizardPayload };
