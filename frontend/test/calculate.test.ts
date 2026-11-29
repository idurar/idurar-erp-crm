import { describe, expect, it } from 'vitest';

import calculate from '../src/utils/calculate';

describe('calculate (money math boundary)', () => {
  it('adds and subtracts without floating-point drift', () => {
    expect(calculate.add('0.1', '0.2')).toBe(0.3);
    expect(calculate.sub('1', '0.9')).toBe(0.1);
  });

  it('multiplies and divides prices', () => {
    expect(calculate.multiply(12.5, 2)).toBe(25);
    expect(calculate.divide(25, 2)).toBe(12.5);
  });
});
