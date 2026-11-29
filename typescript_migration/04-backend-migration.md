# Backend Migration Plan (JavaScript → TypeScript)

Scope: `backend/src/` — **115 `.js` files** (117 including `backend/.eslintrc.js` and `backend/test-chrome.js`). Target: 100% `.ts`, strict type checking on, **no behavior change** at any step.

> This plan assumes the phases in [`01-strategy-and-decisions.md`](./01-strategy-and-decisions.md) (CommonJS emit, incremental `.js`→`.ts` rename, `dist/` output) are followed.

---

## 0. Invariants that must survive the migration

These are not stylistic — breaking them breaks the product. Re-run the checks in [`07-checklists-and-verification.md`](./07-checklists-and-verification.md) after every phase.

1. **Filenames are the API contract.** `backend/src/models/appModels/<Name>.js` → entity `<name lowercased>` (`InventoryStock.js` → `/inventorystock`). Renaming a model file renames a public route. Keep filenames identical when changing the extension.
2. **Model registration order.** `server.js` globs and `require`s all model files **before** requiring `./app`, because controllers call `mongoose.model(modelName)` at module load. Preserve this ordering.
3. **Soft delete.** Generic delete sets `removed: true`; reads filter `removed: false`. A migration that "cleans up" these filters resurrects deleted data.
4. **CWD-relative startup.** Today the backend must be started from `backend/` because globs are `./src/...`. Phase 1 removes that coupling, but during earlier phases keep running `cd backend && npm run dev`.
5. **`.env` wins over `.env.local`** (dotenv does not overwrite). `DATABASE` is required; `requireDatabase` returns 503 until MongoDB is connected.
6. **Unauthenticated surface:** `/api/login`, `/api/forgetpassword`, `/api/resetpassword`, `/public/*`, `/download/*`. Everything else under `/api` passes through `isValidAuthToken`.
7. **Custom controller directories must equal `<controllerName>`** discovered from model filenames, and must export an **object**, not a factory.
8. **Server-side money math.** Invoice totals are recomputed in `invoiceController/create.js` and `update.js` via `helpers.calculate`. Do not move totals to the client or "simplify" them during typing.
9. **Existing bugs to preserve or fix deliberately, not accidentally:**
   - Generic `summary.js` checks `.length` on a number → returns `203` for non-empty collections.
   - `models/utils/index.js` assigns `controllerName` without `const` (implicit global — will fail strict TS).
   - `modelsFiles` currently includes `utils/index.js` as if it were a model.
   - `coreModels/Upload.js` registers `mongoose.model('Upload ', ...)` with a trailing space.
   - `setup/upgrade.js` referenced by `npm run upgrade` does not exist.

**Rule for every phase:** if you encounter one of these, either leave the behavior byte-for-byte or make a separate, documented fix commit. Never mix a type annotation with a behavior change.

---

## 1. Tooling decisions for the backend

| Concern | Decision | Rationale |
| --- | --- | --- |
| Module system | Keep **CommonJS** emit (`"module": "CommonJS"`) for the whole migration | 91 files use `require`, 102 use `module.exports`; the three convention engines use **computed `require()`**, which is much safer in CJS. ESM conversion is a separate, later project. |
| Type checking | Start `"strict": false`, `"checkJs": false`, `"allowJs": true`; raise strictness per phase; end at `"strict": true`, `"allowJs": false` | Lets `.js` and `.ts` coexist during the rename. |
| Dev runner | `tsx watch src/server.ts` | Handles `.ts` and tsconfig `paths` without extra `ts-node` config. Keeps nodemon-like restart behavior. |
| Build | `tsc -p tsconfig.build.json` → `dist/` | `tsconfig.build.json` extends base and excludes tests/scratch files. |
| Runtime alias | Replace `module-alias/register` with an explicit alias bootstrap that picks `src` in dev and `dist` in prod | `tsconfig.paths` is compile-time only and will **not** rewrite emitted `require('@/...')`. See §3.2. |
| Globs | Make all globs `__dirname`-relative and match both `.js` and `.ts` | Compiled code lives in `dist/src/...`; `./src/...` patterns break. See §3.3. |
| Assets | Copy `setup/defaultSettings/*.json`, `pdf/*.pug`, and `public/` to matching paths under `dist/` | `__dirname`-based lookups in `setup/installer.js` and `routes/coreRoutes/corePublicRouter.js` assume a fixed relative layout. |
| Types for libs | Add `@types/node`, `@types/express`, `@types/cors`, `@types/cookie-parser`, `@types/compression`, `@types/multer`, `@types/express-fileupload` (or local declaration), `@types/bcryptjs`, `@types/jsonwebtoken`, `@types/lodash`, `@types/moment` (deprecated — local shim), `@types/node-cache`, `@types/pug` | No `@types/*` currently installed. `mongoose`, `joi`, `glob`, `zod`-free stack bring their own types. |

