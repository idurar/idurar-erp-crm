import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { basename, extname, resolve } from 'node:path';
import test from 'node:test';
import { globSync } from 'glob';
import { backendDir, require } from './load-source.mjs';

const modelNames = (dir) =>
  globSync('*.{js,ts}', { cwd: resolve(backendDir, dir) })
    .map((file) => basename(file, extname(file)))
    .sort();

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
  ['postable', 'POSTable', 'pOSTableController'],
  ['posshift', 'POSShift', 'pOSShiftController'],
  ['posorder', 'POSOrder', 'pOSOrderController'],
  ['posloyalty', 'POSLoyalty', 'pOSLoyaltyController'],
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
  assert.equal(routeLines(routesList).length, expectedEntities.length * (crudRoutes.length + 1));
});

test('built route table matches the source route table', (context) => {
  const builtEntry = resolve(backendDir, 'dist/models/utils/index.js');
  if (!existsSync(builtEntry)) {
    context.skip('run npm run build first');
    return;
  }
  // dist/ is a local, git-ignored artifact: a build older than the models is stale, not wrong.
  if (modelNames('dist/models/appModels').join() !== modelNames('src/models/appModels').join()) {
    context.skip('dist/ is out of date, run npm run build');
    return;
  }
  const sourceRoutes = require(resolve(backendDir, 'src/models/utils/index.ts')).routesList;
  const { routesList: builtRoutes } = require(builtEntry);
  assert.deepEqual(routeLines(builtRoutes), routeLines(sourceRoutes));
});
