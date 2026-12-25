import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const loadConfig = () => import('../src/config/serverApiConfig');

describe('serverApiConfig', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('targets the local API and download host by default', async () => {
    const config = await loadConfig();

    expect(config.API_BASE_URL).toBe('http://localhost:8888/api/');
    expect(config.DOWNLOAD_BASE_URL).toBe('http://localhost:8888/download/');
    expect(config.ACCESS_TOKEN_NAME).toBe('x-auth-token');
  });

  it('uses VITE_BACKEND_SERVER in remote dev mode', async () => {
    vi.stubEnv('VITE_DEV_REMOTE', 'remote');
    vi.stubEnv('VITE_BACKEND_SERVER', 'https://api.example.com/');
    vi.resetModules();

    const config = await loadConfig();

    expect(config.API_BASE_URL).toBe('https://api.example.com/api/');
    expect(config.DOWNLOAD_BASE_URL).toBe('https://api.example.com/download/');
  });

  it('uses the full address of the page when VITE_BACKEND_SERVER is "/"', async () => {
    vi.stubGlobal('location', { origin: 'https://erp.example.com' });
    vi.stubEnv('VITE_DEV_REMOTE', 'remote');
    vi.stubEnv('VITE_BACKEND_SERVER', '/');
    vi.resetModules();

    const config = await loadConfig();

    expect(config.API_BASE_URL).toBe('https://erp.example.com/api/');
  });
});
