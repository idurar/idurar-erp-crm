# 03 — Backend API Reference

Reference for the HTTP surface exposed by `backend/src/app.js`. Base URL in development is `http://localhost:8888/`; API routes are mounted under `/api`.

---

## 1. Conventions

### Base URLs

| Environment | API base | Source |
| --- | --- | --- |
| Local dev (default) | `http://localhost:8888/api/` | `frontend/src/config/serverApiConfig.js` |
| Prod / `VITE_DEV_REMOTE=remote` | `VITE_BACKEND_SERVER + 'api/'` | must end with `/` |
| Vite dev proxy | `/api` → `http://localhost:8888/` | `frontend/vite.config.js` (the SPA normally calls the absolute URL, so the proxy is a fallback) |

### Authentication

```http
Authorization: Bearer <token>
```

- Token obtained from `POST /api/login`.
- All `/api` routes except `login`, `forgetpassword`, `resetpassword` require it.
- `isValidAuthToken` verifies the JWT with `JWT_SECRET`, checks that the user exists and is not removed, and requires the exact token to be present in `AdminPassword.loggedSessions`.
- Failure returns 401 with `jwtExpired: true`; the frontend clears `localStorage.auth` and redirects to `/logout`.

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
| 203 | Empty list; sometimes `success:false` (`list`, `listAll`) |
| 400 | Joi/Mongoose validation error, invalid filter value, bad file path |
| 401 | Missing/invalid/expired/logged-out token |
| 403 | Invalid credentials, disabled account, invalid reset token, missing filter params |
| 404 | Document/route/account/model not found |
| 409 | Invalid credentials payload, disabled account |
| 500 | Unhandled controller error |

---

## 2. Public authentication endpoints

| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| POST | `/api/login` | `{ email, password, remember? }` | Joi-validates email/password. Password is compared with bcrypt against `salt + password`. Token expires in `24h`, or `8760h` (365 days) when `remember` is truthy. Token is pushed into `loggedSessions`. Response `result` contains `_id, name, surname, role, email, photo, token, maxAge`. |
| POST | `/api/forgetpassword` | `{ email }` | Generates `shortid` reset token, stores it in `AdminPassword.resetToken`, emails a link via Resend. Uses hard-coded `https://cloud.idurarapp.com` base from `useAppSettings()` — change it for self-hosted installs. |
| POST | `/api/resetpassword` | `{ password, userId, resetToken }` | Verifies token, rehashes password with a new salt, pushes a fresh 24h token into `loggedSessions`, returns a login response. |
| POST | `/api/logout` | *(token in header)* | Protected by `isValidAuthToken`; pulls the exact token from `loggedSessions`. Without a token header it clears all sessions. |

Login example:

```bash
curl -s -X POST http://localhost:8888/api/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@admin.com","password":"admin123"}'
```

Default credentials exist only after `npm run setup` on a fresh database: `admin@admin.com` / `admin123`. Change the password immediately.

---

## 3. Core protected endpoints (owner & settings)

Mounted from `backend/src/routes/coreRoutes/coreApi.js` behind `isValidAuthToken`.

