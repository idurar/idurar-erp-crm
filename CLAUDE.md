# CLAUDE.md — IDURAR ERP/CRM (Solo-Owner Edition)

This file is the project instruction set for AI assistants (Claude Code and similar) working in this repository. It describes how the system is built, how to change it safely, and the conventions that must be preserved. Read it before editing anything. Deeper reference lives in `doc/` (see the Documentation section in `README.md`).

---

## 0. Project identity

- **Product:** IDURAR ERP/CRM v4.1.0, single-tenant, single-admin (the business owner).
- **Shape:** one owner, one company, one MongoDB database. No tenants, no staff roles, no branch ACL in the access layer. `Admin.role` enum contains only `'owner'`.
- **Stack:**
  - Backend: Node 20, **Express 5**, Mongoose 8, Joi, JWT + bcryptjs, Pug + `html-pdf`, multer/express-fileupload. `@` alias → `src`.
  - Frontend: **React 19**, Vite **8**, Ant Design 6, Redux Toolkit, React Router 6, TypeScript 5 (strict typecheck, `noEmit`).
- **Ports:** SPA `:3000`, API `:8888`.
- **Default login (setup):** `admin@admin.com` / `admin123` (CLI setup) or the credentials you entered in the setup wizard — change immediately; demo guard blocks password change while email is the default. See `doc/00-first-time-setup.md`.
- **Trust boundary:** only `/api/login`, `/api/forgetpassword`, `/api/resetpassword`, `/public/*`, `/download/*` are unauthenticated. Everything else under `/api` goes through `isValidAuthToken`.

**Design rule:** never advertise multi-tenancy or role-based access. If the owner asks for staff/multi-business, implement it deliberately (see `doc/07-authentication-and-security.md` §6) — do not assume it exists.

---

## 1. Commands (always run from the right directory)

```bash
# Backend (run from backend/; env files live here, globs are module-relative)
cd backend
npm install
npm run dev        # tsx watch, API :8888, ignores public/
npm run start      # IDURAR_BUILD=dist node dist/server.js
npm run setup      # creates owner + settings (see `doc/00-first-time-setup.md`)
npm run reset      # destructive: deletes admin/password/settings (see `doc/00-first-time-setup.md`)
npm run build      # tsc → dist/ + copy Pug templates and public assets
npm run typecheck  # strict tsc --noEmit
npm test           # node:test characterization tests

# Frontend
cd frontend
npm install
npm run dev        # Vite :3000, /api proxied to :8888
npm run build
npm run typecheck  # tsc --noEmit, strict
npm test           # Vitest characterization tests
npm run lint
```

**Caveat:** all backend sources are TypeScript. `npm run dev` runs `src/` via `tsx watch`; `npm run build` emits CommonJS to `dist/`, and `npm start` runs the built app. `npm run setup`/`reset` use `tsx` and require `PaymentMode` and `Taxes` models that are absent in this snapshot; `npm run upgrade` points to a missing script. Test setup on a scratch DB first. See `doc/00-first-time-setup.md` for the full setup flow and `doc/12-troubleshooting-and-known-gaps.md` for known gaps.

**Env precedence:** backend loads `.env` first, then `.env.local` (dotenv does not overwrite), so `.env` wins on duplicate keys; `.env.local` only fills missing keys. Frontend uses Vite build-time `VITE_*` vars.

**Node version:** backend exits if Node major < 20 (`backend/src/server.ts`); frontend engines declare Node 22. Run from `backend/` for the API and `frontend/` for the SPA.

**Runtime alias:** `backend/src/registerAliases.ts` maps `@` to `src/` in dev and `dist/` in the built app; TypeScript `paths` are compile-time only. Keep CommonJS `require`/`module.exports` at runtime boundaries (model discovery, controller factories, alias bootstraps).

---

## 2. Directory map

```
backend/src/
  server.ts            # bootstrap: dotenv, mongoose, glob models, listen
  app.ts               # middleware + router mounting
  routes/coreRoutes/   # auth, admin/setting APIs, downloads, public files
  routes/appRoutes/appApi.ts   # generated CRUD routes for appModels
  controllers/coreControllers/ # adminAuth, adminController, settingController, setup
  controllers/appControllers/  # per-entity custom controllers (Invoice, Payment, Client)
  controllers/middlewaresControllers/ # reusable CRUD + auth factories
  models/appModels/    # business entities → auto REST routes (one file = one entity)
  models/coreModels/   # Admin, AdminPassword, Setting, Upload
  models/utils/index.ts # convention engine (entity discovery)
  middlewares/         # settings, numbering, uploads, serverData
  settings/            # useMoney, useDate, useAppSettings
  handlers/            # catchErrors, notFound, productionErrors, PDF download
  pdf/                 # Pug templates: Invoice, Offer, Quote, Payment
  locale/              # backend translations used in PDFs/emails
  setup/               # setup.ts, reset.ts, defaultSettings/*.json
  public/              # uploaded images + generated PDFs
frontend/src/
  main.tsx → RootApp.tsx  # BrowserRouter + Provider + Suspense
  apps/            # IdurarOs (auth gate), ErpApp (shell), Header, Navigation
  router/          # routes.tsx, AppRouter, AuthRouter
  pages/           # screen-level config + composition
  modules/         # CrudModule, ErpPanelModule, InvoiceModule, AuthModule...
  components/      # DataTable, DynamicForm consumers, modals, side panel
  forms/           # hand-built forms (Invoice, Payment, Login, Settings...)
  context/         # crud/advancedCrud/erp/appContext/profileContext
  redux/           # store, rootReducer, slices, storePersist
  request/         # axios wrapper, error/success handlers
  settings/        # useMoney, useDate (mirror of backend)
  style/           # app.css + partials, logo assets
  locale/          # useLanguage + translation/en_us.ts
```

