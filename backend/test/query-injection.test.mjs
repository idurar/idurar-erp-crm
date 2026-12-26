import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { startApp, validWizardPayload } from './setup/helpers/app.mjs';
import { disconnect, startMongo } from './setup/helpers/mongo.mjs';
import { require } from './load-source.mjs';

// Query-string handling of the list/search/filter/summary endpoints, over HTTP against the
// real Express app and a real MongoDB (issue #1557).
const mongoose = require('mongoose');

let mongo;
let app;
let token;
let client;
let product;

const get = (path, params = {}) =>
  app.request('GET', `/api/${path}?${new URLSearchParams(params)}`, { token });

const names = (body) => body.result.map((doc) => doc.name).sort();

before(async () => {
  process.env.JWT_SECRET = 'test-secret';
  mongo = await startMongo();
  process.env.DATABASE = mongo.uri('idurar_query_injection_test');
  app = await startApp();

  const owner = validWizardPayload();
  const setup = await app.request('POST', '/api/setup', { body: owner });
  assert.equal(setup.body.success, true, setup.text);
  const login = await app.request('POST', '/api/login', {
    body: { email: owner.email, password: owner.password },
  });
  token = login.body.result.token;
  const createdBy = login.body.result._id;

  const model = (name) => mongoose.model(name);
  [client] = await model('Client').create([
    { name: 'Acme (France)', email: 'acme@example.com', phone: '+33 1 23', country: 'FR' },
    { name: 'Beta', email: 'beta@example.com', phone: '555', country: 'US' },
    { name: 'Deleted Ltd', email: 'gone@example.com', country: 'FR', removed: true },
  ]);
  [product] = await model('Product').create([
    { name: 'Cable (2m)', sku: 'CAB-2', price: 5 },
    { name: 'Mouse', sku: 'MOU-1', price: 9 },
  ]);
  await model('Taxes').create([
    { taxName: 'VAT', taxValue: 20 },
    { taxName: 'Reduced', taxValue: 5 },
    { taxName: 'Old', taxValue: 9, removed: true },
  ]);
  await model('InventoryStock').create([
    { product: product._id, type: 'in', quantity: 5, reference: 'PO(1)' },
    { product: product._id, type: 'out', quantity: 1, reference: 'gone', removed: true },
  ]);
  const invoice = (number, extra = {}) => ({
    number,
    year: 2026,
    date: new Date(),
    expiredDate: new Date(),
    client: client._id,
    createdBy,
    currency: 'EUR',
    notes: `note (${number})`,
    items: [{ itemName: 'Cable', quantity: 1, price: number, total: number }],
    ...extra,
  });
  await model('Invoice').create([invoice(1), invoice(2), invoice(3, { removed: true })]);
});

after(async () => {
  await app?.close();
  await disconnect();
  await mongo?.stop();
});

test('regex characters in q are matched literally', async () => {
  const cases = [
    ['client/search', 'name', 'Acme ('],
    ['client/list', 'name', 'Acme ('],
    ['invoice/list', 'notes', 'note (1'],
    ['inventorystock/list', 'product.name', 'Cable ('],
    ['inventorystock/list', 'reference', 'PO('],
    ['inventorystock/search', 'product.name', 'Cable ('],
    ['inventorystock/search', 'reference', 'PO('],
  ];
  for (const [path, fields, q] of cases) {
    const literal = await get(path, { fields, q });
    assert.equal(literal.status, 200, `${path} ${fields}: ${literal.text}`);
    assert.equal(literal.body.result.length, 1, `${path} ${fields}`);

    const wildcard = await get(path, { fields, q: '.*' });
    assert.deepEqual(wildcard.body?.result ?? [], [], `${path} ${fields} must not run a regex`);
  }
});

test('POS lookups match regex characters literally', async () => {
  const posId = String(new mongoose.Types.ObjectId());
  await mongoose.model('POSOrder').collection.insertOne({
    posId: new mongoose.Types.ObjectId(posId),
    removed: false,
    notes: 'no sugar (please)',
    created: new Date(),
  });

  const lookup = await get(`pos/${posId}/customer-lookup`, { q: '+33' });
  assert.equal(lookup.status, 200, lookup.text);
  assert.equal(lookup.body.result.client.name, 'Acme (France)');

  const orders = await get(`pos/${posId}/orders`, { q: 'sugar (' });
  assert.equal(orders.status, 200, orders.text);
  assert.equal(orders.body.result.length, 1);
});

test('filter cannot override the soft-delete guard', async () => {
  const paths = ['client/list', 'client/filter', 'invoice/list', 'invoice/filter', 'inventorystock/list', 'taxes/summary'];
  for (const path of paths) {
    const { status, body } = await get(path, { filter: 'removed', equal: 'true' });
    assert.equal(status, 400, path);
    assert.equal(body.success, false, path);
  }
});

test('filter rejects operators and unknown fields', async () => {
  for (const path of ['client/list', 'client/filter', 'invoice/list', 'inventorystock/list', 'setting/list', 'setting/filter']) {
    for (const filter of ['$where', '$or', '$expr', 'nope', '__proto__', 'constructor', 'name.$ne']) {
      const { status } = await get(path, { filter, equal: 'true' });
      assert.equal(status, 400, `${path} filter=${filter}`);
    }
  }
});

