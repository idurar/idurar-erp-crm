# 12 — Troubleshooting & Known Gaps

This document records defects and boundary conditions in this repository snapshot (`4.1.0`, HEAD `e935dec1`). It is intentionally blunt: several checked-in paths do not work until you patch them. Deployment steps are in [11-deployment-operations.md](./11-deployment-operations.md); architecture boundaries are in [01-architecture.md](./01-architecture.md).

> Rule: when a fix changes a convention or endpoint, update the matching doc in this set in the same commit (see the Documentation section in [../README.md](../README.md)).

---

## 1. Immediate blockers in this checkout

### 1.1 Frontend cannot boot: undefined route components

`frontend/src/router/routes.tsx` references `Quote`, `QuoteCreate`, `QuoteRead`, `QuoteUpdate`, `PaymentMode`, and `Taxes` without declaring them. JSX evaluates those identifiers when the module loads, so the browser throws a `ReferenceError` before React renders. `npm run build` may still succeed because Vite does not execute the module at build time.

**Fix options**

1. **Working workaround:** remove the `/quote*`, `/payment/mode`, and `/taxes` route objects until real pages exist. Also remove or hide the corresponding sidebar links in `frontend/src/apps/Navigation/NavigationContainer.tsx`.
2. **Placeholder fix:** map them to an existing page temporarily:

```jsx
const Quote = lazy(() => import('@/pages/NotFound'));
const QuoteCreate = Quote;
const QuoteRead = Quote;
const QuoteUpdate = Quote;
const PaymentMode = Quote;
const Taxes = Quote;
```

3. **Real implementation:** add the missing page modules and lazy imports. This is a feature project, not a patch: backend `Quote`, `PaymentMode`, and `Taxes` models/controllers are also absent in this snapshot.

### 1.2 `npm run setup` (resolved)

`setup.ts` now delegates to `installer.ts`, which no longer depends on `PaymentMode`/`Taxes`. It takes a MongoDB lock, creates the owner and seeds the default settings, and **rolls everything back** (owner, password, any half-inserted settings, lock) if a write fails, so a failed run can simply be repeated. Exit codes: `0` on success, `1` on any failure (missing `DATABASE`, unreachable MongoDB, already installed, ...). Covered by `backend/test/setup/` (see [00-first-time-setup.md](./00-first-time-setup.md) §10).

### 1.3 `npm run reset` (resolved)

`reset.ts` deletes `Admin`, `AdminPassword`, `Setting` and the setup lock, and masks the `DATABASE` password in its error output. It is still destructive: never run it against live data.

### 1.4 `npm run upgrade` fails: missing script

`backend/package.json` points `upgrade` at `src/setup/upgrade.js`, which is not present. Replace it with a real migration runner or remove the script. There is no migration framework in this snapshot.

---