---

## 3. The three convention engines (learn these first)

### 3.1 Entity → route generation (backend)
`backend/src/models/utils/index.ts` scans `src/models/appModels/**/*.{js,ts}`. For `Widget.ts`:
- `entity` (URL): `widget`
- `modelName`: `Widget`
- `controllerName`: `widgetController`

`backend/src/routes/appRoutes/appApi.ts` mounts nine routes per entry:
`POST /widget/create`, `GET /widget/read/:id`, `PATCH /widget/update/:id`, `DELETE /widget/delete/:id`, `GET /widget/search`, `GET /widget/list`, `GET /widget/listAll`, `GET /widget/filter`, `GET /widget/summary`.
Conditionally adds `POST /widget/mail` (invoice|quote|payment) and `GET /widget/convert/:id` (quote).

**Filename is the API contract.** Multiword names are lowercased without separators: `SalesOrder.ts` → `/salesorder`. Renaming a model file silently changes the public API and breaks frontend `entity` strings.

### 3.2 Controller resolution (backend)
`backend/src/controllers/appControllers/index.ts` globs directories under `src/controllers/appControllers/*/**/`. Custom controller dir names must equal `<entity>Controller` (e.g. `projectController`). For entries without a custom controller it calls `createCRUDController(modelName)`.

Custom controller pattern (export the *object*, not the factory):
```js
const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');
function modelController() {
  const Model = mongoose.model('Project');
  const methods = createCRUDController('Project'); // inherit all nine
  methods.create = (req, res) => create(Model, req, res);
  methods.summary = (req, res) => summary(Model, req, res);
  return methods;
}
module.exports = modelController();
```
Rules: keep the full method set (start from `createCRUDController`), filter `removed:false` everywhere, set `createdBy: req.admin._id` on create, use `helpers.calculate` for money, wrap new manual routes with `catchErrors()`.

### 3.3 Config-driven CRUD UI (frontend)
`frontend/src/pages/Customer/index.tsx` is the reference. A `fields` map + `config` object drives `CrudModule` + `DynamicForm` + `DataTable` (via `dataForTable`). Adding a field to `fields` and the backend schema is usually enough for simple entities.

---

## 4. Conventions and invariants (do not break)

- **Soft delete:** generic delete sets `removed:true`; almost every query filters `removed:false`. Forgetting that filter in a custom controller resurrects deleted data.
- **Server-side money math:** invoice totals are recalculated on create/update; never trust client totals. Use `helpers.calculate`.
- **`createdBy`** on `Client`, `Invoice`, `Payment` points at the owner (audit/attribution, not row-level ACL).
- **Autopopulate:** add `mongoose-autopopulate` plugin if you rely on `.populate()` with no args.
- **Do not put helper modules under `src/models/`** — every `.ts` there is `require`d at boot by the glob.
- **Do not edit `appApi.ts` for standard entities** — routes are generated.
- **Settings keys:** env vars `UPPER_SNAKE_CASE`; MongoDB setting keys `lower_snake_case`.
- **Entity vs Model naming:** docs use "entity" = lowercase URL token from model filename; "Model" = capitalized Mongoose name.
- **Frontend `entity` string must match backend route exactly** (`client`, not `customer`).
- **Auth state** comes from `localStorage.auth` at store creation; no silent token refresh beyond that.
- **`ErpApp` blocks the whole authenticated UI** until settings load; a failed settings request = endless `PageLoader`.
- **`useLanguage()` currently ignores dictionaries** and emits Title Case from keys. Dictionaries are disconnected in this snapshot.

---

## 5. Backend: add a new entity (generic, 5 steps)

