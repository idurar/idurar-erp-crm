# 06 — Data Model & Settings Reference

How data is shaped, numbered, formatted, and soft-deleted. All schemas live in `backend/src/models/`. Settings are rows in MongoDB, not environment variables.

---

## 1. Conventions shared by all schemas

| Convention | Implementation | Why it matters |
| --- | --- | --- |
| Soft delete | `removed: Boolean default false`; generic delete sets `removed:true`; reads filter `removed:false` | Never physically delete unless you intentionally purge. Add the filter to every custom query. |
| `enabled` | Present on `Client`, `Setting`, `Upload` (default `true`) and `Admin` (default **`false`**) | `GET /listAll?enabled=true` can filter on it. Setup creates an enabled admin explicitly. |
| Timestamps | `created: Date default Date.now`; app models also `updated: Date default Date.now` | `created` is sorted in `listAll`. `updated` is **not automatically touched** by generic update; custom handlers (and invoice/payment custom updates) must maintain it. `Setting` has no timestamps. |
| Ownership | `createdBy: ObjectId ref 'Admin'` (optional on `Client`, required on `Invoice`/`Payment`) | Set from `req.admin._id` in custom create handlers; generic create does **not** set it. |
| Autopopulate | `mongoose-autopopulate` plugin on app models; `autopopulate:true` on selected refs | `.populate()` with no arguments in generic list handlers works because of this plugin. |
| No tenant key | No `companyId`/`tenantId`/`branchId` in any schema | One database == one business; see [01-architecture.md](./01-architecture.md). |

---

## 2. Business models

### 2.1 `Client` — `appModels/Client.ts`

| Field | Type | Notes |
| --- | --- | --- |
| `removed`, `enabled` | Boolean | defaults `false` / `true` |
| `name` | String | **required** |
| `phone`, `country`, `address`, `email` | String | optional |
| `createdBy`, `assigned` | ObjectId → `Admin` | attribution / assignment, not access control |
| `created`, `updated` | Date | |
| plugin | `mongoose-autopopulate` | |

Frontend page: `pages/Customer/index.tsx` uses entity `client` (name mismatch is intentional in this snapshot).

### 2.2 `Invoice` — `appModels/Invoice.ts`

| Field | Type / enum | Notes |
| --- | --- | --- |
| `removed` | Boolean | soft delete |
| `createdBy` | ObjectId → `Admin` | **required**, set in `invoiceController/create.ts` |
| `number`, `year` | Number | **required**; number increments `last_invoice_number` setting |
| `date`, `expiredDate` | Date | **required** |
| `client` | ObjectId → `Client` | **required**, autopopulate |
| `items[]` | `{ itemName*, description, quantity*=1, price*, total* }` | `*` = required; totals recomputed server-side |
| `taxRate`, `subTotal`, `taxTotal`, `total`, `credit`, `discount` | Number | default `0`; money math via `currency.js`. `total = subTotal + taxTotal`; `discount` is **not subtracted from `total`**, but payment/status calculations use `total - discount - credit`. |
| `currency` | String | uppercase, default `'NA'`, required |
| `paymentStatus` | enum `unpaid|paid|partially` | default `unpaid` |
| `status` | enum `draft|pending|sent|refunded|cancelled|on hold` | default `draft` |
| `recurring` | enum `daily|weekly|monthly|annually|quarter` | field exists; no scheduler implemented |
| `isOverdue`, `approved` | Boolean | |
| `converted` | `{ from: quote|offer, offer ref, quote ref }` | refs to models absent in this snapshot |
| `payment[]` | ObjectId → `Payment` | pushed by payment create |
| `pdf` | String | filename `invoice-<id>.pdf`; file generated lazily on download |
| `files[]` | `{id,name,path,description,isPublic}` | |
| `content`, `notes` | String | `notes` may be empty |
| `created`, `updated` | Date | |

Custom controller behaviour: Joi validation, server-side total recalculation, credit-aware payment status, cascading soft delete of related payments, `$facet` summary aggregation (`?type=week|month|year`), and a mail stub.

