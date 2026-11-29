# 00 — Current State Assessment

Date of assessment: 2026-11-29. Branch: `master` at `119b39d6`. Source: direct inspection of the working tree.

---

## 1. Repository shape

| Item | Finding |
| --- | --- |
| Root `package.json` | **Does not exist.** Root `package-lock.json` is a 6-line placeholder with no packages. |
| Monorepo tooling | None: no workspaces, lerna, turbo, nx, pnpm-workspace, yarn.lock. |
| Packages | Two independent npm packages: `backend/` and `frontend/`, each with its own lockfile. |
| Project TypeScript | **Zero** `.ts`, `.tsx`, or `tsconfig*.json` outside `node_modules`. |
| CI | `.github/workflows/ci.yml` — Node 20; backend `npm ci`; frontend `npm ci`, `npm run lint`, `npm run build`. No typecheck step. |
| Deployment config | No Dockerfile, compose file, or deploy workflow. |
| Root `.gitignore` | None; backend and frontend have separate ones. |
| Docs | 13 files in `doc/` (`00`–`12`), plus `CLAUDE.md` with a documentation-maintenance rule (§13). |
| License inconsistency | Root `LICENSE` = AGPL-3.0; `backend/package.json` says `"Fair-code License"`. Out of scope for migration; note only. |

---

## 2. Backend inventory

`backend/src`: 49 directories, 132 files, **115 `.js` files** (117 `.js` in the package excluding `node_modules`: adds `.eslintrc.js` and `test-chrome.js`).

| Subtree | Files | `.js` | Migration notes |
| --- | ---: | ---: | --- |
| `config/` | 1 | 1 | `database.js` — deduped Mongo connect, `requireDatabase` 503 middleware |
| `controllers/` | 58 | 58 | 8 custom app controllers, core controllers, 3 middleware-controller factories, PDF controller |
| `emailTemplate/` | 2 | 2 | Plain string builders |
| `handlers/` | 2 | 2 | `errorHandlers.js`, `downloadHandler/downloadPdf.js` |
| `locale/` | 3 | 3 | Includes computed `require` for language file |
| `middlewares/` | 17 | 17 | settings, inventory, upload (img402), serverData |
| `models/` | 14 | 13 | 8 app models, 4 core models, `utils/index.js` engine; `.gitkeep` |
| `pdf/` | 4 | 0 | Pug templates — assets, not code |
| `public/` | 4 | 0 | Generated PDFs + uploaded images — runtime data |
| `routes/` | 5 | 5 | `appApi.js` generates 9 routes per entity |
| `settings/` | 4 | 4 | `useMoney`, `useDate`, `useAppSettings` |
| `setup/` | 11 | 3 | 7 default-setting JSONs + config JSON + installer/setup/reset; `upgrade.js` referenced but missing |
| `utils/` | 4 | 4 | currency, country lists, path helper |
| root `src/` | 3 | 3 | `server.js`, `app.js`, `helpers.js` |

### Tooling gaps

- No `typescript`, no `ts-node`/`tsx`, no `@types/*` installed.
- Only devDependency: `nodemon@3.0.1`.
- Scripts: `start`, `dev`, `production` (sets env only), `setup`, `upgrade` (broken), `reset`. No `build`, `typecheck`, `lint`, or `test`.
- `jsconfig.json` exists with `baseUrl: src`, `@/* → ./*`.
- `.eslintrc.js` and `.prettierrc` exist but neither eslint nor prettier is installed.

### Module system and aliases

- 91 files use `require(` (268 occurrences), 102 use `module.exports`, 9 use `exports.`
- 29 files use `@/` imports (48 occurrences).
- 3 computed `require()` calls:
  - `server.js` — model registration glob
  - `controllers/appControllers/index.js` — custom controller discovery
  - `locale/useLanguage.js` — locale file loading
- 2 `__dirname` uses: `setup/installer.js` (settings JSON), `routes/coreRoutes/corePublicRouter.js` (`public/` assets).
- Runtime alias: `require('module-alias/register')` + `package.json` `_moduleAliases: { "@": "src" }`. **TypeScript `paths` will not rewrite emitted requires.**

### Convention engines (highest migration risk)

1. `models/utils/index.js` — `globSync('./src/models/appModels/**/*.js')`, derives `entity`, `modelName`, `controllerName`; exports `constrollersList`, `appModelsList`, `modelsFiles`, `entityList`, `routesList`.
2. `routes/appRoutes/appApi.js` — mounts 9 routes per entity + conditional `mail`/`convert`; indexes methods by string.
3. `controllers/appControllers/index.js` — `globSync('./src/controllers/appControllers/*/**/')`, computed require, falls back to `createCRUDController(modelName)`.
4. `controllers/middlewaresControllers/createCRUDController/` — 10 files; `mongoose.model(modelName)` dynamic; returns plain method object.

