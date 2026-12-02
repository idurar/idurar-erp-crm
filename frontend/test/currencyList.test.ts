import { describe, expect, it } from 'vitest';

import { currencyOptions } from '../src/utils/currencyList';

describe('currencyOptions', () => {
  it('exposes the seeded currencies as value/label options', () => {
    const options = currencyOptions();

    expect(Array.isArray(options)).toBe(true);
    expect(options[0]).toEqual({ value: 'USD', label: '🇺🇸 USD' });
    expect(options).toContainEqual({ value: 'EUR', label: '🇪🇺 EUR' });
  });
});
