# 03 — Backend API Reference

Reference for the HTTP surface exposed by `backend/src/app.ts`. Base URL in development is `http://localhost:8888/`; API routes are mounted under `/api`.

---

## 1. Conventions

### Base URLs

| Environment | API base | Source |
| --- | --- | --- |
| Local dev (default) | `http://localhost:8888/api/` | `frontend/src/config/serverApiConfig.ts` |
| Prod / `VITE_DEV_REMOTE=remote` | `VITE_BACKEND_SERVER + 'api/'` | must end with `/` |
| Vite dev proxy | `/api` → `http://localhost:8888/` | `frontend/vite.config.ts` (the SPA normally calls the absolute URL, so the proxy is a fallback) |

### Authentication

```http
Authorization: Bearer <token>
```

- Token obtained from `POST /api/login`.
- All `/api` routes except `setup/status`, `setup`, `login`, `forgetpassword`, `resetpassword` require it (and require a live database connection). `/api/logout` is protected by `isValidAuthToken`.
- `isValidAuthToken` verifies the JWT with `JWT_SECRET`, checks that the user and password document exist and are not removed, and requires the exact token to be present in `AdminPassword.loggedSessions` with a matching `sessionVersion`. It sets `req.admin`.
- Missing token, unknown/logged-out token, missing `AdminPassword`, and a stale `sessionVersion` return **401** with `jwtExpired:true`. **Invalid/expired JWTs currently throw inside the verifier and return 500, still with `jwtExpired:true`.** The frontend clears `localStorage.auth` and redirects to `/logout` when `jwtExpired` is present.

### Response envelope

```json
{
  "success": true,
  "result": {},
  "message": "human readable",
  "pagination": { "page": "1", "pages": 3, "count": 25 }
}
```

Failures keep the same shape with `"success": false` and often an `error` field. Do not rely on HTTP status alone; check `success`.

### Status codes observed in this codebase

| Code | Typical meaning |
| --- | --- |
| 200 | Success (including creates and updates) |
| 202 | "No document found", "settings not provided", or search miss — with `success:false` in several handlers |
| 203 | Empty list; `GET /list` returns `success:true`, `GET /listAll` returns `success:false` |
| 400 | Joi/Mongoose validation error, invalid filter value, bad file path |
| 401 | Missing/unknown/logged-out token; **invalid/expired JWT currently returns 500 in this code**, with `jwtExpired:true` |
| 403 | Invalid login credentials, invalid reset token, demo-account guards, missing filter params on `GET /filter` |
| 404 | Document/route/account/model not found |
| 409 | Invalid login/reset payload, disabled account, profile validation in some endpoints |
| 500 | Unhandled controller error |

---

## 2. Public authentication endpoints

### 2.1 First-run setup

`DATABASE` and `JWT_SECRET` must be set as environment variables (App Platform wipes local files on deploy, so nothing is written to disk). `POST /api/setup` creates the owner and default settings in MongoDB, guarded by a DB lock so concurrent calls cannot double-install.

| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| GET | `/api/setup/status` | — | 200 with `result.installed`, `result.configured`, `result.connected`. Returns 503 if a URL is configured but MongoDB cannot be reached. |
| POST | `/api/setup` | `{ name, email, password, confirmPassword, companyName?, country?, timezone?, language?, currency? }` | Validates input, seeds the owner and settings. Rate limited to 10 requests / 15 min. Returns 400 (invalid payload), 409 (already installed / in progress), or 503 (DATABASE missing or unreachable). |

| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| POST | `/api/login` | `{ email, password, remember? }` | Joi-validates email/password. Password is compared with bcrypt against `salt + password`. Token expires in `24h`, or `8760h` (365 days) when `remember` is truthy. The token carries the password document's `sessionVersion` and is pushed into `loggedSessions` only while that version is still current. Response `result` contains `_id, name, surname, role, email, photo, token, maxAge`. |
| POST | `/api/forgetpassword` | `{ email }` | Always returns the same 200 "check your inbox" response for valid email syntax so registered addresses cannot be enumerated. For a match, generates a 32-byte `crypto.randomBytes` reset token, stores it with a 15-minute expiry in `AdminPassword.resetToken` / `resetTokenExpires`, and emails a link via Resend. Shares a 20 requests / 15 min per-IP limit with `/api/resetpassword` (client IP derived via `TRUST_PROXY`). Uses hard-coded `https://cloud.idurarapp.com` base from `useAppSettings()` — change it for self-hosted installs. |
| POST | `/api/resetpassword` | `{ password, userId, resetToken }` | `userId` must be a 24-character hex ObjectId (otherwise 409). Rejects missing, expired, or already-used tokens with 403, then rehashes the password with a new salt, increments `sessionVersion`, unsets the reset token (single use), replaces `loggedSessions` with a fresh 24h JWT (revoking older sessions), and returns a login response. Shares the limiter with `/api/forgetpassword`. |
| POST | `/api/logout` | *(token in header)* | Protected by `isValidAuthToken`; pulls the exact token from `loggedSessions`. No token is rejected before logout runs; the clear-all branch in `logout.ts` is effectively unreachable through this route. |

Login example:

```bash
curl -s -X POST http://localhost:8888/api/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@admin.com","password":"admin123"}'
```

Default credentials exist only after a **successful** `npm run setup` on a fresh database: `admin@admin.com` / `admin123`. Change them immediately. In this checkout setup currently fails on missing `PaymentMode`/`Taxes`; see doc 12. The login page also hard-codes these demo values.

---

## 3. Core protected endpoints (owner & settings)

Mounted from `backend/src/routes/coreRoutes/coreApi.ts` behind `isValidAuthToken`.

### 3.1 Admin

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/admin/read/:id` | Generic `read` for `Admin`. |
| PATCH | `/api/admin/password-update/:id` | `updatePassword`; requires `password` (≥8 chars), rehashes with a new salt, and rejects while `req.admin.email === 'admin@admin.com'`. Use `/api/admin/profile/password` for the current UI flow. |
| PATCH | `/api/admin/profile/password` | `updateProfilePassword`; `{password,passwordCheck}`, ≥8 chars, matching values, rejects while `req.admin.email === 'admin@admin.com'`. |
| PATCH | `/api/admin/profile/update` | multipart/form-data; file part is **`file`**, uploaded to img402 free API (`https://img402.dev/api/free`) and the public CDN URL is saved to `photo` via `img402Upload`. Profile update itself is allowed for `admin@admin.com`. |

### 3.2 Settings

| Method | Path | Query / body | Notes |
| --- | --- | --- | --- |
| POST | `/api/setting/create` | JSON | Generic create. |
| GET | `/api/setting/read/:id` | — | Generic read. |
| PATCH | `/api/setting/update/:id` | JSON | Generic update. |
| GET | `/api/setting/search` | `q`, `fields` | Generic search. |
| GET | `/api/setting/list` | pagination params | Generic paginated list. |
| GET | `/api/setting/listAll` | `sort` | Returns non-private settings; frontend uses this on boot. |
| GET | `/api/setting/filter` | `filter`, `equal` | Generic filter. |
| GET | `/api/setting/readBySettingKey/:settingKey` | — | Read one setting by key. |
| GET | `/api/setting/listBySettingKey` | `settingKeyArray=a,b,c` | 202 if none supplied or found. |
| PATCH | `/api/setting/updateBySettingKey/:settingKey?` | `{ settingValue }` | 202 when key is missing or `!settingValue`; note `false`, `0`, `''`, `null`, and `undefined` are rejected. |
| PATCH | `/api/setting/upload/:settingKey?` | multipart `file` | Uploads an image to img402 free API (`https://img402.dev/api/free`) and writes the public CDN URL to `settingValue` via `img402Upload`. Max 1 MB for permanent free hosting; PNG/JPEG/GIF/WebP only. |
| PATCH | `/api/setting/updateManySetting` | `{ settings: [{settingKey, settingValue}, ...] }` | Bulk `updateOne`; 202 on malformed/empty input. Falsy `settingValue`s are allowed, but success checks `result.nMatched` rather than current `matchedCount`, so verify persistence (a 404 can follow a successful write). |

