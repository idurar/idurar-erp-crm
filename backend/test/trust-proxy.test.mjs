import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import { backendDir, require } from './load-source.mjs';

const express = require('express');
const { createTrustProxySetting } = require(resolve(backendDir, 'src/config/trustProxy.ts'));

const readClientIp = async (trustProxy) => {
  const app = express();
  app.set('trust proxy', trustProxy);
  app.get('/', (req, res) => res.json({ ip: req.ip }));

  const server = app.listen(0);
  await new Promise((resolveListening) => server.once('listening', resolveListening));

  try {
    const { port } = server.address();
    const response = await fetch(`http://127.0.0.1:${port}/`, {
      headers: { 'x-forwarded-for': '203.0.113.9' },
    });
    return (await response.json()).ip;
  } finally {
    await new Promise((resolveClosed) => server.close(resolveClosed));
  }
};

test('defaults to trusting a loopback reverse proxy for the client IP', async () => {
  const setting = createTrustProxySetting(undefined);
  assert.equal(setting, 'loopback');
  assert.equal(await readClientIp(setting), '203.0.113.9');
});

test('TRUST_PROXY=0 ignores forwarded client addresses', async () => {
  const setting = createTrustProxySetting('0');
  assert.equal(setting, 0);

  const clientIp = await readClientIp(setting);
  assert.ok(
    ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(clientIp),
    `unexpected client ip ${clientIp}`
  );
});

test('parses hop counts, booleans, and trusted address chains', () => {
  assert.equal(createTrustProxySetting('1'), 1);
  assert.equal(createTrustProxySetting(' 2 '), 2);
  assert.equal(createTrustProxySetting('false'), false);
  assert.equal(createTrustProxySetting('true'), true);
  assert.equal(createTrustProxySetting('127.0.0.1,10.0.0.0/8'), '127.0.0.1,10.0.0.0/8');
});