### 2.3 `Payment` — `appModels/Payment.ts`

| Field | Type | Notes |
| --- | --- | --- |
| `removed` | Boolean | soft delete |
| `createdBy` | ObjectId → `Admin` | **required**, autopopulate |
| `number` | Number | **required** |
| `client` | ObjectId → `Client` | **required**, autopopulate |
| `invoice` | ObjectId → `Invoice` | **required**, autopopulate |
| `date` | Date | default now, required |
| `amount` | Number | **required**; zero rejected by custom create/update (202); no schema/custom minimum rejects negative amounts |
| `currency` | String | uppercase, default `'NA'`, required |
| `ref`, `description` | String | |
| `created`, `updated` | Date | |

Custom create/update/delete keep the invoice in sync: `$push`/`$pull` the payment id, `$inc` invoice `credit` by amount (or delta on update), and recompute `paymentStatus`. `maxAmount = invoice.total - discount - credit`.

**Gotcha:** `paymentController/create.ts` writes `pdf: 'payment-<id>.pdf'`, but the `Payment` schema has no `pdf` path, so Mongoose drops it in strict mode. `Payment.pug` exists but the stored filename is not persisted.

### 2.4 `Lead` — `appModels/Lead.ts`

| Field | Type / enum | Notes |
| --- | --- | --- |
| `removed`, `enabled` | Boolean | defaults `false` / `true` |
| `firstName`, `lastName` | String | **required** |
| `email`, `phone`, `company`, `jobTitle`, `address`, `country`, `notes`, `source` | String | optional |
| `status` | enum `new\|reached\|interested\|not interested` | default `new` |
| `createdBy` | ObjectId → `Admin` | set from `req.admin._id` in custom create |
| `created`, `updated` | Date | |
| plugin | `mongoose-autopopulate` | |

`leadController` inherits all nine CRUD methods, overrides `create` with Joi validation and owner attribution, and provides a working `summary` returning `{ total, newLeads, active, reached, interested, notInterested }`. `active` counts leads still in the pipeline (status other than `not interested`). Frontend page: `pages/Lead` (entity `lead`) at `/lead`.

### 2.5 `Product` — `appModels/Product.ts`

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `removed`, `enabled` | Boolean | `false` / `true` | soft delete; toggle visibility |
| `name` | String | **required** | display name |
| `sku` | String | indexed | barcode/SKU search |
| `image` | String | — | product image URL |
| `description` | String | — | |
| `category` | ObjectId → `ProductCategory` | — | autopopulate |
| `price` | Number | `0` | **required** selling price; trusted server-side in POS |
| `costPrice` | Number | `0` | purchase cost |
| `stockQuantity` | Number | `0` | physical on-hand |
| `reservedQuantity` | Number | `0` | committed to draft/pending orders |
| `minStock` | Number | `0` | low-stock alert threshold |
| `unit` | String | `'pcs'` | unit of measure |
| `taxRate` | Number | `0` | tax percent |
| `trackStock` | Boolean | `true` | when false, stock is not checked/deducted |
| `allowBackorder` | Boolean | `false` | allow selling more than available |
| `station` | enum `kitchen\|barista\|counter` | `'kitchen'` | KDS routing target |
| `prepTime` | Number | `0` | estimated prep minutes |
| `modifierGroups[]` | array | `[]` | POS option picker; each `{name, required, multiple, min, max, options[]}` with `options` = `{name, priceDelta, isDefault}` |
| `createdBy`, `created`, `updated` | | | |

Virtual `availableQuantity` = `stockQuantity − reservedQuantity`; serialized in responses. Frontend page: `pages/Product` (entity `product`) at `/product`; config exposes read-only `reservedQuantity` / `availableQuantity`.

### 2.6 `ProductCategory` — `appModels/ProductCategory.ts`

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `removed`, `enabled` | Boolean | `false` / `true` | |
| `name` | String | **required** | |
| `description` | String | — | |
| `createdBy`, `created`, `updated` | | | |

