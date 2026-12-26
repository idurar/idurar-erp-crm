# 02 — Backend Development Guide

Implementation-level guide to `backend/`. Read [01-architecture.md](./01-architecture.md) first for the request lifecycle; this document explains how to change it safely.

---

## 1. Runtime and scripts

`backend/package.json` declares Node `20.9.0` / npm `10.2.4` and the following scripts:

| Command | What it runs | Notes |
| --- | --- | --- |
| `npm start` | `tsx src/server.ts` | Starts the TypeScript source directly; `tsx` is a runtime dependency so this works with production-only installs. Still reads `.env`. |
| `npm run dev` | `tsx watch src/server.ts --ignore public/` | Use during development; ignores file drops in `src/public/`. |
| `npm run setup` | `tsx src/setup/setup.ts` | Creates the owner (`SETUP_ADMIN_EMAIL`/`SETUP_ADMIN_PASSWORD`, default `admin@admin.com`/`admin123`) and seeds the default settings; **run once per fresh DB** (a second run fails with `Application is already installed.`). Rolls back on failure. Needs `DATABASE`. |
| `npm run reset` | `tsx src/setup/reset.ts` | Deletes Admin/AdminPassword/Setting and the setup lock. Destructive. |
| `npm run build` | `tsc -p tsconfig.build.json && node scripts/copy-assets.mjs` | Emits CommonJS to `dist/` and copies Pug templates/public assets. |
| `npm run typecheck` | `tsc --noEmit` | Strict type check of `src/` and `../shared/types/`. |
| `npm test` | `node --test test/*.test.mjs test/setup/*.test.mjs` | Characterization tests for routes, models, money math and formatters, plus the first-time setup suite in `test/setup/`, which runs against a throwaway real `mongod` (`mongodb-memory-server`; the binary is downloaded on the first run, or set `MONGOMS_SYSTEM_BINARY` to a local `mongod`). Never touches `DATABASE` from `.env`. |
| `npm run upgrade` | `node src/setup/upgrade.js` | Script declared in `package.json`; the file is not present in this snapshot — see `12`. |

Run these from `backend/`. Discovery globs are resolved from `src/` (dev) or `dist/` (build), so scripts no longer depend on the shell CWD. The server, setup and reset scripts still read `.env`/`.env.local` from the `backend/` directory.

All backend sources are TypeScript (`.ts`), emitted as CommonJS. Keep CommonJS `require`/`module.exports` at module boundaries: model discovery, alias resolution and the dynamic controller factory depend on the current runtime shape. Types at external boundaries (Express, Mongoose, Joi, AWS, `glob`) use explicit `any` where the library boundary is untyped; see `migration/any-register.md`. Do not add helper modules under `src/models/` — every file there is loaded at boot.

---

## 2. Environment configuration

`server.ts` loads `<backend>/.env` first, then `<backend>/.env.local`. Since dotenv does not overwrite variables that are already set, **`.env` takes precedence for duplicate keys**; `.env.local` fills in missing keys. `pdfController/index.ts` and setup/reset scripts also load both files themselves.

| Variable | Used by | Purpose / example |
| --- | --- | --- |
| `DATABASE` | `server.ts`, `setup.ts`, `reset.ts` | MongoDB URI. Required. `#DATABASE = "mongodb://localhost:27017"` in committed `.env` is commented out. |
| `JWT_SECRET` | auth middleware, `authUser.ts`, `resetPassword.ts` | Signs/verifies tokens. Must be a long random secret in production. |
| `PORT` | `server.ts` | Optional; defaults to `8888`. |
| `NODE_ENV` | `server.ts`, setup config | Set to `production` in the committed `.env`; no behavior in this codebase is gated on it, and `npm run production` only sets it without starting the server. |
| `TRUST_PROXY` | `app.ts` via `config/trustProxy.ts` | Optional reverse-proxy trust for `req.ip` (used by rate limiting). Defaults to `loopback`; set a hop count, an address list, or `0` for a directly exposed API. |
| `PUBLIC_SERVER_FILE` | `pdfController/index.ts` | Public base URL used to build logo URLs inside Pug PDFs; e.g. `http://localhost:8888/`. |
| `RESEND_API` | `createAuthMiddleware/sendMail.ts` | API key for password-reset emails. Without it, reset email delivery fails. |
| `OPENAI_API_KEY` | read in `server.ts` | Declared but not used by any controller in this snapshot. |
| `OPENSSL_CONF` | committed `.env` set to `/dev/null` | Workaround for legacy OpenSSL issues; usually unnecessary on Node 20. |