1. **Create model** `backend/src/models/appModels/Project.ts`:
   ```js
   const mongoose = require('mongoose');
   const schema = new mongoose.Schema({
     removed: { type: Boolean, default: false },
     enabled: { type: Boolean, default: true },
     name: { type: String, required: true },
     description: String,
     status: { type: String, enum: ['draft','active','done'], default: 'draft' },
     createdBy: { type: mongoose.Schema.ObjectId, ref: 'Admin' },
     created: { type: Date, default: Date.now },
     updated: { type: Date, default: Date.now },
   });
   schema.plugin(require('mongoose-autopopulate'));
   module.exports = mongoose.model('Project', schema);
   ```
   Include `removed`, `enabled` (if `?enabled=` filtering wanted), `createdBy` for attribution.

2. **Restart backend** from `backend/`: `npm run dev`. (Glob discovery runs at boot.)

3. **Routes are generated automatically.** Do not edit `appApi.ts`.

4. **Verify API** with curl (example):
   ```bash
   TOKEN=$(curl -s -X POST http://localhost:8888/api/login \
     -H 'Content-Type: application/json' \
     -d '{"email":"admin@admin.com","password":"admin123"}' | jq -r .result.token)
   curl -s -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
     -d '{"name":"First project"}' http://localhost:8888/api/project/create
   curl -s -H "Authorization: Bearer $TOKEN" 'http://localhost:8888/api/project/list?page=1&items=10'
   ```
   Expected envelope: `{ "success": true, "result": [...], "pagination": {...}, "message": "..." }`.

5. **Generic `summary` is broken** (checks `.length` on a number → always 203). If the UI needs counts, add a custom controller with a working `summary`, or count client-side via `listAll`.

### 5.1 Custom controller (when business rules are needed)

Create `backend/src/controllers/appControllers/projectController/index.ts` (dir name must equal `projectController`):
```js
const mongoose = require('mongoose');
const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');
const create = require('./create');
const summary = require('./summary');

function modelController() {
  const Model = mongoose.model('Project');
  const methods = createCRUDController('Project');
  methods.create = (req, res) => create(Model, req, res);
  methods.summary = (req, res) => summary(Model, req, res);
  return methods;
}
module.exports = modelController(); // export object, not factory
```

`create.ts` (Joi + owner attribution):
```js
const Joi = require('joi');
const schema = Joi.object({
  name: Joi.string().required(),
  description: Joi.string().allow(''),
  status: Joi.string().valid('draft','active','done'),
});
module.exports = async (Model, req, res) => {
  const { error, value } = schema.validate(req.body);
  if (error) return res.status(400).json({ success: false, result: null, message: error.details[0]?.message });
  const result = await new Model({ ...value, removed: false, createdBy: req.admin._id }).save();
  return res.status(200).json({ success: true, result, message: 'Project created successfully' });
};
```

`summary.ts`:
```js
module.exports = async (Model, req, res) => {
  const [active, total] = await Promise.all([
    Model.countDocuments({ removed: false, status: 'active' }),
    Model.countDocuments({ removed: false }),
  ]);
  return res.status(200).json({ success: true, result: { active, total }, message: 'Project summary' });
};
```

### 5.2 Custom non-CRUD action (e.g. `/api/project/approve/:id`)
In `backend/src/routes/appRoutes/appApi.ts`, **after** the `routesList.forEach(...)` block (not inside `routerApp`):
```js
router.route('/project/approve/:id').patch(catchErrors(appControllers.projectController.approve));
```
Implement + export `approve` in the custom controller; document the endpoint in `doc/03-backend-api-reference.md`.

### 5.3 ERP document-style entity (Invoice-like)
Follow the ERP engine: `pages/Project/index.tsx` → `ProjectDataTableModule`; `modules/ProjectModule/` with `ProjectDataTableModule`, `CreateProjectModule`, `ReadProjectModule`, `UpdateProjectModule`, `Forms/ProjectForm.tsx`; use `ErpPanelModule/CreateItem`, `UpdateItem`, `ReadItem`, `DeleteItem`, and `Form.List` + `ItemRow` for line items. Routes: `/project`, `/project/create`, `/project/read/:id`, `/project/update/:id`. For PDFs: add `backend/src/pdf/Project.pug`, add `'project'` to `pugFiles` in `pdfController/index.ts`, use `/download/project/project-<id>.pdf`.


---

## 6. Frontend: add a simple CRUD page

1. Create `frontend/src/pages/Project/config.ts`:
   ```js
   export const fields = {
     name: { type: 'string', required: true },
     description: { type: 'textarea' },
     status: {
       type: 'select', required: true,
       options: [
         { value: 'draft', label: 'Draft', color: 'default' },
         { value: 'active', label: 'Active', color: 'green' },
         { value: 'done', label: 'Done', color: 'blue' },
       ],
       renderAsTag: true,
     },
     created: { type: 'date', disableForForm: true },
   };
   ```