Frontend page: `pages/ProductCategory` (entity `productcategory`) at `/productcategory`.

### 2.7 `InventoryStock` — `appModels/InventoryStock.ts`

Stock movement ledger. Every confirmed sale, return, or manual adjustment writes a movement here via `backend/src/services/stockService.ts`.

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `removed` | Boolean | `false` | soft delete |
| `product` | ObjectId → `Product` | **required**, indexed, autopopulate | |
| `type` | enum `in\|out\|adjustment` | **required**, indexed | movement direction |
| `quantity` | Number | **required**, min `0` | |
| `unitCost`, `costTotal` | Number | `0` | `costTotal = unitCost × quantity` |
| `reference`, `referenceModel` | String | `reference` indexed | e.g. invoice id / `Invoice` |
| `notes` | String | — | |
| `createdBy`, `created`, `updated` | | | `created` indexed |

Indexes: `{product:1, created:-1}`, `{referenceModel:1, reference:1}`. Custom controller overrides `create` (→ `stockService.adjustStock`), `list` (product name/SKU `$lookup` search), `search`, and `summary` (`{total, stockIn, stockOut, adjustments}`). Frontend page: `pages/InventoryStock` (entity `inventorystock`) at `/inventorystock`.

### 2.8 `POS` — `appModels/POS.ts`

Single register configuration; only one document may exist (`create` returns `409` otherwise).

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `removed`, `enabled` | Boolean | `false` / `true` | |
| `name` | String | **required** | register name |
| `type` | enum `coffee_shop\|pizza\|restaurant\|retail\|custom` | `'coffee_shop'` | drives sample menu + modifier groups |
| `config` | object | | `currency`, `taxRate`, `serviceChargeRate`, `receiptFooter`, `enableTips`, `tipPercentages`, `requireCustomer`, `printReceipt`, `cashDrawerCode` |
| `categories[]` | `{name, color, icon, sortOrder}` | `[]` | menu categories |
| `createdBy`, `created`, `updated` | | | |

Frontend page: `pages/POS` (entity `pos`) at `/pos`.

### 2.9 `POSOrder` — `appModels/POSOrder.ts`

Order lifecycle: `open → held/preparing → ready/served → completed/cancelled`; kitchen status `pending → in_progress → ready → served`.

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `posId` | ObjectId → `POS` | **required**, indexed | |
| `orderNumber` | Number | — | from `last_pos_order_number` |
| `orderType` | enum `dine_in\|takeaway\|delivery` | `'dine_in'`, indexed | |
| `table` | ObjectId → `POSTable` | — | autopopulate |
| `customer` | `{_id, name, phone}` | — | |
| `items[]` | array | `[]` | `{product, itemName*, quantity, basePrice, price, total, modifiers[], note, station, prepStatus}` |
| `subTotal`, `taxRate`, `taxTotal`, `serviceChargeRate`, `serviceCharge`, `discount`, `tip`, `total`, `currency` | Number | `0` | server-computed |
| `payments[]` | `{method, amount, ref}` | `[]` | `cash\|card\|mobile\|other` |
| `paidTotal` | Number | `0` | |
| `paymentStatus` | enum `unpaid\|partially\|paid` | `'unpaid'`, indexed | |
| `status` | enum `open\|held\|preparing\|ready\|served\|completed\|cancelled` | `'open'`, indexed | |
| `kitchenStatus` | enum `pending\|in_progress\|ready\|served` | `'pending'`, indexed | |
| `invoice` | ObjectId → `Invoice` | — | created on settlement |
| `shift` | ObjectId → `POSShift` | — | indexed |
| `loyaltyApplied`, `notes` | | | |
| `createdBy`, `created`, `updated` | | | `created` indexed |

### 2.10 `POSTable` — `appModels/POSTable.ts`

