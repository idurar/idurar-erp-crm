# 14 — Point of Sale (POS)

The POS is a table-service / counter-service register built on top of the inventory models. It supports open tabs (held orders), kitchen routing (KDS), floor-plan tables, cash-drawer shifts with Z-reporting, stamp-card loyalty, offline sales queue, and receipt printing. A settled sale creates an `Invoice` + `Payment` and deducts stock, keeping accounting separate from the register.

> Scope note: statements describe this repository snapshot (`package.json` version `4.1.0`, HEAD `e935dec1`). Statements labelled **Recommendation** are hardening advice, not current behaviour.

---

## 1. Overview

| Entity | Model file | Backend entity | Frontend page | Purpose |
| --- | --- | --- | --- | --- |
| `POS` | `backend/src/models/appModels/POS.ts` | `/pos` | `frontend/src/pages/POS` | One register configuration (menu categories, tax, tips, receipt footer) |
| `POSOrder` | `backend/src/models/appModels/POSOrder.ts` | `/posorder` | embedded in register | Order lifecycle: open → held/preparing → ready/served → completed/cancelled |
| `POSTable` | `backend/src/models/appModels/POSTable.ts` | `/postable` | `frontend/src/pages/POSTables` | Floor-plan table with status + x/y coordinates |
| `POSShift` | `backend/src/models/appModels/POSShift.ts` | `/posshift` | embedded in register | Cash-drawer session (open/close, Z-report) |
| `POSLoyalty` | `backend/src/models/appModels/POSLoyalty.ts` | `/posloyalty` | embedded in register | Phone-based stamp-card loyalty |

Only **one** `POS` document is allowed (`posController.create` returns `409` if one exists).

Navigation entry: `pos` → `/pos` (`frontend/src/apps/Navigation/NavigationContainer.tsx`).

Frontend routes (`frontend/src/router/routes.tsx`):
- `/pos` → `POSEntry` — POS list / entry shell (`frontend/src/pages/POSShell/index.tsx`)
- `/pos/:id` → `POSShell` → index child `POS` — the register (`frontend/src/pages/POS/index.tsx`)
- `/pos/:id/kds` → `POSKDS` — kitchen display (`frontend/src/pages/POSKDS/index.tsx`)
- `/pos/:id/tables` → `POSTables` — floor plan (`frontend/src/pages/POSTables/index.tsx`)
- `/pos/:id/reports` → `POSReports` — shift/day reports (`frontend/src/pages/POSReports/index.tsx`)

```mermaid
flowchart LR
  Register[POS Register /pos/:id] -->|items| Cart[Cart in browser]
  Cart -->|Charge| ProcessSale[POST /api/pos/:id/process-sale]
  ProcessSale --> Invoice[Invoice + Payment]
  ProcessSale --> Stock[stockService deductStock]
  ProcessSale --> Order[POSOrder completed]
  Register -->|send| Kitchen[POST /api/pos/:id/orders/kitchen]
  Kitchen --> KDS[KDS /pos/:id/kds]
  Register -->|open/close| Shift[POSShift / Z-report]
  Register -->|floor plan| Tables[POSTable /pos/:id/tables]
```

---

## 2. Backend models

### 2.1 `POS` — `appModels/POS.ts`

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `removed` | Boolean | `false` | soft delete |
| `enabled` | Boolean | `true` | |
| `name` | String | **required** | register name (e.g. "Coffee Corner POS") |
| `type` | enum `coffee_shop\|pizza\|restaurant\|retail\|custom` | `'coffee_shop'` | drives sample menu + modifier groups |
| `config.currency` | String | `'USD'` | |
| `config.taxRate` | Number | `0` | tax percent |
| `config.serviceChargeRate` | Number | `0` | service charge percent |
| `config.receiptFooter` | String | — | printed on receipt |
| `config.enableTips` | Boolean | `true` | |
| `config.tipPercentages` | Number[] | `[10, 15, 20]` | suggested tip options |
| `config.requireCustomer` | Boolean | `false` | |
| `config.printReceipt` | Boolean | `true` | silent receipt print on kiosk |
| `config.cashDrawerCode` | String | — | |
| `categories[]` | `{name, color, icon, sortOrder}` | `[]` | menu categories shown in the register |
| `createdBy`, `created`, `updated` | | | |