2. Create `frontend/src/pages/Project/index.tsx` using `CrudModule` + `DynamicForm` (full example in `doc/05-frontend-component-playbook.md` §5).
3. Register route in `frontend/src/router/routes.tsx`:
   ```jsx
   const Project = lazy(() => import('@/pages/Project'));
   // inside routes.default:
   { path: '/project', element: <Project /> },
   ```
4. Add sidebar item in `frontend/src/apps/Navigation/NavigationContainer.tsx`:
   ```jsx
   { key: 'project', icon: <ShopOutlined />, label: <Link to={'/project'}>{translate('projects')}</Link> },
   ```
5. Labels go through `translate()` (e.g. `project`, `projects`, `add_new_project`). Exact copy requires re-enabling the dictionary lookup (see §9 Language).

---

## 7. Data model, settings, money, dates

- **Settings** live in MongoDB `Setting` collection, grouped by category (`app_settings`, `company_settings`, `money_format_settings`, `finance_settings`, ...). Frontend groups them via `settingsAction.list()` into Redux + `localStorage.settings`.
- **New setting:** add JSON to `backend/src/setup/defaultSettings/`, expose in a Settings page. New settings not seeded → `null` in UI.
- **Currency/number format:** keys in `money_format_settings` (`default_currency_code`, `currency_name`, `currency_symbol`, `currency_position`, `decimal_sep`, `thousand_sep`, `cent_precision`, `zero_format`). Both sides format via their `useMoney` helpers: backend `settings/useMoney.ts` (PDFs) and frontend `settings/useMoney.tsx` (UI). Money math uses `helpers.calculate`, backed by the `currency.js` library. Adding a currency → update `frontend/src/utils/currencyList.ts` and `backend/src/utils/currencyList.ts`.
- **Gotcha:** `updateBySettingKey` rejects `0`/`false`. Use `PATCH /api/setting/updateManySetting` with `{ settings:[{settingKey,settingValue}] }` to set `zero_format:false` or precision `0`. `updateManySetting` writes but can return 404 (legacy `nMatched` check); re-read settings to verify.
- **Date format:** `idurar_app_date_format` (default `DD/MM/YYYY`) consumed by `useDate` on both sides (AntD DatePicker, DataTable date columns, ReadItem, PDFs). Timezone setting is seeded but not applied by code — normalize to UTC server-side and format display per setting if needed.
- **Money math:** always server-side via `helpers.calculate`; mirror in custom write paths. Invoice `create.ts`/`update.ts` recompute totals.
- **Numbering:** counters in `finance_settings` (`last_invoice_number`, etc.). Invoice create increments via `increaseBySettingKey`; quote form reads `last_quote_number`. Prefixes (`inv-`, `qot-`) display-only. Make increments awaited/atomic if changing numbering logic.

---

## 8. Branding & customization (solo-owner focus)

### Branding checklist
| Area | Files / settings | How |
| --- | --- | --- |
| Company name, address, tax IDs, bank | `Setting` rows in `company_settings` (seed: `backend/src/setup/defaultSettings/companySettings.json`) | Edit via `/settings` → Company Settings; persists to MongoDB. |
| Logo/icon in documents | `company_logo`, `company_icon` settings | Upload via `/settings` → Company Logo; stored in `src/public/uploads/setting/`; URL built with `PUBLIC_SERVER_FILE` in PDFs. |
| Logo in SPA | `frontend/src/style/images/logo.svg`, `logo-text.svg`, `logo-icon.svg`, `logo*.png` | Replace assets (keep filenames) or change imports in `Navigation/NavigationContainer.tsx`, auth layout, About page. |
| Primary color / radius | `frontend/src/locale/Localization.tsx` | AntD `ConfigProvider` tokens: `colorPrimary`, `colorLink`, `borderRadius`. |
| Global CSS | `frontend/src/style/app.css` + `style/partials/*.css` | Override utility classes; note some hard-coded hex colors in components. |
| PDF accent color | `backend/src/pdf/Invoice.pug` (and Offer/Quote/Payment) | Replace `#52008c` etc. |
| Customization banners | `IdurarOs.tsx`, `redux/store.ts`, `auth/auth.service.ts`, `request/request.ts`, `HeaderContainer.tsx` | Remove console messages/comments before shipping. |
| Legal/license | root `LICENSE` (AGPL-3.0), `README.md`; `backend/package.json` says "Fair-code License" — reconcile if redistributing. |

Verification: reload SPA, check sidebar/auth logos, open Settings and save a company change, download an invoice PDF, inspect logo and colors.

