# 01 — Architecture Overview

This document maps the system as it exists in this repository: processes, layers, request flow, convention engines, and the boundaries you must respect when extending a **single-admin ERP/CRM**.

---

## 1. System context

```mermaid
flowchart TB
  subgraph browser[Owner's browser]
    SPA[React SPA<br/>Vite dev :3000 / static build]
    LS[(localStorage<br/>auth + settings)]
  end
  subgraph server[Node process]
    EXP[Express app :8888]
    AUTH[JWT auth middleware]
    CTRL[Controllers<br/>generic + custom]
    SET[Settings middleware]
    PDF[Pug + html-pdf]
    UP[Upload middleware]
  end
  DB[(MongoDB<br/>Admin, AdminPassword, Setting,<br/>Client, Invoice, Payment)]
  FS[(backend/src/public<br/>uploads + download)]
  EXT[Optional: Resend email<br/>OpenAI]

  SPA <--> LS
  SPA -->|REST /api/... + Bearer| EXP
  EXP --> AUTH --> CTRL
  CTRL --> DB
  SET --> DB
  CTRL --> PDF --> FS
  UP --> FS
  CTRL --> EXT
  EXP -->|/public/... and /download/...| SPA
```

**Trust boundary:** only `/api/login`, `/api/forgetpassword`, `/api/resetpassword`, `/public/*`, and `/download/*` are unauthenticated. Everything else under `/api` passes through `adminAuth.isValidAuthToken` (`backend/src/app.ts`).

> **Security note / Recommendation:** `/download/*` and `/public/*` are public routes by design (PDF links and images must render without a token). The file-serving route uses `isPathInside()` to block path traversal; the download route derives a model name from the URL segment. Harden these before exposing the app publicly — see [07-authentication-and-security.md](./07-authentication-and-security.md).

---

## 2. Repository layout

```text
idurar-erp-crm/
├── backend/
│   ├── .env                          # runtime config (committed placeholders; `.env` wins duplicates)
│   ├── .env.local                    # runtime config (gitignored; only fills keys missing from `.env`)
│   ├── package.json                  # start/dev/setup/reset scripts
│   └── src/
│       ├── server.ts                 # bootstrap: dotenv, mongoose, model registration, listen
│       ├── app.ts                    # Express middleware + router mounting
│       ├── routes/
│       │   ├── coreRoutes/           # auth, admin/setting APIs, downloads, public files
│       │   └── appRoutes/appApi.ts   # generated CRUD routes for appModels
│       ├── controllers/
│       │   ├── coreControllers/      # adminAuth, adminController, settingController, setup
│       │   ├── appControllers/       # per-entity custom controllers (Invoice, Payment, Client)
│       │   └── middlewaresControllers/ # reusable CRUD + auth controller factories
│       ├── models/
│       │   ├── appModels/            # business entities → auto REST routes
│       │   ├── coreModels/           # Admin, AdminPassword, Setting, Upload
│       │   └── utils/index.ts        # convention engine
│       ├── middlewares/              # settings, inventory numbering, uploads, serverData
│       ├── settings/                 # useMoney, useDate, useAppSettings
│       ├── handlers/                 # catchErrors, notFound, productionErrors, PDF download
│       ├── pdf/                      # Pug templates: Invoice, Offer, Quote, Payment
│       ├── locale/                   # backend translations used in PDFs/emails
│       ├── setup/                    # setup.ts, reset.ts, defaultSettings/*.json
│       └── public/                   # uploaded images and generated PDFs
└── frontend/
    ├── .env                          # committed placeholders; build-time Vite values
    ├── temp.env                      # remote-backend example
    ├── vite.config.ts                # alias @ → src, dev server :3000, /api proxy
    └── src/
        ├── main.tsx → RootApp.tsx    # BrowserRouter + Redux Provider + Suspense
        ├── apps/                     # IdurarOs (auth gate), ErpApp (shell), Header, Navigation
        ├── router/                   # routes.tsx, AppRouter, AuthRouter
        ├── pages/                    # screen-level config + composition
        ├── modules/                  # CrudModule, ErpPanelModule, InvoiceModule, AuthModule...
        ├── components/               # DataTable, DynamicForm consumers, modals, side panel...
        ├── forms/                    # hand-built forms (Invoice, Payment, Login, Settings...)
        ├── context/                  # crud/adavancedCrud/erp/appContext/profileContext
        ├── redux/                    # store, rootReducer, slices, storePersist
        ├── request/                  # axios wrapper, error/success handlers
        ├── settings/                 # useMoney, useDate (mirror of backend helpers)
        └── style/                    # app.css + partials, logo assets
```

---

## 3. Backend process: startup sequence

`backend/src/server.ts` runs in this exact order:

1. `require('./registerAliases')` activates the `@` → `src` alias (`src/` in dev, `dist/` in the built app) via `module-alias.addAlias('@', __dirname)`. TypeScript `paths` are compile-time only, so this runtime bootstrap is required.
2. Node version check: exits if major < 20.
3. `dotenv.config({ path: <backend>/.env })`, then `<backend>/.env.local` — dotenv does not overwrite already-set variables, so **`.env` wins for duplicate keys** and `.env.local` only supplies keys missing from `.env`.
4. `mongoose.connect(process.env.DATABASE)` (no explicit options, no connection-state guard).
5. `globSync(<moduleDir>/models/**/*.{js,ts})` requires every model file so `mongoose.model('X')` exists. When both extensions exist for the same entity, the `.ts` source wins in dev and the emitted `.js` wins in `dist/`.
6. `require('./app')`, `listen` on `process.env.PORT || 8888`.

**Operational consequence:** globs, Pug templates and download/upload directories are resolved from the module directory, so the server can be started from any working directory. `npm run dev` runs TypeScript directly via `tsx watch`; `npm start` runs the compiled `dist/server.js`.

`backend/src/app.ts` middleware order:

```js
app.use(cors({ origin: true, credentials: true }));
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(compression());

app.use('/api', coreAuthRouter);                                  // public
app.use('/api', adminAuth.isValidAuthToken, coreApiRouter);        // protected
app.use('/api', adminAuth.isValidAuthToken, erpApiRouter);         // protected + generated
app.use('/download', coreDownloadRouter);                          // public
app.use('/public', corePublicRouter);                              // public static files
app.use(errorHandlers.notFound);
app.use(errorHandlers.productionErrors);
```

Note that `cors` reflects any origin (`origin: true`) with credentials. Recommendation: replace with an explicit allowlist in production.

---

## 4. Frontend process: render and auth gate

```mermaid
flowchart TD
  M[main.tsx] --> R[RootApp.tsx<br/>BrowserRouter + Provider + Suspense]
  R --> O[IdurarOs.tsx]
  O -->|isLoggedIn = false| AR[AuthRouter<br/>/login, /forgetpassword, /resetpassword/:userId/:resetToken]
  O -->|isLoggedIn = true| L[Localization + AppContextProvider]
  L --> E[ErpApp.tsx]
  E -->|dispatch settingsAction.list| S[(GET /api/setting/listAll<br/>→ localStorage 'settings')]
  E -->|settingIsloaded| N[Navigation + Header + AppRouter]
  N --> P[pages/* → modules/* → components/*]
```

Key facts:

- Auth state comes from `localStorage.getItem('auth')` at store creation (`frontend/src/redux/store.ts`). There is no silent token refresh on reload beyond that persisted object.
- `ErpApp` blocks the whole authenticated UI until settings load successfully; a failed settings request means an endless `PageLoader`.
- `Localization` wraps the app with an Ant Design `ConfigProvider` theme (`colorPrimary: '#339393'`, `borderRadius: 0`).
- The translation registry contains only `en_us` (`frontend/src/locale/translation/translation.ts`) and, importantly, `useLanguage()` currently **ignores dictionaries entirely** and generates Title Case labels from keys. See [04-frontend-development.md](./04-frontend-development.md) §8.2.

---

## 5. The three convention engines

### 5.1 Entity → route generation (backend)

`backend/src/models/utils/index.ts` scans `src/models/appModels/**/*.{js,ts}` and, for `Widget.ts`, derives:

| Derived value | Result |
| --- | --- |
| `entity` (URL) | `widget` |
| `modelName` | `Widget` |
| `controllerName` | `widgetController` |
| `routesList` entry | `{ entity: 'widget', modelName: 'Widget', controllerName: 'widgetController' }` |

`backend/src/routes/appRoutes/appApi.ts` then calls `routerApp(entity, controller)` for each entry, mounting nine routes:

`POST /widget/create`, `GET /widget/read/:id`, `PATCH /widget/update/:id`, `DELETE /widget/delete/:id`, `GET /widget/search`, `GET /widget/list`, `GET /widget/listAll`, `GET /widget/filter`, `GET /widget/summary`.

It conditionally adds `POST /widget/mail` for `invoice|quote|payment` and `GET /widget/convert/:id` for `quote`.

### 5.2 Controller resolution (backend)

`backend/src/controllers/appControllers/index.ts`:

1. Globs directories under `src/controllers/appControllers/*/**/` to find custom controllers.
2. Requires them and records their names as "custom".
3. For every `routesList` entry **without** a custom controller, calls `createCRUDController(modelName)`.

Therefore a custom `widgetController/index.ts` exporting at least `create/read/update/delete/list/listAll/search/filter/summary` replaces the generic controller entirely. `invoiceController` shows the pattern: start from `createCRUDController('Invoice')`, then overwrite selected methods (`create`, `update`, `delete`, `read`, `list`, `summary`, `mail`).

### 5.3 Config-driven CRUD UI (frontend)

`frontend/src/pages/Customer/index.tsx` is the reference implementation:

```jsx
const entity = 'client';
const searchConfig = { displayLabels: ['name'], searchFields: 'name' };
const deleteModalLabels = ['name'];
const config = { entity, ...Labels, fields, searchConfig, deleteModalLabels };

<CrudModule
  createForm={<DynamicForm fields={fields} />}
  updateForm={<DynamicForm fields={fields} />}
  config={config}
/>
```