Custom `create` enforces the single-POS rule. Frontend config (`frontend/src/pages/POS/config.ts`) exposes `name`, `type`, `config` (object with currency/taxRate/serviceChargeRate/receiptFooter/enableTips/tipPercentages/requireCustomer/printReceipt/cashDrawerCode), `categories` (array), `enabled`, `created` (read-only).

### 2.2 `POSOrder` — `appModels/POSOrder.ts`

Order lifecycle: `open` → `held` (parked tab) / `preparing` (sent to kitchen) → `ready` / `served` → `completed` (settled) / `cancelled`. Kitchen status: `pending` → `in_progress` → `ready` → `served`.

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `posId` | ObjectId → `POS` | **required**, indexed | register the order belongs to |
| `orderNumber` | Number | — | sequential, from `last_pos_order_number` setting |
| `orderType` | enum `dine_in\|takeaway\|delivery` | `'dine_in'`, indexed | |
| `table` | ObjectId → `POSTable` | — | autopopulate; marks table occupied/cleaning |
| `customer` | `{_id, name, phone}` | — | guest name/phone or linked `Client` |
| `items[]` | `{product, itemName*, quantity, basePrice, price, total, modifiers[], note, station, prepStatus}` | `[]` | line items; `prepStatus` `queued\|preparing\|ready\|served` |
| `subTotal`, `taxRate`, `taxTotal`, `serviceChargeRate`, `serviceCharge`, `discount`, `tip`, `total`, `currency` | Number | `0` | money computed server-side |
| `payments[]` | `{method, amount, ref}` | `[]` | `cash\|card\|mobile\|other` |
| `paidTotal` | Number | `0` | |
| `paymentStatus` | enum `unpaid\|partially\|paid` | `'unpaid'`, indexed | |
| `status` | enum `open\|held\|preparing\|ready\|served\|completed\|cancelled` | `'open'`, indexed | |
| `kitchenStatus` | enum `pending\|in_progress\|ready\|served` | `'pending'`, indexed | |
| `invoice` | ObjectId → `Invoice` | — | created invoice on settlement |
| `shift` | ObjectId → `POSShift` | — | indexed; shift the sale was settled under |
| `loyaltyApplied` | Boolean | `false` | |
| `notes` | String | `''` | |
| `createdBy` | ObjectId → `Admin` | **required** | |
| `created`, `updated` | Date | `Date.now` | `created` indexed |

Index: `{posId:1, status:1, created:-1}`.

### 2.3 `POSTable` — `appModels/POSTable.ts`

Floor-plan table (or pickup/delivery lane).

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `posId` | ObjectId → `POS` | indexed | register |
| `name` | String | **required** | e.g. "Table 1" |
| `number` | String | — | e.g. "1" |
| `seats` | Number | `2` | |
| `section` | String | `'Main Floor'` | |
| `status` | enum `available\|occupied\|reserved\|cleaning` | `'available'`, indexed | synced by order workflow |
| `currentOrder` | ObjectId → `POSOrder` | — | open order on this table |
| `shape` | enum `square\|round\|rectangle` | `'square'` | |
| `x`, `y` | Number | `0` | floor-plan coordinates |
| `createdBy`, `created`, `updated` | | | |

### 2.4 `POSShift` — `appModels/POSShift.ts`