### Image uploads (img402 free API)
Both company logo upload (`PATCH /api/setting/upload/:settingKey`) and admin profile photo upload (`PATCH /api/admin/profile/update`) now use img402's free upload endpoint:
- Middleware: `backend/src/middlewares/uploadMiddleware/img402Upload.ts`
- Endpoint: `POST https://img402.dev/api/free` (multipart `file` field; no account/API key required)
- Limit: 10 MB max; ≤1 MB images are permanent, 1–10 MB last 30 days
- Formats: PNG, JPEG, GIF, WebP
- The returned public CDN URL (e.g. `https://i.img402.dev/<id>.png`) is stored directly as `settingValue`/`photo` — nothing is written to `src/public/uploads/`.
- Frontend forms enforce the 1 MB limit and supported formats before submit; admin/company photo avatars render absolute URLs directly or prefix legacy relative paths with `FILE_BASE_URL`.

### PDF templates
- Templates: `backend/src/pdf/{Invoice,Offer,Quote,Payment}.pug` (Pug + inline CSS).
- Renderer: `backend/src/controllers/pdfController/index.ts` → `generatePdf(modelName, info, result, callback)`.
- Available template vars: `model`, `settings` (flattened + `public_server_file`), `translate`, `dateFormat`, `moneyFormatter`, `moment`. `settings.company_logo` is passed through as-is: img402 absolute URLs render directly; legacy relative `public/uploads/...` paths get `public_server_file` prefixed in `pdfController`.
- Download URL: `/download/<entity>/<entity>-<id>.pdf`; A4 portrait, 10 mm border.
- PDFs generated on request, cached on disk under `src/public/download/<entity>/`; renderer deletes and regenerates each time.
- New document type: create `<Model>.pug`, add lowercase name to `pugFiles`, ensure model exists, confirm `/download/<entity>/<entity>-<id>.pdf`.

### Email
- `invoiceController/sendMail.ts` and `paymentController/sendMail.ts` are **stubs** ("Please Upgrade to Premium Version..."). To enable: build HTML from `backend/src/emailTemplate/SendEmailTemplate.ts` and send via `resend` using `RESEND_API`, mirroring `createAuthMiddleware/sendMail.ts`. Frontend already calls `request.mail({entity, jsonData})` / `useMail({entity}).send(id)`.

### Language / copy
Current reality: `translate(key)` produces Title Case automatically; dictionaries disconnected. Backend locale helper hardcodes `en_us` for PDF text.

To get exact, editable copy:
1. Uncomment the lookup in `frontend/src/locale/useLanguage.ts`:
   ```js
   import lang from './translation/translation'; // map of language code → dictionary
   const dict = lang['en_us'] || {};
   if (dict[lowerCaseKey]) return dict[lowerCaseKey];
   ```
2. Add keys to `frontend/src/locale/translation/en_us.ts`.
3. Add matching keys to `backend/src/locale/translation/en_us.ts` for PDF/email strings.
4. For a second language: add a translation file, register in `translation.ts`, `coreTranslation.ts`, `antdLocale.ts`, wire selection in `IdurarOs.tsx`/`ErpApp.tsx` boot, update `backend/src/locale/useLanguage.ts` to honour `idurar_app_language`.

Verification: change a dictionary entry, hard-reload, confirm exact string in both UI and PDF.

### Workflows
| Goal | Where to change |
| --- | --- |
| Add an invoice status | `Invoice.status` enum in schema, Joi schema, frontend status options/colors (`utils/statusTagColor.ts`, invoice form), translations, PDF display. |
| Change payment-status rules | `invoiceController/create.ts` and `update.ts`, `paymentController/create.ts`/`update.ts`/`remove.ts` (credit calculations), frontend display. |
| Add a custom field to form/table | `backend/src/models/appModels/<Entity>.ts` + frontend `pages/<Entity>/config.ts` `fields` map. `DynamicForm` and `dataForTable` pick it up automatically. |
| Add a calculated field | Backend controller computes before save; use `helpers.calculate`; expose in `fields` with `disableForForm`. |
| Add a workflow action (approve, archive) | Custom controller method + route in `appApi.ts` + frontend `DataTable` `extra` menu item (ERP engine) or new button in `CrudModule`. |
| Change dashboard KPIs | `modules/DashboardModule/*` (currently unrouted); to enable, route `/` to it in `router/routes.tsx`. Uses `request.summary` and antd `Progress`/`Statistic` (no chart library installed). |
| Add recurring billing | `Invoice.recurring` exists but no scheduler. Add a worker/cron outside this single-process app; do not use `setInterval` in request handlers. |

### Feature flags / env-driven customization
No feature-flag service. `setupConfig.json` flags are not loaded at runtime. Practical options:
1. Use `Setting` rows with `isPrivate:true`, read via `loadSettings()` on backend.
2. Use `.env.local` keys for deployment switches (read in `server.ts` or controller). Remember `.env` wins duplicates.
3. Gate frontend UI behind settings in Redux (`selectAppSettings`) — UI gating is not authorization; mirror server-side.

Example: hide a nav item based on a setting:
```jsx
const appSettings = useSelector(selectAppSettings);
const items = [
  ...(appSettings?.enable_projects ? [projectMenuItem] : []),
];
```