## 2. Symptom → cause → fix

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Blank screen; console shows `Quote is not defined` or similar | Undefined identifiers in `routes.tsx` (§1.1) | Remove/stub the quote, payment-mode, and taxes routes; restart Vite. |
| `Cannot find module './src/setup/upgrade.js'` | Broken `upgrade` script (§1.4) | Replace/remove script; write an explicit migration if needed. |
| Other `/api` calls return `503` with `setupRequired:true` | `DATABASE` env var is not set | Set `DATABASE` (and `JWT_SECRET`) in the environment, restart. |
| `GET /api/setup/status` returns 503 with `connected:false` | A URL is configured but MongoDB is unreachable | Check the URI, network/Atlas IP allowlist, and server logs; re-submit setup with a working URL if needed. |
| Mongo connection error; API logs mention checking `.env` | `DATABASE` unset/wrong, Atlas IP not whitelisted, DB unreachable | Set `DATABASE` in `backend/.env` or `.env.local`; remember `.env` wins duplicate keys; verify with `mongosh "$DATABASE"`. |
| `401` with `jwtExpired:true` on every API call | Missing token, token not in `loggedSessions`, user removed, or `JWT_SECRET` rotated | Log in again; confirm `Authorization: Bearer <token>` in DevTools; ensure all instances use the same secret. |
| `500` with `jwtExpired:true` | **Invalid/expired JWTs throw in `jwt.verify`; current catch returns 500, not 401.** | Frontend still logs out; check JWT expiry/signature and token shape; harden `isValidAuthToken` to return 401 for verify failures. |
| Login works once, then all tabs log out | Logout removes the current token from `loggedSessions`; another tab may still hold an old token | Log in again in that tab; consider pruning old sessions on login. |
| Password reset for an unknown email returns `200` | `forgetPassword` intentionally returns the same generic success for registered and unknown addresses; no token or email is produced for unknown ones | Expected behavior; it prevents account enumeration. Check the address and server mail logs, not the response. |
| `POST /api/resetpassword` returns `403` | Missing, expired, mismatched, already-used, or pre-reset session tokens all fail | Request a new reset link; tokens expire after 15 minutes and are single-use. |
| `POST /api/resetpassword` returns `409` | `userId` is not a 24-character hex id, or Joi rejected the body | Use the `userId` exactly as sent in the reset link. |
| Password-reset calls return `429` for every client | The shared 20 requests / 15 min limit is keyed on `req.ip`, and `TRUST_PROXY` does not match the reverse-proxy chain | Set `TRUST_PROXY` to the hop count or trusted proxy addresses; use `0` only when the API is directly exposed. |
| Reset-email link points to `cloud.idurarapp.com` | `backend/src/settings/useAppSettings.ts` hardcodes the base URL | Change it to your deployment origin; also set `RESEND_API`. |
| Settings value `false`, `0`, or `''` will not save | `updateBySettingKey` rejects falsy values with `if (!settingValue)` | Fix the guard (§3.3) or use `PATCH /api/setting/updateManySetting`. On `updateManySetting`, verify persisted value because `nMatched`/`matchedCount` handling can still produce 404 after a successful write. |
| Labels appear as Title Case instead of dictionary text | `useLanguage.ts` has the dictionary lookup commented out | Re-enable translation lookup (§3.2) or accept the fallback. Backend PDF language is also hardcoded to `en_us`. |
| `/` shows the invoice list, not a dashboard | `DashboardModule` exists but `routes.tsx` maps `/` to `Invoice` | Route `/` to `DashboardModule/index.tsx` if desired. |
| Quote/sidebar links crash or 404 | Route components missing; no `Quote` model/controller | Remove links or implement the feature end-to-end. |
| PDF download returns `Model 'X' does not exist` | Model was not registered; backend started from wrong cwd; model truly absent | Start from `backend/`; confirm `mongoose.models`; add model + `src/pdf/<Model>.pug` + `pugFiles` entry. |
| PDF generation fails with `ENOENT` writing output | `src/public/download/<entity>/` does not exist; no directory is created | `mkdir -p backend/src/public/download/invoice backend/src/public/download/payment` (and `offer`/`quote` for those types), or add `fs.mkdirSync(..., {recursive:true})`. |
| PDF download fails with OpenSSL/PhantomJS errors | `html-pdf` compatibility issue | Keep `OPENSSL_CONF='/dev/null'` in backend `.env`; use supported Node 20; test from `backend/`. |
| Deleted invoice PDF still downloads | `downloadPdf.ts` queries only by `_id`, ignoring `removed` | Add `removed:false` to the query (§3.5). |
| `summary` endpoint always returns `203 Collection is Empty` | Generic `summary.ts` checks `.length` on a number from `countDocuments` | Override `summary` in the entity controller or fix the count check (§3.6). |
| Uploaded image 404 under `/public/...` | Wrong `FILE_BASE_URL`, missing directory, or file saved elsewhere | Check `VITE_FILE_BASE_URL`, `backend/src/public/uploads/<entity>`, and the stored path; create the directory before upload. |
| Uploaded file posted as JSON/base64 unexpectedly | Routes trust client-declared MIME and have weak validation | Add size/extension checks and proper multipart handling; see [07-authentication-and-security.md](./07-authentication-and-security.md). |
| Production SPA calls `http://your_backend_url_server.com/api/` | Committed `frontend/.env` placeholder was baked into the build | Set `VITE_BACKEND_SERVER` (with trailing `/`) and rebuild. |
| `/download` or `/public` fails in dev while `/api` works | Vite proxy only covers `/api` | Use absolute backend URLs (default dev config) or add proxy entries; see [11-deployment-operations.md](./11-deployment-operations.md). |
| Duplicate settings after setup | `Setting` has no unique index and setup uses `insertMany` | Deduplicate manually and add a unique index on `settingKey`; never re-run setup on live data. |
| New custom entity has no `createdBy` | Generic create handler does not set it | Add a custom `create` handler using `req.admin._id`; see [08-extend-entity-playbook.md](./08-extend-entity-playbook.md). |
| `Payment.pdf` filename disappears after save | `Payment` schema has no `pdf` path, so strict Mongoose drops it | Add the field to the schema or stop writing it. PDF can still regenerate from the Payment row. |
| Negative payment amounts are accepted | Custom payment handlers reject only `amount === 0`; `Payment.amount` has no `min:0` | Add schema and controller checks for finite nonnegative amounts. |
| `npm run production` appears to do nothing | Script only sets `NODE_ENV=production` and exits | Start with `npm start` or your process manager. |
| Password reset accepts a very short password via API | `resetPassword.ts` only requires nonempty `password`; UI enforces min 8 | Add `Joi.string().min(8).required()`. |
| ESLint/build warnings about engines | Local Node/npm differ from backend `20.9.0`/`10.2.4` or frontend `22.12.0`/`11.20.0` | Use the declared versions; `npm ci` from each package directory. |
| Nothing happens when a new model is added | Backend not restarted or started from repo root | Restart from `backend/` so glob discovery runs. |
| POS register shows "POS not found" / empty menu | No `POS` document initialized for that register | `POST /api/pos/initialize-sample` (or `/api/pos/:id/initialize-sample`) to seed, then reload `/pos/:id`. See [14-point-of-sale.md](./14-point-of-sale.md). |
| `GET /api/pos/:id/menu` returns no categories/products | No `ProductCategory` / `Product` documents linked to categories | Seed via `initialize-sample`, or create categories + products under `/productcategory` and `/product`. |
| Inventory stock `create` returns `400` `INSUFFICIENT_STOCK` | Not enough `availableQuantity` (`stockQuantity − reservedQuantity`) and `allowBackorder` is disabled | Stock in first (`POST /api/inventorystock/create` with `type: 'in'`), enable `allowBackorder` on the product, or reduce the quantity. |