Floor-plan table.

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `posId` | ObjectId → `POS` | indexed | |
| `name` | String | **required** | |
| `number` | String | — | |
| `seats` | Number | `2` | |
| `section` | String | `'Main Floor'` | |
| `status` | enum `available\|occupied\|reserved\|cleaning` | `'available'`, indexed | synced by order workflow |
| `currentOrder` | ObjectId → `POSOrder` | — | |
| `shape` | enum `square\|round\|rectangle` | `'square'` | |
| `x`, `y` | Number | `0` | floor-plan coordinates |
| `createdBy`, `created`, `updated` | | | |

### 2.11 `POSShift` — `appModels/POSShift.ts`

Cash-drawer session; every settled order is tagged with the open shift.

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `posId` | ObjectId → `POS` | **required**, indexed | |
| `status` | enum `open\|closed` | `'open'`, indexed | |
| `openedBy`, `closedBy` | ObjectId → `Admin` | | autopopulate |
| `openedAt`, `closedAt` | Date | `Date.now` / — | |
| `openingFloat`, `closingCash`, `expectedCash`, `difference` | Number | `0` | |
| `totalSales`, `cashSales`, `cardSales`, `mobileSales`, `otherSales`, `tips`, `discounts`, `orders`, `cashDrops` | Number | `0` | recomputed on close |
| `notes` | String | `''` | |
| `createdBy`, `created`, `updated` | | | |

### 2.12 `POSLoyalty` — `appModels/POSLoyalty.ts`

Phone-based stamp-card loyalty; looked up by phone at checkout.

| Field | Type | Default | Notes |
| --- | --- | --- | --- |
| `posId` | ObjectId → `POS` | indexed | `{posId, phone}` compound index |
| `name`, `phone`, `email` | String | | phone indexed |
| `stamps`, `rewardThreshold`, `rewardsAvailable`, `totalRewards` | Number | `0` / `9` / `0` / `0` | |
| `totalOrders`, `totalSpent`, `lastOrderAt` | | | aggregated per sale |
| `favoriteItems[]` | String | `[]` | |
| `createdBy`, `created`, `updated` | | | |

---

## 3. Core models

### 3.1 `Admin` — single owner

```js
{
  removed: Boolean(false), enabled: Boolean(false),
  email: String(lowercase, trim, required),
  name: String(required), surname: String, photo: String,
  created: Date,
  role: { type: String, default: 'owner', enum: ['owner'] }
}
```

`photo` stores an img402 free-API public CDN URL (e.g. `https://i.img402.dev/<id>.png`) uploaded via the admin profile page; nothing is written to local disk.

No `Role`/`Permission` collection; no multi-user UI. `frontend/src/forms/AdminForm.tsx` still lists older roles (`admin`, `manager`, `employee`, `create_only`, `read_only`) but is unused.

### 3.2 `AdminPassword`

| Field | Notes |
| --- | --- |
| `user` | ObjectId → `Admin`, required, **unique** |
| `password`, `salt` | required; hash = `bcrypt(salt + password)` |
| `emailToken`, `resetToken`, `resetTokenExpires` | password reset / verification; reset tokens are crypto-random, single use, and expire 15 minutes after issuance |
| `emailVerified` | default `false`; setup sets `true` |
| `authType` | default `'email'` |
| `sessionVersion: Number` | default `0`; bumped on password reset. Tokens carry the version they were issued for, and login only appends a session while the stored version still matches, closing the reset/login race |
| `loggedSessions: [String]` | **JWT whitelist** — a token works only while present here and its `sessionVersion` matches; logout removes it, reset replaces the whole array |

Methods `generateHash(salt, password)` and `validPassword(salt, userpassword)` exist; login uses `bcrypt.compare` directly in `authUser.ts`.

### 3.3 `Setting`

```js
{
  removed: false, enabled: true,
  settingCategory: String(lowercase, required),
  settingKey: String(lowercase, required),
  settingValue: Mixed,
  valueType: String(default 'String'),
  isPrivate: Boolean(default false),
  isCoreSetting: Boolean(default false)
}
```

No unique index on `settingKey` — duplicate keys are possible if setup is run twice. `listAll` hides `isPrivate` settings.

### 3.4 `Upload`