Dependencies such as `express-fileupload`, `@aws-sdk/client-s3`, and `node-cache` are installed but not wired into the current request path. Do not assume they are active.

---

## 3. Module resolution and file registration

TypeScript `paths` in `backend/tsconfig.json` map `@/*` to `./src/*`. A small runtime bootstrap keeps the alias working in emitted CommonJS:

```js
// backend/src/registerAliases.ts
const moduleAlias = require('module-alias');
moduleAlias.addAlias('@', __dirname);
```

`require('./registerAliases')` in `server.ts` makes `@/controllers/...` resolve to `src/controllers/...` in dev and `dist/controllers/...` in the built app. Setup/reset scripts bootstrap the same alias before loading controllers.

Model registration happens once at boot:

```js
const modelsFiles = globSync(path.join(__dirname, 'models/**/*.{js,ts}'));
for (const filePath of modelsFiles) require(path.resolve(filePath));
```

**Rule:** every file under `src/models/` must be a valid module that calls `mongoose.model(...)` at load time. A helper file placed there would be required too.

---

## 4. Express layers and mounting order

| Mount | Router | Auth | Purpose |
| --- | --- | --- | --- |
| `/api` | `coreAuthRouter` | public except logout | `login`, `forgetpassword`, `resetpassword`, `logout` (logout itself uses the token middleware) |
| `/api` | `coreApiRouter` | `isValidAuthToken` | admin profile/password, all setting endpoints |
| `/api` | `erpApiRouter` | `isValidAuthToken` | generated CRUD for business entities |
| `/download` | `coreDownloadRouter` | public | streams generated PDFs |
| `/public` | `corePublicRouter` | public | serves uploaded images with path-traversal check |

Because routes are mounted in order, a path defined in an earlier router wins. If you add a new protected router, mount it after the auth middleware.

---

## 5. The entity convention engine

`backend/src/models/utils/index.ts` is the source of truth for what "an entity" is:

```js
const appModelsFiles = globSync(path.join(__dirname, 'appModels/**/*.{js,ts}'));

for (const filePath of appModelsFiles) {
  const base = basename(filePath, extname(filePath));        // Client
  const modelName = base.charAt(0).toUpperCase() + base.slice(1);
  const entity = base.toLowerCase();                         // client
  const controllerName = base.charAt(0).toLowerCase() + base.slice(1) + 'Controller';
  routesList.push({ entity, modelName, controllerName });
}
```

Export maps:

| Export | Content | Consumer |
| --- | --- | --- |
| `routesList` | `{ entity, modelName, controllerName }` per business model | `appApi.ts`, `appControllers/index.ts` |
| `modelsFiles` | all model basenames (core + app) | CRUD factory validation |
| `appModelsList`, `entityList`, `constrollersList` | parallel arrays | convenience / future tooling |

`appApi.ts` generates nine endpoints per entity, plus two conditional ones:

```js
router.route(`/${entity}/create`).post(catchErrors(controller['create']));
router.route(`/${entity}/read/:id`).get(catchErrors(controller['read']));
router.route(`/${entity}/update/:id`).patch(catchErrors(controller['update']));
router.route(`/${entity}/delete/:id`).delete(catchErrors(controller['delete']));
router.route(`/${entity}/search`).get(catchErrors(controller['search']));
router.route(`/${entity}/list`).get(catchErrors(controller['list']));
router.route(`/${entity}/listAll`).get(catchErrors(controller['listAll']));
router.route(`/${entity}/filter`).get(catchErrors(controller['filter']));
router.route(`/${entity}/summary`).get(catchErrors(controller['summary']));

if (['invoice', 'quote', 'payment'].includes(entity)) {
  router.route(`/${entity}/mail`).post(catchErrors(controller['mail']));
}
if (entity === 'quote') {
  router.route(`/${entity}/convert/:id`).get(catchErrors(controller['convert']));
}
```