---

## 3. Patch recipes

These are minimal fixes for local development. Test on a scratch database and commit the change with a regression test where possible.

### 3.1 Make the frontend boot

Remove the dead route objects from `frontend/src/router/routes.tsx`, or map them to `NotFound` as shown in §1.1. Then hard-reload and confirm the console has no `ReferenceError`.

### 3.2 Restore exact translations

`frontend/src/locale/useLanguage.ts` currently builds Title Case labels from the key and stores them in `localStorage.lang`. Replace the disabled lookup with a real one:

```jsx
import lang from './translation/translation';

const getLabel = (key) => {
  const lowerCaseKey = key
    .toLowerCase()
    .replace(/[^a-zA-Z0-9]/g, '_')
    .replace(/ /g, '_');

  const dictionary = lang['en_us'] || {};
  if (dictionary[lowerCaseKey]) return dictionary[lowerCaseKey];

  // existing fallback: Title Case conversion
  return key.replace(/_/g, ' ').split(' ').map((w) => w[0].toUpperCase() + w.substring(1)).join(' ');
};
```

For PDF text, update `backend/src/locale/useLanguage.ts`; it currently hardcodes `en_us` regardless of the `idurar_app_language` setting.

### 3.3 Allow falsy setting values

The API route uses `backend/src/controllers/coreControllers/settingController/updateBySettingKey.ts` (shown here); `backend/src/middlewares/settings/updateBySettingKey.ts` has the same guard but is not called by `coreApi.ts`:

```js
// settingController/updateBySettingKey.ts
if (!settingKey) {
  return res.status(202).json({ success: false, result: null, message: 'No settingKey provided' });
}
if (settingValue === undefined) { // do not use !settingValue
  return res.status(202).json({ success: false, result: null, message: 'No settingValue provided' });
}

// middlewares/settings/updateBySettingKey.ts instead returns null on the same invalid input
```

