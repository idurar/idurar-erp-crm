import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test, { after, afterEach, before } from 'node:test';
import { backendDir, require } from './load-source.mjs';
import { connect, disconnect, registerAllModels, startMongo } from './setup/helpers/mongo.mjs';

// The figures on the start page, computed by the real controller from invoices in a real MongoDB.
const mongoose = require('mongoose');

const DAY = 24 * 60 * 60 * 1000;
const PAST = new Date(Date.now() - 10 * DAY);
const FUTURE = new Date(Date.now() + 10 * DAY);

let mongo;
let Invoice;
let dashboard;
let nextNumber = 1;

before(async () => {
  mongo = await startMongo();
  registerAllModels();
  await connect(mongo.uri('idurar_dashboard_test'));
  Invoice = mongoose.model('Invoice');
  dashboard = require(resolve(backendDir, 'src/controllers/coreControllers/dashboardController/index.ts'));
});
after(async () => {
  await disconnect();
  await mongo.stop();
});
afterEach(() => Invoice.deleteMany({}));

const addInvoice = ({ status, total, credit = 0, paymentStatus = 'unpaid', expiredDate = FUTURE }) =>
  Invoice.create({
    createdBy: new mongoose.Types.ObjectId(),
    isGuest: true,
    number: nextNumber++,
    year: 2026,
    date: new Date(),
    expiredDate,
    currency: 'USD',
    items: [{ product: new mongoose.Types.ObjectId(), itemName: 'Work', quantity: 1, price: total, total }],
    total,
    credit,
    paymentStatus,
    status,
  });

const call = async (method) => {
  const res = {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  await dashboard[method]({ query: {} }, res);
  assert.equal(res.statusCode, 200, res.body?.message);
  return res.body.result;
};

// Sent: 1,000 with 400 paid, not due yet. Draft: 5,000. Cancelled: 2,000, past its due date.
const addExample = async () => {
  await addInvoice({ status: 'sent', total: 1000, credit: 400, paymentStatus: 'partially' });
  await addInvoice({ status: 'draft', total: 5000 });
  await addInvoice({ status: 'cancelled', total: 2000, expiredDate: PAST });
};

test('outstanding leaves out draft and cancelled invoices', async () => {
  await addExample();
  const { outstanding } = await call('getOverview');
  assert.deepEqual(outstanding, { amount: 600, count: 1 });
});

test('overdue leaves out a cancelled invoice past its due date', async () => {
  await addExample();
  const { overdue } = await call('getOverview');
  assert.deepEqual(overdue, { amount: 0, count: 0 });
});

for (const status of ['draft', 'cancelled', 'refunded']) {
  test(`a ${status} invoice is neither outstanding nor overdue`, async () => {
    await addInvoice({ status, total: 300, credit: 100, paymentStatus: 'partially', expiredDate: PAST });
    const { outstanding, overdue } = await call('getOverview');
    assert.deepEqual(outstanding, { amount: 0, count: 0 });
    assert.deepEqual(overdue, { amount: 0, count: 0 });
  });
}

test('sent, pending and on hold invoices stay outstanding, and overdue once past due', async () => {
  await addInvoice({ status: 'sent', total: 100, expiredDate: PAST });
  await addInvoice({ status: 'pending', total: 20, expiredDate: PAST });
  await addInvoice({ status: 'on hold', total: 3, expiredDate: PAST });
  await addInvoice({ status: 'sent', total: 4000 });
  await addInvoice({ status: 'sent', total: 50000, credit: 50000, paymentStatus: 'paid', expiredDate: PAST });
  const { outstanding, overdue } = await call('getOverview');
  assert.deepEqual(outstanding, { amount: 4123, count: 4 });
  assert.deepEqual(overdue, { amount: 123, count: 3 });
});

test('revenue figures keep leaving out the same invoices', async () => {
  await addExample();
  await addInvoice({ status: 'refunded', total: 70 });
  const { revenue, invoices } = await call('getOverview');
  assert.deepEqual([revenue.thisWeek, revenue.thisMonth, revenue.thisYear], [1000, 1000, 1000]);
  assert.deepEqual(invoices, { thisMonth: 1, thisWeek: 1 });
  assert.equal((await call('getRevenueChart')).data.at(-1), 1000);
  assert.deepEqual((await call('getTopProducts')).map((p) => p.totalRevenue), [1000]);
  assert.deepEqual((await call('getTopCustomers')).map((c) => c.totalSpent), [1000]);
});

test('no invoices give 0 over 0', async () => {
  const { outstanding, overdue } = await call('getOverview');
  assert.deepEqual(outstanding, { amount: 0, count: 0 });
  assert.deepEqual(overdue, { amount: 0, count: 0 });
});