### Deployment-level
- `VITE_BACKEND_SERVER` sets API origin for production/remote builds; `PUBLIC_SERVER_FILE` sets public file origin used in backend PDFs; `VITE_FILE_BASE_URL` sets frontend `FILE_BASE_URL` for avatars/logos. Keep pointing at hosts that can serve `/api`, `/download`, `/public` — usually the same host.
- Uploads/downloads use local filesystem under `backend/src/public`. Multi-instance → shared storage (unused `DoSingleStorage.ts` shows DigitalOcean Spaces/S3 pattern) or sticky volumes.
- Scheduled work/email queues → separate process; no queue/worker/event bus in app.


---

## 9. Solo-owner operations (daily/weekly/monthly)

### First-time setup

See `doc/00-first-time-setup.md` for the complete flow. Summary:

1. Create MongoDB DB/cluster, note URI, whitelist IP (Atlas).
2. Set `DATABASE` in `backend/.env` (or server env) and strong `JWT_SECRET`. `DATABASE` is **required** — the backend returns `503` on API calls until it is set and MongoDB is reachable.
3. Start the backend (`cd backend && npm run dev`).
4. Open the frontend (`http://localhost:3000`). If no owner exists, the setup wizard appears (2 steps: owner account → organization). The wizard does **not** ask for a MongoDB URL — that comes from `DATABASE` env only.
5. Log in with the credentials you entered (wizard) or `admin@admin.com` / `admin123` (CLI setup). Change immediately.

Alternatively, run headless CLI setup: `cd backend && npm run setup`.

Default login `admin@admin.com` / `admin123`. Change immediately. Password changes rejected while email is default; first change email in profile, use `/api/resetpassword`, or edit `AdminPassword`, then remove demo guard. Clear `loggedSessions` or rotate `JWT_SECRET` to invalidate old tokens. Remove hard-coded demo values from `frontend/src/pages/Login.tsx` and placeholders in `frontend/src/forms/LoginForm.tsx`.

### Daily workflow
| Task | UI path | Underneath |
| --- | --- | --- |
| Business at a glance | `/` (currently Invoice list — dashboard module not routed) | `GET /api/invoice/list` |
| Add customer | `/customer` → Add | `POST /api/client/create` |
| Create invoice | `/invoice` → Add New | `POST /api/invoice/create`; Joi validation, server totals, number increment |
| Review invoice | `/invoice/read/:id` | `GET /api/invoice/read/:id`; PDF via `/download/invoice/invoice-<id>.pdf` |
| Record payment | `/invoice` row menu → Record Payment, or `/invoice/pay/:id` | payment create updates invoice `credit` and `paymentStatus` |
| Find record | table search box / top search selector | `GET /api/<entity>/list?q=...&fields=...` or `/search` |
| Edit/delete | row menu | `PATCH /api/<entity>/update/:id`; `DELETE` is **soft delete** (`removed:true`) |
| Update company details | `/settings` tabs | `PATCH /api/setting/updateManySetting` |