Stores file metadata (`modelName`, `fieldId`, `fileName`, `fileType`, `isPublic`, `userID`, `isSecure`, `path`, `created`). Unused in current routes and registered as `mongoose.model('Upload ', ...)` with a trailing space — avoid using it until fixed.

---

## 4. Setting catalog (seeded by `backend/src/setup/defaultSettings/*.json`)

### 4.1 `appSettings.json` (settingCategory `app_settings`)

| Key | Default | Purpose |
| --- | --- | --- |
| `idurar_app_date_format` | `DD/MM/YYYY` | dayjs/moment format used by UI and PDFs |
| `idurar_app_language` | `en_us` | language selector value (not yet wired to dictionaries) |
| `idurar_app_country`, `idurar_app_timezone`, `idurar_app_email`, `idurar_app_company_email` | `null` | business identity |
| `idurar_app_has_mutli_branch` | `false` | flag only; no branch logic |
| `idurar_app_industry` | `default` | unused in current UI |
| `idurar_app_early_access` | `false` | unused in current UI |

### 4.2 `companySettings.json` (settingCategory `company_settings`)

`company_name`, `company_logo`, `company_icon`, `company_address`, `company_state`, `company_country`, `company_email`, `company_phone`, `company_website`, `company_tax_number`, `company_vat_number`, `company_reg_number`, `company_bank_account`. Logo/icon (`valueType: "image"`) store an img402 free-API public CDN URL (e.g. `https://i.img402.dev/<id>.png`) uploaded via `/settings` → Company Logo; seed defaults to `public/uploads/setting/company-logo.png`.

### 4.3 `financeSettings.json` (settingCategory `finance_settings`)

| Key | Default | Use |
| --- | --- | --- |
| `last_invoice_number` | `0` | incremented by `invoiceController/create.ts` |
| `last_quote_number` | `0` | used by quote form (module present; page route broken in this snapshot) |
| `last_offer_number`, `last_payment_number` | `0` | reserved counters |
| `invoice_prefix` | `inv-` | display prefix |
| `quote_prefix`, `offer_prefix`, `payment_prefix` | `qot-`, `ofr-`, `pym-` | display prefixes |

### 4.4 `moneyFormatSettings.json` (settingCategory `money_format_settings`)

`default_currency_code` (`USD`), `currency_name` (`US Dollars`), `currency_symbol` (`$`), `currency_position` (`before`|`after`), `decimal_sep` (`.`), `thousand_sep` (`,`), `cent_precision` (`2`), `zero_format` (`false`).

### 4.5 `invoiceSettings.json` / `quoteSettings.json`

`invoice_show_product_tax`, `invoice_load_default_client`, `invoice_pdf_footer`, `invoice_status`; `quote_show_product_tax`, `quote_load_default_client`, `quote_status`, `quote_pdf_footer`.

### 4.6 `clientSettings.json`

`client_type`, `client_status`, `client_source`, `client_category`, `invoice_default_client_type`, `quote_default_client_type`, `pos_default_client_type`, `pos_default_client`.

### 4.7 `setupConfig.json` (legacy, not loaded at boot)

Contains `setupCategory/setupKey/setupValue` records for `idurar_app_version`, `idurar_app_unique_id`, `use_env_database`, `DATABASE`, `JWT_SECRET`, domain/email/country/timezone, licence fields, `idurar_setup_done`, `NODE_ENV`, `idurar_maintenance_mode`, `idurar_load_default_settings`, `idurar_load_demo_data`. **Do not edit this file expecting runtime effect** — it uses a different schema and no code reads it.

---

## 5. How settings flow through the stack

```mermaid
sequenceDiagram
  participant DB as MongoDB Setting
  participant API as Express
  participant Redux as settings slice
  participant LS as localStorage.settings
  participant UI as useMoney/useDate/forms
  participant PDF as pdfController

  API->>DB: GET /api/setting/listAll (removed:false, isPrivate:false)
  DB-->>API: Setting rows
  API-->>Redux: rows → group by settingCategory
  Redux->>LS: mirror JSON
  Redux->>UI: selectors (money_format_settings, app_settings, ...)
  UI->>API: PATCH /api/setting/updateManySetting or updateBySettingKey
  API->>DB: bulkWrite / findOneAndUpdate
  PDF->>DB: loadSettings() flatten to {key:value} at download time
```