### 3.1 Admin

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/admin/read/:id` | Generic `read` for `Admin`. |
| PATCH | `/api/admin/password-update/:id` | Generic `update` — sends raw fields to the Admin model; for real password changes use the profile endpoints below. |
| PATCH | `/api/admin/profile/password` | Profile password update. |
| PATCH | `/api/admin/profile/update` | multipart/form-data; `photo` field is uploaded via `singleStorageUpload({ entity:'admin', fieldName:'photo', fileType:'image' })`. |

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
| PATCH | `/api/setting/updateBySettingKey/:settingKey?` | `{ settingValue }` | 202 when key/value missing (note: falsy values are rejected by the guard). |
| PATCH | `/api/setting/upload/:settingKey?` | multipart `file` | Uploads an image, writes its path to `settingValue`. |
| PATCH | `/api/setting/updateManySetting` | `{ settings: [{settingKey, settingValue}, ...] }` | Bulk `updateOne`; 202 on malformed/empty input. |

There is no `DELETE /api/setting/...` route (it is commented out in the router).

---

## 4. Generated CRUD endpoints

Generated by `backend/src/routes/appRoutes/appApi.js` from the filenames in `backend/src/models/appModels/`.

**Entities present in this snapshot:** `client`, `invoice`, `payment`. Frontend routes also mention `quote`, `payment/mode`, and `taxes`, but their models/controllers are not in this snapshot, so those API routes are not registered here (see `12-troubleshooting-and-known-gaps.md`).

For `<entity>` ∈ `{client, invoice, payment}`:

| Method | Path | Query params | Handler behaviour |
| --- | --- | --- | --- |
| POST | `/api/<entity>/create` | — | Generic create, or custom for `invoice`/`payment`. |
| GET | `/api/<entity>/read/:id` | — | 404 if missing. |
| PATCH | `/api/<entity>/update/:id` | — | Generic update, or custom for `invoice`/`payment`. |
| DELETE | `/api/<entity>/delete/:id` | — | Soft delete (`removed:true`). |
| GET | `/api/<entity>/search` | `q`, `fields` (comma list, default `name`) | Case-insensitive regex, max 20 results, 202 on no match. |
| GET | `/api/<entity>/list` | `page`, `items`, `sortBy`, `sortValue`, `q`, `fields`, `filter`, `equal` | Paginated; `skip = page*items - items`; defaults `page=1`, `items=10`, `sortBy=enabled`, `sortValue=-1`; 203 when empty. |
| GET | `/api/<entity>/listAll` | `sort=asc\|desc`, `enabled` | All non-removed docs sorted by `created`; 203 when empty. |
| GET | `/api/<entity>/filter` | `filter=<field>`, `equal=<value>` | 403 if either param missing. |
| GET | `/api/<entity>/summary` | `filter`, `equal` | `{ countFilter, countAllDocs }`. |
| POST | `/api/invoice/mail` | JSON | In this snapshot returns a premium-upgrade stub; sends no email. |
| POST | `/api/payment/mail` | JSON | Mail handler registered by the generator for `payment`. |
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

- Requires `client, number, year, status, date, expiredDate, items[], taxRate` (and for items: `itemName, quantity, price, total`).
- Recomputes each `item.total = quantity * price`, `subTotal`, `taxTotal = subTotal * taxRate/100`, `total = subTotal + taxTotal`.
- Sets `paymentStatus` to `paid` when `total - discount === 0`, else `unpaid`.
- Injects `createdBy` from the authenticated owner on create.
- Increments the `last_invoice_number` setting.
- Assigns `pdf: invoice-<id>.pdf` to the saved document.

---

## 5. Files, images, and PDFs

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/public/<subPath>/<directory>/<file>` | public | Serves `backend/src/public/...`. Each path segment is decoded separately and checked with `isPathInside()`; escaping the root returns 400; missing file returns 404. Used for uploaded logos/photos. |
| GET | `/download/<directory>/<file>` | public | Derives model name from `<directory>` (e.g. `invoice` → `Invoice`), loads the document by id parsed from `<file>`, renders the matching Pug template, and streams the PDF. 404 for unknown model; 400 for invalid id/missing fields. |

Expected PDF filename pattern: `<entity>-<documentId>.pdf`, e.g. `invoice-65f1a2....pdf`.

---

## 6. Frontend request layer mapping

`frontend/src/request/request.js` maps UI calls to these endpoints:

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

On non-2xx responses, `errorHandler.js` shows an Ant Design notification, and clears auth state on `jwtExpired` or `JsonWebTokenError`.

---

## 7. Adding a new endpoint: API contract checklist

1. Decide if it belongs to an entity (custom controller) or core (new router file in `coreRoutes`).
2. Wrap the handler in `catchErrors()` when mounting.
3. Use the standard `{success, result, message}` envelope.
4. Return meaningful status codes; document any 202/203-with-`success:false` cases.
5. Filter `removed:false`, and set `createdBy` from `req.admin._id` for owner-owned documents.
6. Update this file in the same commit, plus the frontend `request` method if the UI needs it.

See [02-backend-development.md](./02-backend-development.md) §13 for a worked example and [08-extend-entity-playbook.md](./08-extend-entity-playbook.md) for the full entity flow.
