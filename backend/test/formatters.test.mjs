import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import { backendDir, require } from './load-source.mjs';

const settings = {
  currency_symbol: '$',
  currency_position: 'before',
  decimal_sep: '.',
  thousand_sep: ',',
  cent_precision: 2,
  zero_format: true,
  idurar_app_date_format: 'DD/MM/YYYY',
};

const useMoney = require(resolve(backendDir, 'src/settings/useMoney.ts'));
const useDate = require(resolve(backendDir, 'src/settings/useDate.ts'));

test('money formatter output is unchanged', () => {
  const formatter = useMoney({ settings });
  assert.equal(formatter.moneyFormatter({ amount: 1234.5 }), '$ 1,234.50');
  assert.equal(formatter.amountFormatter({ amount: 1234.5 }), '1,234.50');
  // zero_format: true keeps the legacy leading zero for a zero amount.
  assert.equal(formatter.amountFormatter({ amount: 0 }), '00.00');

  const afterSettings = useMoney({ settings: { ...settings, currency_position: 'after', zero_format: false } });
  assert.equal(afterSettings.moneyFormatter({ amount: 1234.5 }), '1,234.50 $');
  assert.equal(afterSettings.amountFormatter({ amount: 0 }), '0.00');
});

test('date formatter returns the configured format', () => {
  assert.equal(useDate({ settings }).dateFormat, 'DD/MM/YYYY');
});