This keeps `false`, `0`, `''`, and `null` valid. Alternatively use `updateManySetting`, which accepts an array of `{settingKey, settingValue}` (but currently returns a misleading 404 after applying it).

### 3.4 Password-reset error handling

`forgetPassword.ts` now checks for a missing user before touching `AdminPassword` and returns the same generic `200` for unknown addresses, without generating a token or sending mail, so the endpoint cannot be used for account enumeration. `resetPassword.ts` validates `userId` as a 24-character hex id before querying, so malformed ids return 409 instead of a Mongoose cast error. Keep both properties when changing these controllers.

Also replace `useAppSettings()`'s hard-coded email/base URL with deployment values.

### 3.5 Respect soft delete in PDF downloads

In `backend/src/handlers/downloadHandler/downloadPdf.ts`:

```js
const result = await Model.findOne({ _id: id, removed: false }).exec();
```

Consider requiring auth or signed URLs for `/download/*`; it is currently public.

### 3.6 Fix generic summary

In `backend/src/controllers/middlewaresControllers/createCRUDController/summary.ts`:

```js
if (countAllDocs > 0) { // not countAllDocs.length
  return res.status(200).json({ success: true, result: { countFilter, countAllDocs }, message: 'Successfully count all documents' });
}
```

All current app entities override `summary`; add an override for any new entity.

### 3.7 Harden CORS and add login throttling

In `backend/src/app.ts`:

```js
const cors = require('cors');
const rateLimit = require('express-rate-limit');

app.use(cors({ origin: ['https://erp.example.com'], credentials: true }));

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true });
app.use('/api/login', loginLimiter);
app.use('/api/forgetpassword', loginLimiter);
```

Then rebuild/restart and test from the real SPA origin. See [07-authentication-and-security.md](./07-authentication-and-security.md) for the full checklist.

---

## 4. Diagnostic playbook

### 4.1 Baseline

```bash
cd /path/to/idurar-erp-crm
git rev-parse --short HEAD
git status --short
node -v && npm -v
```

Expected versions per `package.json`: Node `20.9.0`, npm `10.2.4`.

### 4.2 Backend

```bash
cd backend
npm run dev

# unauthenticated API call should return 401 jwtExpired:true
curl -i http://localhost:8888/api/invoice/list

# login envelope
curl -s -X POST http://localhost:8888/api/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@admin.com","password":"admin123"}'

# direct database checks (mongosh)
db.admins.find({}, { email: 1, role: 1, enabled: 1 });
db.adminpasswords.find({}, { emailVerified: 1, loggedSessions: 1 });
db.settings.find({ settingKey: { $in: ['last_invoice_number', 'idurar_app_language'] } });
```

Check the console for `Express running → On PORT : 8888`. If glob discovery silently registers nothing, confirm you started from `backend/`.

### 4.3 Frontend

```bash
cd frontend
npm run dev
```

In browser DevTools:

- **Console:** look for `ReferenceError` from `routes.tsx`, missing module errors, or CORS blocks.
- **Network:** confirm `GET /api/...` carries `Authorization: Bearer ...` and that `VITE_BACKEND_SERVER`-derived URLs are correct.
- **Application → Local Storage:** inspect `auth` and `settings`; stale settings can mask fixes. Clear them and reload when testing.

For production builds:

```bash
cd frontend
npm run build
grep -R "your_backend_url_server" dist/assets || true
```

If the placeholder is still present, the wrong env file was used at build time.

### 4.4 Files and PDFs

```bash
find backend/src/public -maxdepth 3 -type f | head -50
curl -i http://localhost:8888/download/invoice/invoice-<id>.pdf
curl -i http://localhost:8888/public/uploads/setting/<file>
```

---

## 5. Known gaps and boundaries

These are not simple bugs; they are properties of the current design.