**Renaming a model file renames a public API route.** Treat model filenames as API contracts.

---

## 6. Controller factory and override strategy

`createCRUDController(modelName)` returns bound handlers:

```js
const Model = mongoose.model(modelName);
return {
  create:  (req, res) => create(Model, req, res),
  read:    (req, res) => read(Model, req, res),
  update:  (req, res) => update(Model, req, res),
  delete:  (req, res) => remove(Model, req, res),
  list:    (req, res) => paginatedList(Model, req, res),
  listAll: (req, res) => listAll(Model, req, res),
  search:  (req, res) => search(Model, req, res),
  filter:  (req, res) => filter(Model, req, res),
  summary: (req, res) => summary(Model, req, res),
};
```

`appControllers/index.ts` prefers a directory matching `<entity>Controller` if present. To customize only part of an entity, use the invoice pattern:

```js
// backend/src/controllers/appControllers/widgetController/index.ts
const mongoose = require('mongoose');
const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');
const methods = createCRUDController('Widget');   // generic baseline
const create = require('./create');

// appApi calls controller.create(req, res). If your handler is (Model, req, res),
// wrap it instead of assigning it directly:
methods.create = (req, res) => create(mongoose.model('Widget'), req, res);

// A custom list handler in this codebase uses (req, res), not generic (Model, req, res):
// methods.list = require('./paginatedList');

module.exports = methods;
```

Keep custom handler files small and single-purpose (`create.ts`, `update.ts`, `summary.ts`) — that matches the repository's style and makes overrides easy to review.

**Important:** if a custom controller directory exists but omits a method that `appApi.ts` mounts, the route calls `undefined` and Express will throw. Export the full method set via the factory baseline.

---

## 7. Generic handler behaviour reference

| Handler | Query / body inputs | Data access | Notable behaviour |
| --- | --- | --- | --- |
| `create` | `req.body` | `new Model({...req.body, removed:false}).save()` | Blindly accepts body fields; Mongoose schema filters unknown paths. |
| `read` | `:id` | `findOne({_id, removed:false})` | 404 if missing. |
| `update` | `:id`, `req.body` | `findOneAndUpdate(..., {new:true, runValidators:true})` | Forces `removed:false`. |
| `delete` | `:id` | `findOneAndUpdate(..., {$set:{removed:true}})` | Soft delete only. |
| `list` | `page`, `items`, `sortBy`, `sortValue`, `q`, `fields`, `filter`, `equal` | `find().skip().limit().sort().populate()` + `countDocuments()` | `skip = page*limit - limit`; defaults `sortBy=enabled`, `sortValue=-1`, `items=10`; **203 with `success:true`** when count is 0; rejects a non-schema `filter`, `removed` and object `equal` with 400. |
| `listAll` | `sort`, `enabled` | `find({removed:false})` sorted by `created` | 203 + `success:false` when empty. |
| `search` | `q`, `fields` (comma-separated, default `name`) | `find({$or:[...]}).where('removed', false).limit(20)` | Matches `q` literally through `@/utils/queryParams`; 202 + `success:false` when no matches. |
| `filter` | `filter`, `equal` (both required) | `find({[filter]: equal, removed:false})` | 403 when params missing; 400 for a non-schema `filter` or `removed`; empty array is 200, not 404. |
| `summary` | `filter`, `equal` | two `countDocuments()` calls | Returns `{countFilter, countAllDocs}`, but the **generic implementation is broken** because it checks `.length` on a number; see [12-troubleshooting-and-known-gaps.md](./12-troubleshooting-and-known-gaps.md). All current entities override it. |

All responses follow:

```json
{ "success": true, "result": ..., "message": "...", "pagination": { "page": "1", "pages": 3, "count": 25 } }
```

---

## 8. Validation and error handling

### 8.1 Joi validation

Login, forgot-password, reset-password, and invoice create use Joi directly inside controllers. `invoiceController/schemaValidate.ts` requires `client`, `number`, `year`, `status`, `date`, `expiredDate`, `items`, `taxRate`, and items' `itemName`, `quantity`, `price`, `total`. **Create does not reject `items: []`; update separately returns 400 for empty items.** `notes` may be empty.

