type TrustProxySetting = boolean | number | string;

const DEFAULT_TRUST_PROXY = 'loopback';

const parseTrustProxy = (value: string | undefined): TrustProxySetting => {
  const trimmed = value?.trim();

  if (!trimmed) return DEFAULT_TRUST_PROXY;
  if (/^\d+$/.test(trimmed)) return Number.parseInt(trimmed, 10);
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;

  return trimmed;
};

const createTrustProxySetting = (
  value: string | undefined = process.env.TRUST_PROXY
): TrustProxySetting => parseTrustProxy(value);

export { createTrustProxySetting, parseTrustProxy };