Suggested `backend/tsconfig.json` (Phase 1, transitional):

```jsonc
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "CommonJS",
    "moduleResolution": "Node",
    "lib": ["ES2022"],
    "baseUrl": ".",
    "paths": { "@/*": ["src/*"], "@shared/*": ["../shared/types/*"] },
    "rootDir": "src",
    "outDir": "dist",
    "allowJs": true,
    "checkJs": false,
    "strict": false,
    "esModuleInterop": true,
    "allowSyntheticDefaultImports": true,
    "resolveJsonModule": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "noEmitOnError": false,
    "sourceMap": true
  },
  "include": ["src/**/*.ts", "src/**/*.js", "../shared/types/**/*.d.ts"],
  "exclude": ["node_modules", "dist", "src/public"]
}
```

Final `backend/tsconfig.json` (Phase 6): set `"allowJs": false`, `"checkJs": false` (irrelevant), `"strict": true`, `"noEmitOnError": true`, remove `.js` from `include`.

Suggested `backend/package.json` script evolution:

```jsonc
// Phase 0/B1 — server is still .js; switch to .ts in B5
"dev": "tsx watch src/server.js --ignore public/",
"build": "tsc -p tsconfig.build.json && node scripts/copy-assets.mjs",
"start": "node dist/server.js",
"typecheck": "tsc --noEmit",

// Final (Phase 6) — dev may stay tsx or switch to compiled watch
"dev": "tsx watch src/server.ts"
```

Keep `setup`, `reset`, and (if implemented) `upgrade` runnable via `tsx src/setup/*.ts` during transition, then from `dist/setup/*.js` at the end. **Never run `npm run setup`/`reset` against the live database** (see `doc/00-first-time-setup.md`).

---

## 2. Phase B0 — Foundation (no source file conversions)

**Goal:** TypeScript can compile and run the entire existing JS app unchanged.

**Steps**

1. `npm i -D typescript tsx @types/node @types/express @types/cors @types/cookie-parser @types/compression @types/jsonwebtoken @types/bcryptjs @types/lodash @types/node-cache @types/express-fileupload` from `backend/`.
2. Add `tsconfig.json` and `tsconfig.build.json` as in §1.
3. Add `backend/src/types/` directory with:
   - `express.d.ts` — **do not augment Express.** Per the golden rules, `req`/`res` are `any`. Keep only a one-line `declare module 'express';` shim if module resolution needs it; otherwise omit this file.
   - `common.ts` — `ApiEnvelope<T>`, `Pagination`, `SettingValue`, `EntityDescriptor`, `ControllerMethods` (see §4).
   - `globals.d.ts` — module shims for untyped libs (e.g. `html-pdf`, deprecated `moment` types if needed).
4. Add `backend/scripts/copy-assets.mjs` to copy `src/setup/defaultSettings`, `src/pdf`, `src/locale/translation`, and `src/public` into `dist/` after build.
5. Add `"typecheck": "tsc --noEmit"` and run it — expect only implicit-any noise from `.js` (suppressed because `checkJs: false`). Zero errors is the gate.
6. Verify `npm run dev` still serves the API from `src/*.js` via `tsx`, and `npm run build && npm start` serves from `dist/`. Compare `/api/invoice/list` output before/after.