A validation failure returns 400 with `message: details[0].message`; login validation returns 409 with `errorMessage`.

**Recommendation:** extract Joi schemas to `schemaValidate.ts` next to each custom controller so frontend and backend validation stay comparable.

### 8.2 `catchErrors`

```js
exports.catchErrors = (fn) => (req, res, next) =>
  fn(req, res, next).catch((error) => {
    if (error.name == 'ValidationError')
      return res.status(400).json({ success:false, result:null, message:'Required fields are not supplied', controller: fn.name, error });
    return res.status(500).json({ success:false, result:null, message:error.message, controller: fn.name, error });
  });
```

Every async route must be wrapped. The generic route factory already does this; wrap any custom route you add manually.

`errorHandlers.notFound` returns 404 `{success:false, message:"Api url doesn't exist "}`. `productionErrors` also returns 500 with error details (despite the comment claiming stack traces are hidden).

---

## 9. Settings subsystem

- Model: `Setting` with `settingCategory`, `settingKey` (lowercase), `settingValue` (Mixed), `valueType`, `isPrivate`, `isCoreSetting`, `removed`, `enabled`.
- Default values: `backend/src/setup/defaultSettings/{appSettings,clientSettings,companySettings,financeSettings,invoiceSettings,moneyFormatSettings,quoteSettings}.json`.
- `loadSettings()` flattens all settings to `{ settingKey: settingValue }`; `useMoney()`/`useDate()` consume that map. Backend `useLanguage()` accepts `{selectedLang}` but currently always loads `en_us`.
- `increaseBySettingKey({ settingKey })` performs `$inc: { settingValue: 1 }` and swallows errors (returns `null`).
- `generateUniqueNumber(uniqueId, length=13)` builds `DDMMYY + 3-digit random + zero-padded id`; it is an exported helper, not currently wired into any route.

Writing a setting:

```js
// PATCH /api/setting/updateBySettingKey/:settingKey
{ "settingValue": "Europe/Paris" }
```

`updateBySettingKey` returns 202 if `settingKey` is missing or **`!settingValue`** is true, 404 if the key does not exist. Thus `false`, `0`, `''`, `null`, and `undefined` are rejected; use `updateManySetting` for booleans or fix the guard before relying on it. The route uses `settingController/updateBySettingKey.ts`; `middlewares/settings/updateBySettingKey.ts` has the same falsy guard but is not what `coreApi.ts` calls.

---

## 10. Upload pipeline

`singleStorageUpload({ entity, fieldName, fileType, uploadFieldName })` returns a multer middleware:

1. **Multipart file part is always `.single('file')`**, regardless of `fieldName`/`uploadFieldName`. `fieldName` chooses the JSON body key receiving the saved path; `uploadFieldName` is accepted but unused.
2. Stores files in `src/public/uploads/<entity>/<slug>-<5charID><ext>`.
3. Sets `req.upload = { fileName, fieldExt, entity, fieldName, fileType, filePath }`.
4. Writes `req.body[fieldName] = 'public/uploads/<entity>/<fileName>'`, i.e. the controller receives a path string rather than file bytes.
5. MIME filtering via `utils/LocalfileFilter.ts` supports `image`, `pdf`, `video`, `audio`, `text`, `excel`, `compressed` prefixes; `default` accepts everything.

Used by:

- `PATCH /api/admin/profile/update` — multipart part `file`, saved to `photo`, `image`.
- `PATCH /api/setting/upload/:settingKey?` — multipart part `file`, saved to `settingValue`, `image` (company logo/icon).

Serving: `/public/<subPath>/<directory>/<file>` maps into `src/public`, with `isPathInside()` rejecting escapes (400).

**Recommendation:** MIME type is client-declared. Add extension allowlists, size limits, and antivirus scanning before accepting uploads from an untrusted network.

---

## 11. PDF generation

`pdfController.generatePdf(modelName, info, result, callback)`:

- Only handles `invoice`, `offer`, `quote`, `payment` (case-insensitive).
- Deletes an existing target file first.
- Loads settings from MongoDB, resolves language via backend locale, builds `moneyFormatter` and `dateFormat`.
- Injects `settings.public_server_file = process.env.PUBLIC_SERVER_FILE` for logo URLs.
- Renders `src/pdf/<ModelName>.pug` with Pug; writes via `html-pdf` with `format` from `info`, A4 portrait, 10 mm border. **No directory is created**; ensure `backend/src/public/download/<entity>/` exists (this snapshot has no `src/public/download` directory).
- Calls the callback after the file is written; `downloadPdf.ts` then calls `res.download()`.

`invoiceController/create.ts` pre-assigns `pdf: 'invoice-<id>.pdf'` to the document so the UI can construct a download link before the file exists.

To change a PDF: edit the Pug template (layout/CSS/logo/fields) or `settings/useMoney.ts`/`useDate.ts` for formatting. Do not change the filename convention in `downloadPdf.ts` unless you also update all consumers.

---

## 12. Email and AI hooks

- Password reset: `forgetPassword.ts` returns the same generic `200` for every syntactically valid email, then generates a 32-byte `crypto.randomBytes` reset token (64 hex chars) for registered addresses only, stores it with a 15-minute `resetTokenExpires` in `AdminPassword`, builds `<base_url>/resetpassword/<userId>/<token>` using `settings/useAppSettings.ts` defaults (`noreply@idurarapp.com`, `https://cloud.idurarapp.com`), and sends via Resend. The base URL is hard-coded in code, not read from DB settings. `resetPassword.ts` validates `userId` as a 24-char hex id, rejects missing/expired tokens, unsets the token (single use), increments `sessionVersion`, and replaces `loggedSessions`; login and `isValidAuthToken` check that version so a concurrent login cannot keep a pre-reset session.
- `invoiceController/sendMail.ts` in this snapshot is a stub: `POST /api/invoice/mail` returns `{success:true, message:'Please Upgrade to Premium  Version to have full features'}` and sends nothing.
- `OPENAI_API_KEY` is read at boot but no AI feature is implemented.

---

## 13. Recipe: adding a custom backend endpoint

Example: `GET /api/invoice/stats` for the owner dashboard.

1. **Controller function** — `backend/src/controllers/appControllers/invoiceController/stats.ts`:

```js
const mongoose = require('mongoose');
const Model = mongoose.model('Invoice');

const stats = async (req, res) => {
  const [paid, unpaid] = await Promise.all([
    Model.countDocuments({ removed: false, paymentStatus: 'paid' }),
    Model.countDocuments({ removed: false, paymentStatus: 'unpaid' }),
  ]);
  return res.status(200).json({
    success: true,
    result: { paid, unpaid },
    message: 'Invoice statistics',
  });
};
module.exports = stats;
```

2. **Register on the existing custom controller** — in `invoiceController/index.ts`: `methods.stats = require('./stats');`
3. **Add the route** — `backend/src/routes/appRoutes/appApi.ts`, inside `routerApp` or a dedicated `router.route('/invoice/stats').get(...)`:

```js
if (entity === 'invoice') {
  router.route('/invoice/stats').get(catchErrors(controller['stats']));
}
```

4. **Frontend call** — `request.get({ entity: 'invoice/stats' })` (axios base URL already ends in `/api/`).
5. **Verify** with `curl -H "Authorization: Bearer $TOKEN" http://localhost:8888/api/invoice/stats`.

Route order matters: register specific static paths before `/:id` paths if you add them to a router that already has a `:id` route.

---

## 14. Working practices for backend changes

- Keep controllers thin: validate → compute → persist → respond. Put reusable calculations in `helpers.ts` or `middlewares/`.
- Always filter `removed: false` in new queries.
- Always inject `createdBy: req.admin._id` on owner-scoped documents (the generic factory does **not** do this).
- Use `currency.js` helpers (`calculate.add/sub/multiply/divide`) for money math to avoid float drift.
- Do not return raw `error` objects to clients in production; current code does — Recommendation: add a sanitizing error middleware.
- The test suite (`npm test`) covers route registration, model registry, generic update, formatters and first-time setup. Recommendation: add integration tests for JWT rejection, soft delete, and invoice totals before large refactors.