`CrudModule` wires `CrudLayout`, `SidePanel`, `SearchItem`, `CreateForm`, `ReadItem`, `UpdateForm`, `DeleteModal`, and `DataTable` to the `crud` Redux slice. `DynamicForm` turns a `fields` object into Ant Design inputs. `DataTable` turns the same `fields` into table columns via `dataForTable()`.

---

## 6. Cross-cutting flows

### 6.1 Authenticated request

```mermaid
sequenceDiagram
  participant UI as React component
  participant R as request/request.ts
  participant A as axios
  participant API as Express
  participant DB as MongoDB

  UI->>R: crud.list({entity, options})
  R->>R: includeToken() reads localStorage.auth
  R->>A: GET entity/list?page=1&items=10 + Authorization: Bearer
  A->>API: /api/client/list?...
  API->>API: isValidAuthToken: verify JWT, check loggedSessions + sessionVersion
  API->>DB: find({removed:false}).skip().limit().sort()
  DB-->>API: docs + count
  API-->>A: {success:true, result, pagination, message}
  A-->>R: response
  R->>UI: dispatch REQUEST_SUCCESS / REQUEST_FAILED
```

### 6.2 Settings flow

1. `GET /api/setting/listAll` returns all `Setting` docs (`removed: false`).
2. `settingsAction.list()` groups them into `{ app_settings: {...}, company_settings: {...}, money_format_settings: {...}, ... }`.
3. The grouped object is written to `localStorage.settings` and dispatched to the Redux `settings` slice.
4. `useMoney()` / `useDate()` read from the Redux settings selectors for display. `useLanguage()` does **not** read `app_settings.idurar_app_language`; it currently emits Title Case from the key and ignores translation dictionaries.
5. Backend PDF rendering reloads settings from MongoDB via `loadSettings()` — it does **not** use the browser cache.

**Implication:** changing a setting from another browser session or directly in MongoDB will not update an already-open SPA until settings are reloaded (re-login/reload).

### 6.3 Invoice numbering and PDF

`invoiceController/create.ts` validates with Joi, recomputes `subTotal/taxTotal/total` server-side using `currency.js`, sets `paymentStatus`, injects `createdBy` from `req.admin._id`, saves, writes a `pdf` filename back to the document, and increments `last_invoice_number` via `increaseBySettingKey()`.

PDF download: `GET /download/invoice/invoice-<id>.pdf` → `downloadPdf()` derives `Invoice` from `invoice`, loads the document, calls `pdfController.generatePdf('Invoice', ...)` which renders `src/pdf/Invoice.pug` with settings, translation, `moment`, and `moneyFormatter`, then streams the file.

---

## 7. Extension seams (where to make changes)

| Goal | Seam | Avoid |
| --- | --- | --- |
| New business entity | Add `backend/src/models/appModels/<Entity>.ts`; add frontend page + route + nav item | Editing `appApi.ts` or `models/utils/index.ts` — both are generated by convention |
| Custom business rule on an entity | Add/override `backend/src/controllers/appControllers/<entity>Controller/*` | Editing the generic CRUD factory (affects all entities) |
| New frontend field type | Extend `compunedComponent`/`formItemComponent` in `DynamicForm/index.tsx` | Writing one-off inputs in every page |
| New setting | Add JSON to `backend/src/setup/defaultSettings/`, expose in a Settings page | Hard-coding values in components |
| New PDF layout | Edit `backend/src/pdf/<Model>.pug`; template name is capitalized model name | Changing the download route |
| New translation | Extend `frontend/src/locale/translation/en_us.ts` and backend locale table used by PDFs | Adding strings only on one side |
| Multi-user/staff support | Add role model + middleware around `coreApiRouter`/`erpApiRouter` | Assuming `role` already exists — it is `owner`-only |

The step-by-step procedures live in [08-extend-entity-playbook.md](./08-extend-entity-playbook.md) and [09-customization-playbook.md](./09-customization-playbook.md).

---

## 8. Architectural constraints to keep in mind

1. **One process, one database, one owner.** No queue, no worker, no tenant context, no feature-flag service.
2. **Soft delete.** Generic delete sets `removed: true`; almost every query filters `removed: false`. Forgetting that filter in a custom controller resurrects deleted data.
3. **Server-side money math.** Invoice totals are recalculated on create; mirror that in custom write paths rather than trusting client totals.
4. **Local filesystem for files.** Uploads and PDFs live under `backend/src/public`; multi-instance deployments need shared storage or sticky volumes.
5. **Convention over configuration.** File names drive routes. Renaming a model file silently changes the public API.
6. **Frontend caches settings and auth.** Backend changes to settings are not immediately visible in an open tab.
7. **This snapshot is partial.** Some pages/routes and setup data reference files that are not present; see `12-troubleshooting-and-known-gaps.md` before debugging "missing" features.