**Exit gate:** both dev and built app boot; all nine generated CRUD routes respond; unauthenticated request returns 401; PDF download works. No `.js` renamed yet.

---

## 3. Phase B1 — De-risk the convention engines (critical path)

**Goal:** Make dynamic discovery work identically from `src/` (dev) and `dist/` (prod) before any file is renamed. This is the highest-risk part of the whole migration; do it first and test it in isolation.

### 3.1 `src/models/utils/index.js`

Current behavior: `globSync('./src/models/appModels/**/*.js')`, computes `entity`, `modelName`, `controllerName`, exports `constrollersList`, `appModelsList`, `modelsFiles`, `entityList`, `routesList`.

Required changes (behavior-preserving):

```ts
// conceptual target — B1 implements this in index.js; extension changes in B3
import path from 'path';
import { globSync } from 'glob';

const cwd = __dirname; // src/models/utils in dev, dist/src/models/utils in prod
const modelFiles = globSync('../{appModels,coreModels}/*.{js,ts}', {
  cwd,
  absolute: true,
});

// dedupe by basename: prefer .ts over .js when both exist during transition
// exclude utils/index.*
```

- Declare `const controllerName = ...` (fixes the implicit global; this is a strict-mode prerequisite, not a behavior change).
- Scope the glob to the two model directories so `utils/index` is no longer treated as a model. This **does** change `modelsFiles`, but only by removing a bogus entry; verify `createCRUDController` still accepts every real model.
- Keep `entity = basename.toLowerCase()` — do not introduce separators for multiword names.
- Export an `EntityDescriptor[]` typed shape (see §4).

### 3.2 Alias bootstrap

`server.js` line 1 currently does `require('module-alias/register')` and `package.json` maps `@` → `src`. Replace with `src/registerAliases.ts`:

```ts
import path from 'path';
import moduleAlias from 'module-alias';

const target = process.env.IDURAR_BUILD === 'dist' ? 'dist' : 'src';
moduleAlias.addAlias('@', path.resolve(process.cwd(), target));
```

- `npm run dev` (tsx) → `src`; `npm start` (node dist/server.js) sets `IDURAR_BUILD=dist` → `dist`.
- Keep `package.json` `_moduleAliases` temporarily as a fallback for any module loaded before the bootstrap, then remove it once all entrypoints (`server`, `setup`, `reset`) call the bootstrap first.
- Alternatively set `NODE_ENV=production` in `npm start` and use that as the discriminator — but `IDURAR_BUILD` is explicit and avoids conflating app mode with build layout.

**Test:** `require('@/helpers')` from a file in `dist/` must resolve to `dist/helpers.js`, not `src/helpers.js`. Add a one-line smoke test in CI.

### 3.3 Remaining globs and `__dirname`

| File | Current | Target |
| --- | --- | --- |
| `src/server.js` | `globSync('./src/models/**/*.js')` then `require(path.resolve(filePath))` | `globSync(path.join(__dirname, 'models/**/*.{js,ts}'))`; dedupe, prefer `.ts`; skip `utils/`; keep registration before `require('./app')` |
| `src/controllers/appControllers/index.js` | `globSync('./src/controllers/appControllers/*/**/')`; `require('@/controllers/appControllers/' + controllerName)` | `globSync('*/', { cwd: __dirname, absolute: true })` relative to `controllers/appControllers`; use **`require(path.join(dir, name))`** (computed CJS require stays) |
| `src/locale/useLanguage.js` | `require(defaultfilePath)` | keep dynamic require, but resolve against `__dirname` so compiled locale files load |
| `src/setup/installer.js` | `path.resolve(__dirname, 'defaultSettings')` | unchanged in source; ensure `scripts/copy-assets.mjs` places JSON next to compiled installer |
| `src/routes/coreRoutes/corePublicRouter.js` | `path.join(__dirname, '../../public')` | unchanged in source; ensure `dist/src/public` exists after build |

### 3.4 Define the controller contract before typing consumers

`appApi.js` indexes controllers with string keys (`controller['create']`, etc.) and wraps every handler in `catchErrors`. Add `ControllerMethods` in `src/types/common.ts` and use it in both the factory and the generated routes so a missing method becomes a compile error:

```ts
export type Handler = (req: any, res: any) => any;
export interface ControllerMethods {
  create: Handler; read: Handler; update: Handler; delete: Handler;
  search: Handler; list: Handler; listAll: Handler; filter: Handler; summary: Handler;
  mail?: Handler; convert?: Handler;
}
```

**Exit gate:** with **zero** source files renamed, `npm run build && npm start` produces the same route table as `npm run dev`. Dump `app._router.stack` (or curl all 9 routes for `client`, `invoice`, `product`) in both modes and diff. If the route tables differ, stop and fix before continuing.

---

## 4. Phase B2 — Shared types and core utilities

**Goal:** Establish the type vocabulary that the rest of the backend (and frontend) will use.

1. Fill in `shared/types/*.d.ts` per [`03-shared-types-plan.md`](./03-shared-types-plan.md) (declaration files only — no `.ts` module with runtime values). Start with:
   - `api.d.ts` — `ApiResponse<T>`, `PaginationMeta`, `ListQuery`, `FilterQuery`
   - `entities.d.ts` — `Client`, `Invoice`, `Payment`, `Product`, `InventoryStock`, `ProductCategory`, `PaymentMode`, `Taxes`, `Admin`, `Setting`
   - `enums.d.ts` — invoice `status`, `paymentStatus`, `recurring`, setting keys (values copied from source, never invented)
   - `settings.d.ts` — `MoneyFormatSettings`, `SettingGroup`, `SettingValue`
2. In `backend/src/types/common.ts`, re-export or extend those types with backend-specific shapes (`EntityDescriptor`, `ControllerMethods`, `SettingKey`). Always use `import type` for `@shared/*`.
3. Add `src/types/express.d.ts` **only if a module shim is needed**. Do not augment `Express.Request`: `req.admin._id` stays `any`, which is the intended boundary behavior under the golden rules. Type our own assignment values (e.g. an `EntityDescriptor`), not the request object.
4. Convert **utility/leaf modules** first (no Mongoose, no Express):
   - `src/utils/currency.js`, `currencyList.js`, `countryList.js`, `is-path-inside.js`
   - `src/settings/useMoney.js`, `useDate.js`, `useAppSettings.js`, `index.js`
   - `src/locale/useLanguage.js`, `languages.js`, `translation/en_us.js` (keep the dynamic require typed as `Record<string, string>`)
   - `src/helpers.js`
   - `src/handlers/errorHandlers.js`, `src/handlers/downloadHandler/downloadPdf.js`
5. Rename each file `.js` → `.ts` in the **same commit** as adding types. No logic edits.

**Exit gate:** `npm run typecheck` clean for converted files; `npm run build` boots; PDF money formatting and date formatting produce byte-identical output on a known invoice.

---

## 5. Phase B3 — Models

**Goal:** All 12 Mongoose models typed; route generation still driven by filenames.

Convert in this order (core first, then app):

1. `models/coreModels/Admin.js`, `AdminPassword.js`, `Setting.js`, `Upload.js`
   - Define plain interfaces for **our own field shapes** (`AdminFields`, `SettingFields`, etc.). Do not use `Model<T>`, `HydratedDocument`, or `InferSchemaType`; export the model as `any`: `const Admin: any = mongoose.model('Admin', schema)`.
   - **Preserve** the trailing space in `mongoose.model('Upload ', ...)` — fix only in a separate documented change.
2. `models/appModels/Client.js`, `PaymentMode.js`, `Taxes.js`, `ProductCategory.js`, `Product.js`, `InventoryStock.js`, `Payment.js`, `Invoice.js`
   - Every model keeps `removed: { type: Boolean, default: false }`, `enabled` where present, `createdBy` where present, `mongoose-autopopulate` plugin, and `created`/`updated` timestamps.
   - Export a plain interface per model from the same file or from `shared/types/entities.d.ts`, describing only fields we own. No schema-inference helpers, no Mongoose document generics — the model instance and query results are `any` at the controller boundary.
   - `Invoice.js` has uncommitted local modifications in the working tree — see [`06-risk-and-rollback.md`](./06-risk-and-rollback.md) §2. Convert the **current working-tree version**, not `HEAD`.