test('repeated query parameters do not crash or widen a query', async () => {
  for (const path of ['client/list', 'client/filter', 'invoice/list', 'inventorystock/list']) {
    const { status } = await app.request('GET', `/api/${path}?filter=_id&equal=a&equal=b`, { token });
    assert.equal(status, 400, path);
  }
  const { status } = await app.request('GET', '/api/invoice/list?fields=notes&fields=content&q=note', { token });
  assert.equal(status, 200);
});

test('searching only fields that cannot be searched finds nothing', async () => {
  for (const path of ['client/list', 'client/search', 'invoice/list', 'invoice/search', 'inventorystock/search']) {
    for (const fields of ['$where', 'removed', 'nope', '__proto__']) {
      const { status, body } = await get(path, { fields, q: 'a' });
      assert.ok(status < 300, `${path} fields=${fields} -> ${status}`);
      assert.deepEqual(body?.result ?? [], [], `${path} fields=${fields}`);
    }
  }
});

test('invalid sort parameters fall back to the default order', async () => {
  for (const path of ['client/list', 'invoice/list', 'inventorystock/list']) {
    for (const params of [{ sortBy: '$where' }, { sortBy: 'nope' }, { sortBy: 'created', sortValue: 'sideways' }]) {
      const { status, text } = await get(path, params);
      assert.equal(status, 200, `${path} ${JSON.stringify(params)}: ${text}`);
    }
  }
});

test('normal search, filter, sort and pagination keep working', async () => {
  // search box and autocomplete
  assert.deepEqual(names((await get('client/search', { q: 'ACME', fields: 'name' })).body), ['Acme (France)']);
  assert.deepEqual(names((await get('client/search', { q: '', fields: 'name' })).body), ['Acme (France)', 'Beta']);
  assert.deepEqual(names((await get('client/list', { q: 'example', fields: 'name,email' })).body), ['Acme (France)', 'Beta']);
  assert.deepEqual(names((await get('product/search', { q: 'mou', fields: 'name,sku' })).body), ['Mouse']);
  assert.equal((await get('client/search', { q: 'nobody', fields: 'name' })).status, 202);

  // the client selector above the invoice table filters by reference id
  const byClient = await get('invoice/list', { filter: 'client', equal: String(client._id) });
  assert.equal(byClient.body.pagination.count, 2);

  // documented filters, _id lookups and nested paths
  assert.equal((await get('invoice/filter', { filter: 'paymentStatus', equal: 'unpaid' })).body.result.length, 2);
  assert.deepEqual(names((await get('client/filter', { filter: '_id', equal: String(client._id) })).body), ['Acme (France)']);
  assert.equal((await get('invoice/filter', { filter: 'items.itemName', equal: 'Cable' })).body.result.length, 2);
  assert.equal((await get('client/filter', { filter: 'name' })).status, 403);
  assert.equal((await get('inventorystock/list', { filter: 'type', equal: 'in' })).body.pagination.count, 1);

  // sort + pagination
  const sorted = async (path, sortBy, sortValue) => (await get(path, { sortBy, sortValue })).body.result;
  assert.deepEqual((await sorted('client/list', 'name', '1')).map((c) => c.name), ['Acme (France)', 'Beta']);
  assert.deepEqual((await sorted('client/list', 'name', '-1')).map((c) => c.name), ['Beta', 'Acme (France)']);
  assert.deepEqual((await sorted('client/list', 'name', 'asc')).map((c) => c.name), ['Acme (France)', 'Beta']);
  assert.deepEqual((await sorted('invoice/list', 'number', '1')).map((i) => i.number), [1, 2]);
  const page = await get('client/list', { page: 2, items: 1 });
  assert.equal(page.body.result.length, 1);
  assert.deepEqual(page.body.pagination, { page: 2, pages: 2, count: 2 });

  // generic summary counts
  const summary = await get('taxes/summary', { filter: 'taxName', equal: 'VAT' });
  assert.deepEqual(summary.body.result, { countFilter: 1, countAllDocs: 2 });
});

test('number fields can be searched by exact value', async () => {
  // the sales order table searches 'number,client.name'
  const found = await get('invoice/list', { fields: 'number,client.name', q: '2' });
  assert.equal(found.status, 200, found.text);
  assert.deepEqual(found.body.result.map((doc) => doc.number), [2]);

  const none = await get('invoice/list', { fields: 'number,client.name', q: 'abc' });
  assert.equal(none.status, 203);
});

test('clearing the search box shows the full list again', async () => {
  for (const [path, fields, count] of [
    ['client/list', 'name', 2],
    ['invoice/list', 'number,client.name', 2],
    ['inventorystock/list', 'product.name', 1],
  ]) {
    const { status, body, text } = await get(path, { fields, q: '' });
    assert.equal(status, 200, `${path}: ${text}`);
    assert.equal(body.pagination.count, count, path);
  }
});
