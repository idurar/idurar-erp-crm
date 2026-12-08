import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { backendDir } from '../../load-source.mjs';

const tsxBin = resolve(backendDir, 'node_modules/.bin/tsx');

// Environment that never inherits a real DATABASE/credentials from the developer's shell
// or from backend/.env(.local): dotenv does not overwrite variables that are already set,
// so an explicit empty string is the reliable way to say "not configured".
const cleanEnv = (overrides = {}) => ({
  ...process.env,
  DATABASE: '',
  SETUP_ADMIN_EMAIL: '',
  SETUP_ADMIN_PASSWORD: '',
  JWT_SECRET: 'test-secret',
  ...overrides,
});

// Runs `npm run setup` / `npm run reset` exactly as the owner would (tsx on the real script).
const runScript = (script, env = {}) =>
  new Promise((done, fail) => {
    const child = spawn(tsxBin, [resolve(backendDir, 'src/setup', script)], {
      cwd: backendDir,
      env: cleanEnv(env),
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('error', fail);
    child.on('close', (code) => done({ code, stdout, stderr }));
  });

export { runScript };