All globs are **CWD-relative** and match only `.js`. Compiling to `dist/` breaks them unless reworked first.

### Current generated entities

| Model file | Entity URL | Model name | Controller name |
| --- | --- | --- | --- |
| `Client.js` | `client` | `Client` | `clientController` |
| `InventoryStock.js` | `inventorystock` | `InventoryStock` | `inventoryStockController` |
| `Invoice.js` | `invoice` | `Invoice` | `invoiceController` |
| `Payment.js` | `payment` | `Payment` | `paymentController` |
| `PaymentMode.js` | `paymentmode` | `PaymentMode` | `paymentModeController` |
| `Product.js` | `product` | `Product` | `productController` |
| `ProductCategory.js` | `productcategory` | `ProductCategory` | `productCategoryController` |
| `Taxes.js` | `taxes` | `Taxes` | `taxesController` |

Custom controller directories: 8 (client, inventoryStock, invoice, payment, paymentMode, productCategory, product, taxes). No `Quote` model/routes in this snapshot despite conditional code.

### Known quirks to preserve during migration

- `models/utils/index.js` assigns `controllerName` without declaration → implicit global; strict TS will reject it.
- `modelsFiles` includes `utils/index.js` as if it were a model.
- Generic `summary.js` checks `.length` on a number → `203` for non-empty collections.
- `coreModels/Upload.js` registers `mongoose.model('Upload ', ...)` with a trailing space.
- `updateBySettingKey` rejects `0`/`false`; `updateManySetting` writes but can return 404.
- `server.js` starts Express without awaiting MongoDB connection; `requireDatabase` handles 503s.

---

## 3. Frontend inventory

`frontend/src`: 267 files total — **178 `.jsx`**, **57 `.js`**, 12 CSS, 10 SVG, 9 PNG, 1 ICO. Whole frontend excluding `node_modules`/`dist`: 60 `.js` (adds `.eslintrc.js`, `vite.config.js`, `rollup.config.js`), 178 `.jsx`, 0 TS.

| Directory | Files | `.js` | `.jsx` | Notes |
| --- | ---: | ---: | ---: | --- |
| root `src/` | 4 | 0 | 2 | `main.jsx`, `RootApp.jsx` + assets |
| `apps/` | 5 | 0 | 5 | `IdurarOs.jsx` gate, `ErpApp.jsx`, header, navigation |
| `router/` | 3 | 0 | 3 | 22 authenticated routes + 7 auth routes |
| `pages/` | 32 | 4 | 28 | 4 `config.js` field maps |
| `modules/` | 55 | 0 | 55 | 8 module groups incl. unrouted Dashboard/Quote |
| `components/` | 24 | 2 | 22 | Includes odd directory `outsideClick.js/` |
| `forms/` | 17 | 0 | 17 | Includes `DynamicForm/index.jsx` |
| `context/` | 24 | 0 | 24 | 5 context groups, `.jsx` even for non-JSX logic |
| `redux/` | 28 | 28 | 0 | Hand-written reducers/actions/selectors/types |
| `request/` | 6 | 6 | 0 | Global axios mutation, no generics |
| `settings/` | 3 | 0 | 3 | `useMoney`, `useDate` hooks |
| `locale/` | 7 | 5 | 2 | Dictionary lookup in `useLanguage` is commented out |
| `style/` | 30 | 0 | 0 | Assets only — no conversion needed |
| `utils/` | 10 | 9 | 1 | `dataStructure.jsx` contains JSX renderers → `.tsx` |
| `auth/` | 2 | 2 | 0 | `auth.service.js` |
| `config/` | 1 | 1 | 0 | `serverApiConfig.js` |
| `hooks/` | 7 | 0 | 7 | Custom hooks |
| `layout/` | 9 | 0 | 9 | Provider-mounting layouts |

### Tooling gaps

- `typescript` absent. `@types/react` and `@types/react-dom` present. No `@types/node`, no `@types/react-redux` (not needed for RTK 2), no `@typescript-eslint/*`, no `@types/react-quill` (add if required).
- `lint` script covers `--ext js,jsx` only; must include `ts,tsx`.
- `jsconfig.json` provides `@/* → ./*`; `vite.config.js` provides Vite alias `@ → src`.
- `vite.config.js` uses `__dirname` inside an ESM package (`"type": "module"`) — likely already fragile; must be rewritten with `fileURLToPath(import.meta.url)` when renamed to `.ts`.
- `.eslintrc.js` uses `module.exports` in an ESM package; consider renaming to `.eslintrc.cjs`.
- `rollup.config.js` is legacy/unused (references an uninstalled plugin) — leave untouched or remove in a separate cleanup.