There is no `DELETE /api/setting/...` route (it is commented out in the router).

---

## 4. Generated CRUD endpoints

Generated by `backend/src/routes/appRoutes/appApi.ts` from the filenames in `backend/src/models/appModels/`.

**Entities present in this snapshot:** `client`, `invoice`, `payment`, `lead`. Frontend routes also mention `quote`, `payment/mode`, and `taxes`, but their models/controllers are not in this snapshot, so those API routes are not registered here (see `12-troubleshooting-and-known-gaps.md`).

For `<entity>` ∈ `{client, invoice, payment, lead}`:

| Method | Path | Query params | Handler behaviour |
| --- | --- | --- | --- |
| POST | `/api/<entity>/create` | — | Generic create, or custom for `invoice`/`payment`/`lead`. |
| GET | `/api/<entity>/read/:id` | — | 404 if missing. |
| PATCH | `/api/<entity>/update/:id` | — | Generic update, or custom for `invoice`/`payment`. `lead` uses the generic update. |
| DELETE | `/api/<entity>/delete/:id` | — | Soft delete (`removed:true`). |
| GET | `/api/<entity>/search` | `q`, `fields` (comma list, default `name`) | Case-insensitive literal text match (exact match on number fields), max 20 results, 202 on no match. Fields missing from the schema are ignored. |
| GET | `/api/<entity>/list` | `page`, `items`, `sortBy`, `sortValue`, `q`, `fields`, `filter`, `equal` | Paginated; `skip = page*items - items`; defaults `page=1`, `items=10`, `sortBy=enabled`, `sortValue=-1`; 203 when empty. `filter` must be a schema field other than `removed`, otherwise 400; an unknown `sortBy` uses the default. |
| GET | `/api/<entity>/listAll` | `sort=asc\|desc`, `enabled` | All non-removed docs sorted by `created`; 203 when empty. |
| GET | `/api/<entity>/filter` | `filter=<field>`, `equal=<value>` | 403 if either param missing; 400 if `filter` is not a schema field or is `removed`. |
| GET | `/api/<entity>/summary` | entity-specific (`type=week\|month\|year` on custom client/invoice/payment summaries; `filter`, `equal` on generic) | **Generic returns `{countFilter,countAllDocs}`; current `client`, `invoice`, `payment`, `lead` override it.** Invoice returns `$facet` aggregation, payment returns `{count,total}`, client returns `{new,active}`, lead returns `{total,newLeads,active,reached,interested,notInterested}`. |
| POST | `/api/invoice/mail` | JSON | In this snapshot returns a premium-upgrade stub; sends no email. |
| POST | `/api/payment/mail` | JSON | Mail handler registered by the generator; in this snapshot returns the same premium-upgrade stub and sends no email. |
| POST | `/api/quote/mail` | — | Registered only if a `Quote` model exists. |
| GET | `/api/quote/convert/:id` | — | Registered only if a `Quote` model exists. |

### 4.1 Pagination / search examples

```bash
TOKEN='...'
# page 2, 25 rows, newest first, search client names for "acme"
curl -s -H "Authorization: Bearer $TOKEN" \
  'http://localhost:8888/api/client/list?page=2&items=25&sortBy=created&sortValue=-1&q=acme&fields=name,email'
```

```bash
# exact filter
curl -s -H "Authorization: Bearer $TOKEN" \
  'http://localhost:8888/api/invoice/filter?filter=paymentStatus&equal=unpaid'
```

### 4.2 Invoice-specific behaviour

`POST /api/invoice/create` and `PATCH /api/invoice/update/:id` use Joi validation and server-side totals:

- Requires `client, number, year, status, date, expiredDate, items[], taxRate` (and for items: `itemName, quantity, price, total`). **Create allows `items:[]`; update rejects it.**
- Recomputes each `item.total = quantity * price`, `subTotal`, `taxTotal = subTotal * taxRate/100`, `total = subTotal + taxTotal`. `discount` is separate and is not subtracted from `total`.
- **Create:** `paymentStatus=paid` when `total-discount===0`, otherwise `unpaid`; injects `createdBy`; increments `last_invoice_number` without awaiting it; assigns `pdf`. **Update:** `paid` when `total-discount===credit`, `partially` when `credit>0`, otherwise `unpaid`; does not inject `createdBy` or increment `last_invoice_number`; reassigns `pdf`.
- Update preserves `credit` from the stored invoice and **deletes `currency` from incoming update body**.

### 4.3 Inventory stock — `InventoryStock`

Custom controller (`backend/src/controllers/appControllers/inventoryStockController/index.ts`) overrides `create`, `list`, `search`, `summary`:

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/inventorystock/create` | Delegates to `stockService.adjustStock`. Body: `product`, `type` (`in\|out\|adjustment`), `quantity`, `reference`, `referenceModel`, `notes`, `unitCost`. Returns `400` with codes `INSUFFICIENT_STOCK`, `PRODUCT_NOT_FOUND`, `INVALID_TYPE`, `INVALID_QUANTITY`. |
| GET | `/api/inventorystock/list` | Paginated; default sort `created` desc. `?q=` + `?fields=` searches product name/SKU via `$lookup` when no direct fields or `product.name`/`product.sku` are requested. |
| GET | `/api/inventorystock/search` | `$lookup`-based product name/SKU search, max 20. |
| GET | `/api/inventorystock/summary` | Returns `{total, stockIn, stockOut, adjustments}`. |

All other generated routes (`read/:id`, `update/:id`, `delete/:id`, `filter`) apply. Stock mutations (`deductStock`, `restoreStock`, `reserveStock`, `releaseStock`, `adjustStock`, `confirmReservation`) live in `backend/src/services/stockService.ts` and are the single source of truth for `Product.stockQuantity` / `Product.reservedQuantity` vs `InventoryStock` movements.

### 4.4 Point of sale — custom `POS` routes

Generic `POS` CRUD routes are auto-generated (`/api/pos/create`, `/api/pos/read/:id`, …). The custom controller (`backend/src/controllers/appControllers/posController/index.ts`) registers the following routes **after** the generated set:

| Method | Path | Handler | Purpose |
| --- | --- | --- | --- |
| POST | `/api/pos/initialize-sample` | `initializeSample` | Seed sample POS (no id) |
| POST | `/api/pos/:id/initialize-sample` | `initializeSample` | Re-seed an existing POS |
| GET | `/api/pos/:id/menu` | `getMenu` | Categories + products + tables + open shift |
| POST | `/api/pos/:id/process-sale` | `processSale` | Settle cart → Invoice + Payment + stock deduction |
| GET | `/api/pos/:id/orders` | `listOrders` | List orders (`?status=`,`orderType=`,`table=`,`q=`,`from=`,`to=`) |
| POST | `/api/pos/:id/orders` | `holdOrder` | Park an open tab (status `held`) |
| POST | `/api/pos/:id/orders/kitchen` | `createKitchenOrder` | Send ticket to kitchen (status `preparing`) |
| GET | `/api/pos/:id/orders/:orderId` | `readOrder` | Read one order |
| PATCH | `/api/pos/:id/orders/:orderId/status` | `updateOrderStatus` | Change order / kitchen status |
| PATCH | `/api/pos/:id/orders/:orderId/items/:itemId` | `updateOrderItemStatus` | Set item `prepStatus` (KDS) |
| POST | `/api/pos/:id/orders/:orderId/cancel` | `cancelOrder` | Cancel order, free table |
| GET | `/api/pos/:id/tables` | `listTables` | Floor plan |
| POST | `/api/pos/:id/tables` | `createTable` | Add table |
| PATCH | `/api/pos/:id/tables/:tableId` | `updateTable` | Update table (incl. `x`/`y`, status) |
| DELETE | `/api/pos/:id/tables/:tableId` | `deleteTable` | Soft-delete table |
| GET | `/api/pos/:id/kds` | `getKdsOrders` | Kitchen orders (`?station=`) |
| GET | `/api/pos/:id/shifts` | `listShifts` | Shift history |
| POST | `/api/pos/:id/shifts/open` | `openShift` | Open drawer with float |
| POST | `/api/pos/:id/shifts/:shiftId/close` | `closeShift` | Close drawer, compute Z-report |
| GET | `/api/pos/:id/shift-report` | `getShiftReport` | Open shift + live figures |
| GET | `/api/pos/:id/customer-lookup` | `lookupCustomer` | Loyalty / client lookup by phone or name |
| GET | `/api/pos/:id/analytics` | `getAnalytics` | Sales analytics (`?from=`,`to=`) |

Key business rules in `posController`:
- **Trusted pricing:** item prices/modifiers are resolved from the `Product` record; client-supplied prices are ignored.
- **Totals:** `subTotal + taxTotal + serviceCharge − discount + tip`, floored at 0.
- **Order number:** reserved atomically via `last_pos_order_number` setting.
- **Stock:** validated before mutation, deducted via `stockService.detuctStock` with rollback on failure.
- **Only one `POS` document is allowed** (`create` returns `409` if one exists).

---

## 5. Files, images, and PDFs

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/public/<subPath>/<directory>/<file>` | public | Serves `backend/src/public/...`. Each path segment is decoded separately and checked with `isPathInside()`; escaping the root returns 400; missing file returns 404. Logo and photo uploads no longer write here — they use img402 public URLs stored in `settingValue`/`photo`. |
| GET | `/download/<directory>/<file>` | public | Derives model name from `<directory>` (e.g. `invoice` → `Invoice`), loads the document by id parsed from `<file>`, renders the matching Pug template, and streams the PDF. 404 for unknown model; 400 for invalid id/missing fields. |