Cash-drawer session. Starts with an opening float, ends when the drawer is counted and closed. Every settled order is tagged with the open shift.

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `posId` | ObjectId → `POS` | **required**, indexed | |
| `status` | enum `open\|closed` | `'open'`, indexed | |
| `openedBy`, `closedBy` | ObjectId → `Admin` | | autopopulate |
| `openedAt`, `closedAt` | Date | `Date.now` / — | |
| `openingFloat` | Number | `0` | starting till |
| `closingCash` | Number | `0` | physical count on close |
| `expectedCash` | Number | `0` | opening + cash sales |
| `difference` | Number | `0` | closing − expected |
| `totalSales`, `cashSales`, `cardSales`, `mobileSales`, `otherSales`, `tips`, `discounts`, `orders`, `cashDrops` | Number | `0` | recomputed on close |
| `notes` | String | `''` | |
| `createdBy`, `created`, `updated` | | | |

### 2.5 `POSLoyalty` — `appModels/POSLoyalty.ts`

Phone-based stamp-card loyalty. Staff look a customer up by phone at checkout.

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `posId` | ObjectId → `POS` | indexed | |
| `name`, `phone`, `email` | String | | phone indexed; `{posId, phone}` compound index |
| `stamps` | Number | `0` | |
| `rewardThreshold` | Number | `9` | stamps needed for a reward |
| `rewardsAvailable`, `totalRewards` | Number | `0` | |
| `totalOrders`, `totalSpent`, `lastOrderAt` | | | aggregated per sale |
| `favoriteItems[]` | String | `[]` | |
| `createdBy`, `created`, `updated` | | | |

---

## 3. Backend API — custom POS routes

Generic `POS` CRUD routes are auto-generated (`/api/pos/create`, `/api/pos/read/:id`, …). The custom controller (`backend/src/controllers/appControllers/posController/index.ts`) registers additional routes in `backend/src/routes/appRoutes/appApi.ts` **after** the generated set:

| Method | Route | Handler | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/pos/initialize-sample` | `initializeSample` | seed sample POS (no id) |
| `POST` | `/api/pos/:id/initialize-sample` | `initializeSample` | re-seed an existing POS |
| `GET` | `/api/pos/:id/menu` | `getMenu` | categories + products + tables + open shift |
| `POST` | `/api/pos/:id/process-sale` | `processSale` | settle cart → Invoice + Payment + stock deduction |
| `GET` | `/api/pos/:id/orders` | `listOrders` | list orders (`?status=`,`orderType=`,`table=`,`q=`,`from=`,`to=`) |
| `POST` | `/api/pos/:id/orders` | `holdOrder` | park an open tab (status `held`) |
| `POST` | `/api/pos/:id/orders/kitchen` | `createKitchenOrder` | send ticket to kitchen (status `preparing`) |
| `GET` | `/api/pos/:id/orders/:orderId` | `readOrder` | read one order |
| `PATCH` | `/api/pos/:id/orders/:orderId/status` | `updateOrderStatus` | change order/kitchen status |
| `PATCH` | `/api/pos/:id/orders/:orderId/items/:itemId` | `updateOrderItemStatus` | set item `prepStatus` (KDS) |
| `POST` | `/api/pos/:id/orders/:orderId/cancel` | `cancelOrder` | cancel order, free table |
| `GET` | `/api/pos/:id/tables` | `listTables` | floor plan |
| `POST` | `/api/pos/:id/tables` | `createTable` | add table |
| `PATCH` | `/api/pos/:id/tables/:tableId` | `updateTable` | update table (incl. x/y, status) |
| `DELETE` | `/api/pos/:id/tables/:tableId` | `deleteTable` | soft-delete table |
| `GET` | `/api/pos/:id/kds` | `getKdsOrders` | kitchen orders, filterable by `?station=` |
| `GET` | `/api/pos/:id/shifts` | `listShifts` | shift history |
| `POST` | `/api/pos/:id/shifts/open` | `openShift` | open drawer with float |
| `POST` | `/api/pos/:id/shifts/:shiftId/close` | `closeShift` | close drawer, compute Z-report |
| `GET` | `/api/pos/:id/shift-report` | `getShiftReport` | open shift + live figures |
| `GET` | `/api/pos/:id/customer-lookup` | `lookupCustomer` | loyalty/client search by phone/name |
| `GET` | `/api/pos/:id/analytics` | `getAnalytics` | sales analytics (`?from=`,`to=`) |

Key business rules in `posController`:
- **Trusted pricing:** `resolveOrderItems()` looks each product up by id and uses `Product.price` + modifier `priceDelta` from the product definition; client-supplied prices are ignored.
- **Totals:** `subTotal + taxTotal + serviceCharge − discount + tip`, floored at 0.
- **Order number:** reserved atomically via `last_pos_order_number` setting.
- **Stock:** `processSale` validates available stock, creates Invoice + Payment, deducts stock via `stockService.deductStock` with full rollback (restore + soft-delete invoice) on failure, awards loyalty stamps, frees the table.
- **KDS routing:** each item gets a `station` (`kitchen\|barista\|counter`) from the product; `updateOrderItemStatus` advances `prepStatus` and rolls up `kitchenStatus`.

Response envelope follows the standard `{success, result, message, pagination?}` shape.

---

## 4. Frontend: the register (`frontend/src/pages/POS/index.tsx`)

The register is a single-page, responsive layout (desktop / tablet / mobile) with these panes:

- **Catalog pane** — product grid grouped by category, with search; tapping a product adds it to the cart (products with modifier groups open the modifier picker first).
- **Cart panel** — current order lines with increment/decrement/remove, edit item, tip, discount, customer name/phone, notes, loyalty lookup.
- **Checkout drawer** — payment lines (cash/card/mobile/other), cash tendered + change, customer, loyalty, "Charge" → `processSale`.
- **Receipt modal** — printed on sale; kiosk mode triggers silent print (`printReceipt` config).
- **Table picker** — selects a `POSTable` and sets order type `dine_in`.
- **Shift drawer** — open/close cash drawer, live shift report.
- **Held / previous orders** — resume parked tickets or re-open completed orders for editing.
- **Offline queue** (`posOffline` in `posApi.ts`) — if `navigator.onLine` is false at Charge, the sale is enqueued in IndexedDB and flushed automatically when connectivity returns; a "queued" badge shows the count.

Register behaviour notes:
- A ticket sent to the kitchen (`preparing`) is locked: items cannot be edited; use "Unsend" to return it to the cart.
- Held orders can be resumed; completed orders can be loaded for editing as a new sale (the original order is left intact).
- Currency/tax/tip come from the `POS.config` of the active register.

---

## 5. Kitchen display system (KDS)

`GET /api/pos/:id/kds` returns orders with status `preparing\|ready\|open\|served` and `kitchenStatus` `pending\|in_progress\|ready`, sorted oldest first. If `?station=` is set (kitchen/barista/counter/all), each order's items are filtered to that station and orders with no matching items are dropped. The frontend `POSKDS` page consumes this endpoint.

Item prep status flows `queued → preparing → ready → served` via `PATCH /api/pos/:id/orders/:orderId/items/:itemId`; the order `kitchenStatus` rolls up automatically.

---

## 6. Shifts and Z-report

- `POST /api/pos/:id/shifts/open` — opens a drawer with an `openingFloat`; refuses if a shift is already open.
- `POST /api/pos/:id/shifts/:shiftId/close` — closes the drawer, aggregates `totalSales`, `cashSales`, `cardSales`, `mobileSales`, `otherSales`, `tips`, `discounts`, `orders` from completed/paid orders tagged with the shift, computes `expectedCash = openingFloat + cashSales` and `difference = closingCash − expectedCash`.
- `GET /api/pos/:id/shift-report` — returns the open shift plus live (pre-close) figures.

The register's shift badge shows a red dot when no shift is open.

---

## 7. Sample data initialization

`POST /api/pos/initialize-sample` (or `/api/pos/:id/initialize-sample`) seeds:
- the `POS` document with type-specific config (`coffee_shop` default, or `pizza`),
- `ProductCategory` rows (idempotent by name),
- `Product` rows with SKU, price, cost, stock, station, prep time, and type-specific `modifierGroups` (pizza: Size/Crust/Toppings; drinks: Size/Temperature/Milk/Extras),
- a floor plan of 8 tables with x/y coordinates (idempotent by number).

Types: `coffee_shop`, `pizza`, `restaurant`, `retail`, `custom`. Sample catalogs exist for `pizza` and `coffee_shop`; others fall back to the coffee-shop catalog.

The register shows "Initialize a sample menu" buttons when the menu is empty.

---

## 8. Receipt / kiosk printing

`scripts/launch-pos-kiosk.sh` launches Chrome/Edge in `--kiosk --kiosk-printing` mode pointed at `http://localhost:3000/pos` so receipts print silently to the OS default thermal printer with no print dialogue. Usage:

```bash
chmod +x scripts/launch-pos-kiosk.sh
./scripts/launch-pos-kiosk.sh [APP_URL]   # default: http://localhost:3000/pos
```

The `ReceiptModal` renders the sale result; `printReceipt` from `POS.config` controls whether receipt printing is expected. The kiosk script must run against a fresh browser process (it quits existing Chrome/Edge first).

---

## 9. How a sale ties to inventory and accounting

`processSale`:
1. Resolve items against trusted `Product` records; compute totals server-side.
2. Validate `availableQuantity >= quantity` for tracked, non-backorderable items.
3. Reserve invoice number (`last_invoice_number`) and year; create `Invoice` (status `sent`, linked `Client` or `isGuest`).
4. Deduct stock per item via `stockService.deductStock` (type `out`, reference = invoice id, model `Invoice`); on any stock failure, restore already-deducted stock and soft-delete the invoice.
5. Create `Payment` documents per payment line; update `Invoice.payment`, `credit`, `paymentStatus`.
6. Create `POSOrder` (status `completed`, `kitchenStatus` `served`), link invoice and open shift, free the table.
7. Award loyalty stamps (phone-based), advancing rewards at `rewardThreshold`.

The result returns `{invoice, order, change, paidTotal, paymentStatus, loyalty}`.

---

## 10. Verification checklist

```bash
# from repository root
cd backend && npm run dev        # API on :8888
cd frontend && npm run dev       # SPA on :3000
```

Then confirm:
- [ ] `POST /api/pos/initialize-sample` creates a POS with categories, products, and 8 tables; second call returns `409` "Only one POS is allowed."
- [ ] `GET /api/pos/:id/menu` returns `pos`, `menu` (categories with products + modifiers), `tables`, `openShift`.
- [ ] Register (`/pos/:id`) loads catalog, adds items with modifiers, computes totals, holds and resumes an order.
- [ ] `POST /api/pos/:id/orders/kitchen` creates a `preparing` order; it appears in `GET /api/pos/:id/kds`; item `prepStatus` advances via `PATCH .../items/:itemId`.
- [ ] `POST /api/pos/:id/process-sale` creates Invoice + Payment, deducts `stockQuantity`, writes `InventoryStock` type `out`, completes the `POSOrder`, frees the table, awards loyalty stamps.
- [ ] `POST /api/pos/:id/shifts/open` → `closeShift` computes `expectedCash`, `difference`, per-method sales totals.
- [ ] Offline: with network disabled, Charge enqueues the sale ("Saved offline" badge); reconnecting flushes it.
- [ ] Kiosk script launches Chrome/Edge in kiosk-printing mode at the POS URL.
- [ ] Frontend `/pos/:id/kds`, `/pos/:id/tables`, `/pos/:id/reports` routes render.

Related docs: [13-inventory-management.md](./13-inventory-management.md), [06-data-model-and-settings.md](./06-data-model-and-settings.md), [03-backend-api-reference.md](./03-backend-api-reference.md), [12-troubleshooting-and-known-gaps.md](./12-troubleshooting-and-known-gaps.md).