Notes: invoice totals computed server-side (can't override `total` from browser). Payment cannot exceed `invoice.total - discount - credit`. Emailing invoices from UI is premium stub — send PDFs manually until mail handler implemented. Quote routes in sidebar point at undefined components — avoid until fixed.

### Weekly (15–30 min)
1. Unpaid invoices: filter `paymentStatus=unpaid` (`GET /api/invoice/filter?filter=paymentStatus&equal=unpaid`).
2. Overdue: check `expiredDate` vs today; `invoiceController/summary.ts` computes overdue counts (`?type=week|month|year`) but dashboard unrouted.
3. Payments recorded: `/payment` list; verify vs bank deposits.
4. Customer hygiene: remove duplicates carefully — deletes are soft, records vanish from normal queries.
5. Backup: MongoDB dump + copy uploads (see deployment ops).

### Monthly close
1. Reconcile invoice totals, credits, payments.
2. Verify next invoice number: `finance_settings.last_invoice_number` (Settings → Finance). Invoice create increments it; failed increment swallowed → check for duplicates.
3. Confirm company name, address, tax/VAT/registration, logo, bank details in `/settings` (appear on PDFs).
4. Review currency format and date format (affects UI + new PDFs).
5. Export backup, store off-machine.
6. Check disk usage of `backend/src/public/uploads/` and `backend/src/public/download/`.

### Quarterly/annual hygiene
- Change owner password; also clear stale `AdminPassword.loggedSessions` or rotate `JWT_SECRET`. No "log out everywhere" API; changing password does not clear tokens; logout removes only current token.
- Rotate `JWT_SECRET` (invalidates all tokens; owners re-login).
- Review server/MongoDB credential access.
- Apply dependency/server updates in staging first; no automated test suite.
- Restore drill: restore latest backup into scratch DB, verify invoices, payments, logos.
- Review retained data; purge soft-deleted docs deliberately if policy requires.

### Security habits (single-admin)
- Strong unique admin password; setup default is public knowledge.
- Don't share login — no audit trail per user, no permission levels; token = full control.
- Always log out on shared devices; tokens in `localStorage` survive browser restarts.
- "Remember me" issues 365-day JWT. Checked-in login page sets `remember:true` initially.
- Never expose API without TLS + restrictive CORS allowlist (code reflects any origin).
- Keep `/download/*` links private: unauthenticated, don't check `removed`.
- Remove demo email/password prefill from login page after first setup.

### Data recovery
| Situation | Expectation |
| --- | --- |
| Accidentally delete record | Soft-deleted (`removed:true`), hidden. Restore via direct DB update (`removed:false`) or backup restore — no UI undo. |
| Wrong invoice total | Edit invoice; totals recomputed from items on update. |
| Wrong payment amount | Edit payment; `paymentController/update.ts` adjusts invoice credit by delta. |
| Lost admin access | Password reset needs Resend configured + reachable reset URL; otherwise restore from backup or recreate admin directly in MongoDB. |
| Settings changed from another browser | Open tabs keep cached settings; reload after changing settings. |
| Re-run `npm run setup` | Creates another admin/settings (fails on missing models in snapshot). Don't run on live DB. |
| Re-run `npm run reset` | Deletes admin/password/settings — destructive; fresh start only. |

### Owner quick reference
```
SPA:              http://localhost:3000
API:              http://localhost:8888/api
PDF download:     http://localhost:8888/download/invoice/invoice-<id>.pdf
Uploaded images:  http://localhost:8888/public/uploads/setting/<file>
Login:            POST /api/login
Settings tabs:    /settings, /settings/edit/<settingKey>
```
Keep a password-manager entry for: MongoDB URI, admin password, API host, `JWT_SECRET`.

### When to invest in customization
- Need staff access → implement roles server-side first (`doc/07` §6).
- Need multiple businesses in one install → add tenant keys + query scoping (`doc/01` §8).
- Need automated invoice emails → implement mail stubs (`doc/09` §5).
- Need recurring invoices → external scheduler; `Invoice.recurring` is only a stored enum.
- Need richer reporting → use `summary` endpoints + add charts; no chart library installed.

---

## 10. Change impact matrix

| Change | Backend files | Frontend files | Docs to update |
| --- | --- | --- | --- |
| Rebrand SPA | — | `style/images/*`, `Localization.tsx`, `style/partials/*`, components with hex colors | `09` |
| Company details | default settings JSON (fresh installs) | Settings pages/forms | `06` |
| PDF template | `pdf/*.pug`, `pdfController/index.ts` | download URL consumers | `09` |
| Language | `locale/*`, `settings/useLanguage.ts` | `locale/*`, `useLanguage.ts`, app boot | `04`, `05`, `09` |
| New entity | `models/appModels/*`, optional custom controller | `pages/*`, `router/routes.tsx`, navigation | `03`, `06`, `08` |
| New field type | — | `forms/DynamicForm`, `utils/dataStructure.tsx` | `05` |
| Role/team support | `Admin`, auth middleware, all routers | `routes.tsx`, navigation, admin pages | `01`, `07` |

---

## 11. Common mistakes (symptom → fix)

| Mistake | Symptom | Fix |
| --- | --- | --- |
| Backend started from repo root instead of `backend/` | no routes registered / 404s | `cd backend && npm run dev` |
| Model filename differs from intended entity | unexpected URL `/salesorder` | Treat filenames as API contracts; update frontend `entity` |
| Custom controller exports a function instead of object | `controller['create']` undefined | `module.exports = modelController();` |
| Custom controller omits methods | route throws on call | Start from `createCRUDController(modelName)` |
| Forgot `removed:false` in custom query | deleted records reappear | Add filter everywhere |
| New setting not seeded | `null` values in UI | Add JSON to `src/setup/defaultSettings/` and re-run setup on fresh DB (or insert manually) |
| Frontend entity string mismatch | all requests 404 | `entity` must match backend route (`client` not `customer`) |
| Page added but not routed / no nav item | unreachable feature | Update `routes.tsx` and `NavigationContainer.tsx` |
| Upload field added without backend middleware | file bytes posted as JSON | Add `singleStorageUpload` to matching route and create upload directory |
| Unauthenticated `/download` | data leak risk | Keep links private; harden before public exposure |

---

## 12. Verification checklist (after any change)

```bash
# from repository root
cd backend && npm run dev        # API on :8888
cd frontend && npm run dev       # SPA on :3000
# browser: http://localhost:3000, default setup login admin@admin.com / admin123
```

Then confirm: login works, list pages load, create/edit/delete works, PDF download works (`/download/invoice/<file>`), settings persist after reload, no console/network errors. See `doc/12-troubleshooting-and-known-gaps.md` for known broken spots in this snapshot.

Backend verification specifically:
- [ ] `POST /api/<entity>/create` returns created doc with `success:true`.
- [ ] `GET /api/<entity>/list` paginates with `pagination` object; `?q=&fields=` search works.
- [ ] `DELETE` sets `removed:true` and record disappears from list/read/filter.
- [ ] Unauthenticated request returns 401 with `jwtExpired:true`.
- [ ] Custom `summary` returns real counts (not 203).
- [ ] `createdBy` equals owner id when using custom create handler.

Frontend verification:
- [ ] List page renders table columns from `fields`.
- [ ] Create form submits correct field names and refreshes list.
- [ ] Read panel shows all fields; dates formatted via `dateFormat`.
- [ ] Update form populates existing values (dates normalized by `UpdateForm`).
- [ ] Delete modal shows identifying labels and refreshes list.
- [ ] Search (debounced) and pagination work.
- [ ] Route + nav item present; no console `ReferenceError`.

Customization verification:
- [ ] Fresh install path still works (`npm install` in both packages, setup on clean DB).
- [ ] Login, settings load, list/create/edit/delete, PDF download, search all work after change.
- [ ] Settings changes survive reload and appear in PDFs.
- [ ] No hard-coded demo credentials, secrets, or placeholder backend URLs remain.
- [ ] Documentation updated in same commit.


---

## 13. Documentation maintenance rule

When you change a convention, update the matching doc in the same commit:
| Code you change | Doc to update |
| --- | --- |
| `models/utils/index.ts`, model filenames, route patterns | `01`, `02`, `03`, `08` |
| `createCRUDController/*`, response envelope, status codes | `02`, `03` |
| `router/routes.tsx`, `CrudModule`, `DynamicForm`, Redux slices | `04`, `05`, `08` |
| Mongoose schemas, default settings JSON | `06` |
| Auth/session/token handling | `07` |
| Setup/reset/env/deploy scripts | `00`, `10`, `11`, `12` |

---

## 14. Architectural constraints (keep in mind)

1. **One process, one database, one owner.** No queue, no worker, no tenant context, no feature-flag service.
2. **Soft delete.** Generic delete sets `removed:true`; almost every query filters `removed:false`.
3. **Server-side money math.** Invoice totals recalculated on create; mirror in custom write paths.
4. **Local filesystem for files.** PDFs generated under `backend/src/public/download/<entity>/` and other local uploads stay on disk. Company logo and admin profile photo uploads use img402's free API and store public CDN URLs instead of writing to `src/public/uploads/`; multi-instance for local files still needs shared storage or sticky volumes.
5. **Convention over configuration.** File names drive routes. Renaming a model file silently changes the public API.
6. **Frontend caches settings and auth.** Backend changes to settings not immediately visible in an open tab.
7. **This snapshot is partial.** Some pages/routes and setup data reference files not present; see `doc/12-troubleshooting-and-known-gaps.md` before debugging "missing" features.

---

## 15. Extension seams (where to make changes)

| Goal | Seam | Avoid |
| --- | --- | --- |
| New business entity | Add `backend/src/models/appModels/<Entity>.ts`; add frontend page + route + nav item | Editing `appApi.ts` or `models/utils/index.ts` — both convention-driven |
| Custom business rule on an entity | Add/override `backend/src/controllers/appControllers/<entity>Controller/*` | Editing the generic CRUD factory (affects all entities) |
| New frontend field type | Extend `compunedComponent`/`formItemComponent` in `DynamicForm/index.tsx` | Writing one-off inputs in every page |
| New setting | Add JSON to `backend/src/setup/defaultSettings/`, expose in a Settings page | Hard-coding values in components |
| New PDF layout | Edit `backend/src/pdf/<Model>.pug`; template name is capitalized model name | Changing the download route |
| New translation | Extend `frontend/src/locale/translation/en_us.ts` and backend locale table used by PDFs | Adding strings only on one side |
| Multi-user/staff support | Add role model + middleware around `coreApiRouter`/`erpApiRouter` | Assuming `role` already exists — it is `owner`-only |

Step-by-step procedures: `doc/08-extend-entity-playbook.md` and `doc/09-customization-playbook.md`.

---

## 16. When you are unsure

- Check `doc/12-troubleshooting-and-known-gaps.md` before assuming a feature is wired up.
- Prefer the smallest change that respects conventions; the three engines exist so you don't edit dozens of files.
- Never silently change file names (they are the API contract) or remove `removed:false` filters.
- For solo-owner systems, remember: there is one login, full access, no audit trail — design and security advice should reflect that, not enterprise multi-tenant patterns.
- If a request implies staff roles, tenants, or branches, flag it as a deliberate architectural change and point to the relevant doc sections rather than patching around it.

