import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import { backendDir, require } from './load-source.mjs';

const helpers = require(resolve(backendDir, 'src/helpers.ts'));
const currencyUtils = require(resolve(backendDir, 'src/utils/currency.ts'));

test('server-side money math is unchanged', () => {
  assert.equal(helpers.calculate.add(1, 2), 3);
  assert.equal(helpers.calculate.sub(5, 2), 3);
  assert.equal(helpers.calculate.multiply(3, 4), 12);
  assert.equal(helpers.calculate.divide(10, 4), 2.5);
});

test('currency validation is unchanged', () => {
  assert.equal(currencyUtils.checkCurrency('USD'), true);
  assert.equal(currencyUtils.checkCurrency('ZZZ'), false);
});