Expected PDF filename pattern: `<entity>-<documentId>.pdf`, e.g. `invoice-65f1a2....pdf`.

---

## 6. Frontend request layer mapping

`frontend/src/request/request.ts` maps UI calls to these endpoints:

| Frontend call | HTTP |
| --- | --- |
| `request.create({entity, jsonData})` | POST `<entity>/create` |
| `request.createAndUpload(...)` | POST `<entity>/create` as `multipart/form-data` |
| `request.read({entity, id})` | GET `<entity>/read/<id>` |
| `request.update(...)` / `request.updateAndUpload(...)` | PATCH `<entity>/update/<id>` |
| `request.delete({entity, id})` | DELETE `<entity>/delete/<id>` |
| `request.list({entity, options})` | GET `<entity>/list?<query>` |
| `request.listAll(...)` | GET `<entity>/listAll?<query>` |
| `request.search(...)` | GET `<entity>/search?<query>` |
| `request.filter(...)` | GET `<entity>/filter?filter=...&equal=...` |
| `request.summary(...)` | GET `<entity>/summary?<query>` |
| `request.mail(...)` | POST `<entity>/mail/` |
| `request.convert(...)` | GET `<entity>/convert/<id>` |
| `request.upload({entity, id, jsonData})` | PATCH `<entity>/upload/<id>` (used for `setting/upload/:settingKey`) |
| `request.patch({entity, jsonData})` | PATCH `<entity>` as given, e.g. `setting/updateBySettingKey/<key>` |

On non-2xx responses, `errorHandlers.ts` shows an Ant Design notification, and clears auth state on `jwtExpired` or `JsonWebTokenError`.

---

## 7. Adding a new endpoint: API contract checklist

1. Decide if it belongs to an entity (custom controller) or core (new router file in `coreRoutes`).
2. Wrap the handler in `catchErrors()` when mounting.
3. Use the standard `{success, result, message}` envelope.
4. Return meaningful status codes; document any 202/203-with-`success:false` cases.
5. Filter `removed:false`, and set `createdBy` from `req.admin._id` for owner-owned documents.
6. Update this file in the same commit, plus the frontend `request` method if the UI needs it.

See [02-backend-development.md](./02-backend-development.md) §13 for a worked example and [08-extend-entity-playbook.md](./08-extend-entity-playbook.md) for the full entity flow.
