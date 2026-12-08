import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { backendDir, require } from './load-source.mjs';

// The order is intentional: the original glob produced reverse alphabetical
// entity order, and the generated router relies on it.
const expectedEntities = [
  ['taxes', 'Taxes', 'taxesController'],
  ['salesorder', 'SalesOrder', 'salesOrderController'],
  ['quote', 'Quote', 'quoteController'],
  ['productcategory', 'ProductCategory', 'productCategoryController'],
  ['product', 'Product', 'productController'],
  ['paymentmode', 'PaymentMode', 'paymentModeController'],
  ['payment', 'Payment', 'paymentController'],
  ['pos', 'POS', 'pOSController'],
  ['lead', 'Lead', 'leadController'],
  ['invoice', 'Invoice', 'invoiceController'],
  ['inventorystock', 'InventoryStock', 'inventoryStockController'],
  ['client', 'Client', 'clientController'],
];

const crudRoutes = [
  ['POST', 'create'],
  ['GET', 'read/:id'],
  ['PATCH', 'update/:id'],
  ['DELETE', 'delete/:id'],
  ['GET', 'search'],
  ['GET', 'list'],
  ['GET', 'listAll'],
  ['GET', 'filter'],
  ['GET', 'summary'],
];

const routeLines = (routesList) =>
  routesList.flatMap((entry) => [
    `${entry.entity} | ${entry.modelName} | ${entry.controllerName}`,
    ...crudRoutes.map(([verb, path]) => `  ${verb} /api/${entry.entity}/${path}`),
  ]);

test('generated route table is unchanged after the TypeScript conversion', () => {
  const { routesList } = require(resolve(backendDir, 'src/models/utils/index.ts'));
  assert.deepEqual(
    routesList.map(({ entity, modelName, controllerName }) => [entity, modelName, controllerName]),
    expectedEntities
  );
  assert.equal(routeLines(routesList).length, 120);
});

test('built route table matches the source route table', (context) => {
  const builtEntry = resolve(backendDir, 'dist/models/utils/index.js');
  if (!existsSync(builtEntry)) {
    context.skip('run npm run build first');
    return;
  }
  const sourceRoutes = require(resolve(backendDir, 'src/models/utils/index.ts')).routesList;
  const { routesList: builtRoutes } = require(builtEntry);
  assert.deepEqual(routeLines(builtRoutes), routeLines(sourceRoutes));
});