3. `models/utils/index.ts` (already reworked in B1) — finalize its return types.

**Do not** add helper modules under `src/models/` — the boot glob would `require` them as models. Put helpers in `src/types/` or `src/utils/` instead.

**Exit gate:** `mongoose.modelNames()` at startup contains exactly the same names as before (including `'Upload '`); `GET /api/<entity>/list` works for all 8 app entities; generic `summary` still returns `203` (i.e. unchanged).

---

## 6. Phase B4 — Generic CRUD factory and middleware

**Goal:** Type the machinery that all entities share before typing individual controllers.

Convert in dependency order:

1. `controllers/middlewaresControllers/createCRUDController/` — 10 files:
   `create.js`, `read.js`, `update.js`, `remove.js`, `search.js`, `filter.js`, `summary.js`, `listAll.js`, `paginatedList.js`, `index.js`
   - Type each as `(Model: any, req: any, res: any) => Promise<any>`; annotate our own return values/objects where useful, but leave Mongoose/Express objects as `any`.
   - Keep `removed: false` filters verbatim; keep `deleted: true` soft-delete semantics.
   - Keep the broken `summary` `.length` check unchanged (or fix in a separate commit with docs + tests).
2. `controllers/middlewaresControllers/createAuthMiddleware/` — 9 files:
   `authUser.js`, `checkAndCorrectURL.js`, `forgetPassword.js`, `index.js`, `isValidAuthToken.js`, `login.js`, `logout.js`, `resetPassword.js`, `sendMail.js`
   - Use `req: any`, `res: any`; do not import Express types. Preserve the unauthenticated allowlist and 401 `jwtExpired` response.
3. `controllers/middlewaresControllers/createUserController/` — 5 files:
   `index.js`, `read.js`, `updatePassword.js`, `updateProfile.js`, `updateProfilePassword.js`
   - Keep password-change demo guard and `AdminPassword.loggedSessions` behavior unchanged.
4. `middlewares/settings/` — 7 files (`loadSettings.js`, `listAllSettings.js`, `listBySettingKey.js`, `readBySettingKey.js`, `increaseBySettingKey.js`, `updateBySettingKey.js`, `index.js`)
   - Remember `updateBySettingKey` rejects `0`/`false`; do not "fix" during typing.
5. `middlewares/inventory/` — `generateUniqueNumber.js`, `index.js` (new uncommitted work — convert current version).
6. `middlewares/uploadMiddleware/` — `index.js`, `singleStorageUpload.js`, `LocalSingleStorage.js`, `DoSingleStorage.js`, `img402Upload.js`, `utils/LocalfileFilter.js`, `utils/fileFilterMiddleware.js`
   - Type the multer/fileupload request augmentation; keep img402 URL storage behavior and the 10 MB limit.
7. `middlewares/serverData.js`, `config/database.js`
   - `database.ts`: type `getDatabaseUrl`, `isConfigured`, `connectDatabase(override?)`, `requireDatabase`. Preserve deduped connection promise and `readyState === 1` short-circuit.
8. `controllers/coreControllers/settingController/` — 6 files; `adminController/`, `adminAuth/`, `setup.js`.
9. `routes/coreRoutes/` and `routes/appRoutes/appApi.js` — type the router tables; `appApi.js` should iterate `routesList: EntityDescriptor[]` and use `ControllerMethods` so missing handlers fail at compile time.

**Exit gate:** create/read/update/delete/search/filter/list/listAll/summary all work for `client` and `invoice`; auth still returns 401 unauthenticated; `updateManySetting` still writes but may return 404 (known legacy behavior); settings survive reload.

---

## 7. Phase B5 — Custom controllers and remaining core files

Convert in this order:

1. `controllers/appControllers/index.ts` — finalize dynamic discovery typing; keep object export (`module.exports = appControllers()` equivalent).
2. Custom controllers, simplest first:
   - `inventoryStockController/`, `productCategoryController/` (uncommitted new work — convert current files)
   - `clientController/` (summary override)
   - `productController/` (create + summary — uncommitted new work)
   - `paymentModeController/`, `taxesController/` (delete/override generic handlers)
   - `paymentController/` — 6 files (`create`, `update`, `remove`, `summary`, `sendMail`, `index`)
   - `invoiceController/` — 9 files (`create`, `update`, `paginatedList`, `read`, `remove`, `schemaValidate`, `sendMail`, `summary`, `index`)
     - **`create.js` and `update.js` are modified in the working tree** — convert those exact versions.
     - Keep `helpers.calculate` server-side totals and payment-credit rules.
     - Keep `sendMail.js` as a stub; enabling email is a separate feature.
3. `controllers/pdfController/index.js` — keep `pugFiles` list behavior; type only the parts of the template variable bag we produce (`settings`, formatter outputs); Pug/`html-pdf`/`moment` objects are `any`.
4. `controllers/coreControllers/setup.js`, `src/setup/` — `installer.js`, `setup.js`, `reset.js` (and optionally implement the missing `upgrade.js` as a separate task).
5. Remaining `src/*.js`: `app.js`, `server.js` (extension change here, not in B1). `helpers.js`, `emailTemplate/`, and `handlers/` were already converted in B2.
6. Package-root `test-chrome.js` (outside `src/`) — either convert or delete after confirming it is dead scratch code.

**Exit gate:** all 8 custom controllers discovered and mounted; invoice create/update totals identical on a fixture invoice; payment credit adjusts by delta on edit; PDF generation for Invoice/Quote/Offer/Payment unchanged; setup wizard still works on a **scratch** database.

---

## 8. Phase B6 — Strictness and cleanup

1. Set `"strict": true`, `"allowJs": false`, `"noEmitOnError": true`; remove `.js` from `include`.
2. Delete `jsconfig.json` (replaced by `tsconfig.json`) only after editors confirm `@/*` resolution.
3. Remove `module-alias/register` and `_moduleAliases` from package.json if the explicit bootstrap covers all entrypoints.
4. Optional lint setup: `eslint` + `@typescript-eslint` with **`@typescript-eslint/no-explicit-any: 'off'`** and no type-aware unsafe-`any` rules (golden rules, decision D24). Do not add rules that fight boundary `any`.
5. Fix any strict errors with type-only changes. If a strict error reveals a real bug, split it into a separate commit with its own test.
6. Update docs per [`CLAUDE.md`](../CLAUDE.md) §13:
   - glob/model filename/route changes → `doc/01`, `doc/02`, `doc/03`, `doc/08`
   - CRUD response envelope/status codes → `doc/02`, `doc/03`
   - auth/session changes → `doc/07`
   - setup/env/build script changes → `doc/00`, `doc/10`, `doc/11`, `doc/12`
   - new build/run commands → root `README.md`, `CLAUDE.md` §1

**Exit gate:** clean `npm run typecheck`, clean `npm run build`, full verification checklist in [`07-checklists-and-verification.md`](./07-checklists-and-verification.md), and a final diff review confirming no behavior changes slipped in.

---

## 9. Suggested commit series

| Commit | Contents |
| --- | --- |
| `build(backend): add TypeScript toolchain and dist build` | B0 only; no behavior change |
| `refactor(backend): make glob discovery and alias build-layout independent` | B1; route-table diff attached to PR |
| `types(shared): add API/entity contracts` | shared/types initial set |
| `refactor(backend): convert utils, settings, locale, handlers to TS` | B2 |
| `refactor(backend): convert models to TS` | B3 |
| `refactor(backend): convert CRUD factory, middleware, routers to TS` | B4 |
| `refactor(backend): convert custom controllers to TS (part 1/2)` | B5 client/product/inventory/taxes/paymentmode |
| `refactor(backend): convert invoice and payment controllers to TS` | B5 high-risk money paths |
| `refactor(backend): enable strict mode and finalize build` | B6 + docs |

Each commit must be independently buildable and revertible. Do not squash across phases — the route-table diff evidence lives in the B1 commit.