| Area | Current state | Consequence |
| --- | --- | --- |
| Features | Only `Client`, `Invoice`, `Payment` models and generated routes exist. Quote/Offer/PaymentMode/Taxes are referenced by routes/setup but absent. | Those UI paths cannot work without implementation. |
| Identity | `Admin.role` enum is `['owner']`; no staff, roles, permissions, or tenant keys. | One login controls everything; see [07-authentication-and-security.md](./07-authentication-and-security.md). |
| Audit | `createdBy` exists on business records; no audit collection for edits/deletes/settings. | Cannot attribute changes beyond authorship. |
| Recurring invoices | `Invoice.recurring` is a stored enum only. | No scheduler generates invoices. |
| Email | Invoice/payment `sendMail` endpoints are premium stubs. | Send PDFs manually or implement the handlers. |
| i18n | Frontend dictionary lookup disabled; backend locale hardcoded `en_us`. | Exact copy requires code changes. |
| Security | CORS reflects any origin; setup and password-reset routes are rate-limited but login is not; `/download` and `/public` are public; errors can leak messages. | Harden before real deployment. |
| Testing / CI | Backend `npm test` (node:test) covers first-time setup against a real MongoDB plus route/model/CRUD characterization; no CI workflow runs it. Existing `.github/workflows` contains CodeSee and repository-stats tooling only. | Run `npm test` locally before changes; add a CI job. |
| Config | `setupConfig.json` uses a different schema and is never loaded at runtime. | Editing it has no effect. |
| Migrations | `upgrade.js` missing; setup is not idempotent. | Upgrades are manual; see [11-deployment-operations.md](./11-deployment-operations.md). |

---

## 6. Test recommendations

The backend has a `node:test` suite (`cd backend && npm test`); first-time setup, the wizard API and the CLI scripts are covered end to end against a real MongoDB (`backend/test/setup/`). **Recommendation:** extend it with the remaining areas below before making behavioural changes.

Minimum valuable coverage:

1. **Backend auth**
   - login returns a token and adds it to `loggedSessions` only while `sessionVersion` is current;
   - logout removes only the presented token;
   - requests with missing/unknown tokens return 401 `jwtExpired:true`, and invalid/expired JWTs return 401 after fixing the current 500 (§2);
   - unknown-email password reset returns the same generic 200 as a known address, with no token stored and no email sent;
   - a login racing a password reset cannot append a pre-reset session.
2. **CRUD conventions**
   - create/read/update/list/filter/search/delete work for a generic entity;
   - deleted records disappear from all `removed:false` queries;
   - custom controllers export a complete method object and override broken `summary`.
3. **Business math**
   - invoice item totals and tax are recomputed server-side;
   - payment create/update/delete adjusts invoice `credit` and `paymentStatus`;
   - overpayment is rejected.
4. **Settings**
   - `false`, `0`, and `''` persist through `updateBySettingKey`;
   - money/date helpers reflect changed settings;
   - repeated setup does not duplicate rows (covered by `backend/test/setup/`).
5. **Downloads**
   - PDF downloads for invoice/payment produce a file in the expected directory;
   - soft-deleted documents are not downloadable after the fix;
   - missing model/id returns 404/400 rather than 500.
6. **Frontend boot**
   - app renders with no `ReferenceError` from `routes.tsx`;
   - every sidebar link resolves to a defined route;
   - `translate()` returns dictionary copy after the lookup fix.
7. **Deployment smoke**
   - `npm ci` and `npm run build` pass with clean installs;
   - built bundle contains the correct API origin;
   - `/api`, `/download`, and `/public` are reachable through the reverse proxy.

Suggested tooling: Node's built-in test runner or Vitest for backend units, Supertest for HTTP routes, and Playwright for one full owner journey (login → invoice → PDF → payment). Pin Node/npm in CI to the versions in `package.json`.

---

## 7. Recommended fix order

1. Make the frontend boot (§1.1, §3.1) — nothing else can be verified until this is done.
2. Repair the upgrade script (§1.4); setup/reset already work (§1.2–1.3).
3. Apply the security fixes: CORS allowlist, rate limiting, sanitized errors, `removed` check on downloads.
4. Fix settings falsy values, password-reset null check, and translation lookup.
5. Add regression tests and a CI smoke job.
6. Then plan feature work (quotes, roles, tenancy, scheduler, email) using the playbooks in [08-extend-entity-playbook.md](./08-extend-entity-playbook.md) and [09-customization-playbook.md](./09-customization-playbook.md).