Important asymmetries:

- Frontend uses cached settings; another browser's changes are not reflected until settings reload.
- Backend PDF rendering reads MongoDB directly, so PDFs use fresh settings.
- `updateBySettingKey` rejects any falsy `settingValue` (`false`, `0`, `''`, `null`, `undefined`) with 202 — use `updateManySetting` for those, though see its response caveat below.
- `updateManySetting` includes falsy values in `bulkWrite`, but its success check uses legacy `result.nMatched` rather than current `matchedCount`; it can return 404 **after** applying updates. Verify persisted state.
- `increaseBySettingKey` uses `$inc` and silently returns `null` on error; it is fire-and-forget in invoice create.

---

## 6. Money, date, and number formatting

### Backend

`backend/src/settings/useMoney.ts` and `useDate.ts` receive a flattened settings map:

```js
const { moneyFormatter, amountFormatter } = useMoney({ settings });
moneyFormatter({ amount: 1234.5 });  // "$ 1,234.50" with defaults
const { dateFormat } = useDate({ settings }); // "DD/MM/YYYY"
```

`helpers.ts → calculate` wraps `currency.js`: `add`, `sub`, `multiply`, `divide`. Used in invoice/payment controllers and PDFs to avoid float drift.

### Frontend

`frontend/src/settings/useMoney.ts` mirrors this via Redux selectors (with `localStorage.settings` fallback), adding `moneyRowFormatter` and `currencyFormat`. `useDate.ts` falls back to `'DD/MM/YYYY'`. `utils/calculate.ts` mirrors the arithmetic helpers.

**Rule:** never hand-format money with `Number.toFixed()` in new code; use these helpers so setting changes apply everywhere.

### Numbering

`financeSettings.json` holds counters. Invoice create increments `last_invoice_number`; the frontend invoice form reads the setting for its next number. `middlewares/inventory/generateUniqueNumber.ts` offers an alternative `DDMMYY + random + padded counter` format but is not wired into any route.

---

## 7. Data integrity notes and traps

| Issue | Impact | Recommendation |
| --- | --- | --- |
| `Setting.settingKey` not unique | duplicate settings after repeated setup | Add a unique index after deduplicating. |
| `setup.ts` inserts settings with `insertMany` unconditionally | re-running setup duplicates rows | Guard on existing admin/settings or make setup idempotent. |
| Generic `summary.ts` is broken (checks `.length` on a number) | always 203 | All current entities override it; override any new entity's summary too. |
| Generic `listAll` / `list` return 203 with `success:false` on empty | UI treats as no results; fine, but inconsistent | Normalize if you add new consumers. |
| Query-string field names and search terms are untrusted | operator injection and ReDoS risk | Build conditions with the helpers in `backend/src/utils/queryParams.ts`; never put `req.query` values straight into a query or `RegExp`. |
| Download route ignores `removed` | soft-deleted invoices remain downloadable by URL | Add `removed:false` to `downloadPdf.ts`. |
| `createdBy` not set by generic create | new entities lack ownership | Set it in a custom create handler. |
| `Payment.pdf` not in schema | filename not persisted | Add the path to the schema if PDFs are needed. |

---

## 8. Backup-relevant data surface

A complete backup must include:

1. MongoDB collections: `admins`, `adminpasswords`, `settings`, `clients`, `invoices`, `payments` (plus any new entity collections).
2. `backend/src/public/uploads/**` (logos, photos).
3. `backend/src/public/download/**` (generated PDFs — regenerable, but cheap to keep).
4. Configuration: `backend/.env` (or `.env.local`) and `frontend/.env` (contains the backend origin).

See [11-deployment-operations.md](./11-deployment-operations.md) for commands and schedules, and [10-solo-owner-operations.md](./10-solo-owner-operations.md) for owner-level hygiene.