### Patterns that shape the migration

- `@` alias used in 136 files under `src`.
- No `createSlice` and no `createAsyncThunk`: Redux uses `configureStore` + `combineReducers` with 5 root keys (`auth`, `crud`, `erp`, **`adavancedCrud`** [sic], `settings`), 5 hand-written slice folders, and `reselect` selectors.
- No typed `RootState`, `AppDispatch`, or typed hooks. Auth hydrated from `localStorage.auth` at store creation.
- 5 context groups (`adavancedCrud`, `appContext`, `crud`, `erp`, `profileContext`) each export a provider and a hook returning `[state, actions, selectors]`.
- `request/` exposes 20 methods, mutates `axios.defaults`, and normalizes errors including `jwtExpired` → localStorage cleanup + redirect.
- `DynamicForm` supports 19 field types and **mutates field config objects in place** (sets `name`/`label`). This affects how `FieldConfig` types should be declared (mutable, not `readonly`).
- `ErpApp` blocks the entire authenticated UI until settings load; a failed settings request yields an endless `PageLoader`.
- `index.html` points at `/src/main.jsx` — must be updated when the entry becomes `main.tsx`.

### Cross-stack mirrored behavior (not byte-identical)

| Backend | Frontend | Migration implication |
| --- | --- | --- |
| `settings/useMoney.js` | `settings/useMoney.jsx` | Same format keys; share **types**, not runtime code |
| `settings/useDate.js` | `settings/useDate.jsx` | Share `DateFormatSettings` type |
| `locale/useLanguage.js` | `locale/useLanguage.jsx` | Behaviors differ (dictionary active vs commented out) — do not unify |
| `utils/currencyList.js` | `utils/currencyList.js` | Backend has 2 currencies, frontend has full list — do not unify |
| `locale/translation/en_us.js` | `locale/translation/en_us.js` | Frontend has extra keys and is currently modified — do not overwrite |
| `helpers.js` | `utils/helpers.js` | Unrelated implementations despite same stem |
| `utils/countryList.js` | `utils/countryList.js` | Different data shapes — do not unify |

Byte-identical duplicates **within** a package (safe to leave duplicated during migration):
- backend: `uploadMiddleware/LocalSingleStorage.js` = `uploadMiddleware/singleStorageUpload.js`
- frontend: 5 `context/*/{actions,reducer,selectors,types}.jsx` groups partially identical; all 5 `redux/*/index.js` files identical

---

## 4. Working tree state (must be protected)

Branch `master`, HEAD `119b39d6`, tracking `origin/master`. **20 visible changes** (7 modified, 13 untracked):

Modified:
- `backend/src/controllers/appControllers/invoiceController/create.js`
- `backend/src/controllers/appControllers/invoiceController/update.js`
- `backend/src/models/appModels/Invoice.js`
- `frontend/src/apps/Navigation/NavigationContainer.jsx`
- `frontend/src/locale/translation/en_us.js`
- `frontend/src/modules/ErpPanelModule/ItemRow.jsx`
- `frontend/src/router/routes.jsx`

Untracked (new Product/InventoryStock feature work):
- backend: `models/appModels/{InventoryStock,Product,ProductCategory}.js`, `controllers/appControllers/{inventoryStock,productCategory,product}Controller/`
- frontend: `pages/{InventoryStock,Product,ProductCategory}/{config.js,index.jsx}`

These are user work, not migration scaffolding. The plan converts the **current working-tree versions** and never overwrites them with `HEAD` content. See [`06-risk-and-rollback.md`](./06-risk-and-rollback.md) §2 for the snapshot procedure.

---

## 5. Readiness verdict

| Dimension | Rating | Why |
| --- | --- | --- |
| Toolchain | Low | No TS compiler, no type packages, no build scripts |
| Module boundaries | Medium | Backend CJS with dynamic discovery; frontend ESM with static alias |
| Test safety net | **None** | No test script or test files in either package |
| Behavior documentation | Good | `CLAUDE.md` + `doc/00`–`doc/12` describe conventions and known gaps |
| Biggest blocker | High risk | Three CWD-relative glob engines + runtime alias in backend; must be fixed before any file is renamed |

**Conclusion:** migration is feasible incrementally, but Phase 0 (toolchain + characterization tests) and backend B1 (discovery/alias) are mandatory prerequisites. A big-bang conversion would almost certainly break route generation or money-path behavior.
