# 07 — Authentication, Authorization & Security

This application has **one account**: the owner (`role: 'owner'`). There is no role assignment, permission matrix, team model, or tenant isolation. Security therefore means protecting that one account and the public file endpoints.

---

## 1. Identity model

```mermaid
flowchart LR
  A[Admin document<br/>role: owner only] ---|user ref| P[AdminPassword<br/>password hash + salt + loggedSessions]
  P --- T[JWT in localStorage.auth<br/>Authorization: Bearer]
  T --> G[isValidAuthToken middleware]
  G --> R[coreApiRouter + erpApiRouter]
  A -.req.admin.-> C[Controllers use req.admin._id]
```

- `Admin.role` enum is exactly `['owner']`; setup creates one enabled admin (`admin@admin.com`, password `admin123`).
- `Admin.enabled` defaults to `false`; login rejects disabled accounts with 409.
- `AdminPassword.user` is unique; `loggedSessions` is a whitelist of issued JWTs.
- Only the frontend login page pre-fills the demo credentials (`frontend/src/pages/Login.tsx`); remove that after first login.

---

## 2. Login and session lifecycle

### 2.1 Login (`POST /api/login`)

1. Joi validates `email` (valid email) and `password` (required). Failure → 409 with `errorMessage`.
2. Looks up `Admin.findOne({email, removed:false})`. Missing → 404.
3. Looks up `AdminPassword.findOne({user, removed:false})`.
4. Rejects disabled admin → 409.
5. `bcrypt.compare(databasePassword.salt + password, databasePassword.password)`. Mismatch → 403.
6. `jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: req.body.remember ? '8760h' : '24h' })`.
7. Pushes token into `loggedSessions`.
8. Returns `{_id,name,surname,role,email,photo,token,maxAge}`.

The frontend stores this under `localStorage.auth` (`redux/auth/actions.ts`) and attaches `Authorization: Bearer <token>` on every request via `request/request.ts`.

### 2.2 Request authorization (`isValidAuthToken`)

Applied to `/api` core and ERP routers in `app.ts`:

```js
const token = req.headers['authorization']?.split(' ')[1];
if (!token) return 401 { jwtExpired:true };
const verified = jwt.verify(token, process.env.JWT_SECRET); // throws → 500 in current catch, still jwtExpired:true
const [user, userPassword] = await Promise.all([
  User.findOne({ _id: verified.id, removed:false }),
  UserPassword.findOne({ user: verified.id, removed:false }),
]);
if (!user) return 401 { jwtExpired:true };
if (!userPassword.loggedSessions.includes(token)) return 401 { jwtExpired:true }; // missing AdminPassword currently throws → 500
req.admin = user; next(); // actual code sets req[userModel.toLowerCase()], i.e. req.admin
```

All 401 cases carry `jwtExpired:true`. **Invalid/expired JWTs are not returned as 401 in this snapshot:** `jwt.verify` throws and the catch returns 500, still with `jwtExpired:true`. A missing `AdminPassword` can also become 500. The frontend's `errorHandler.ts` clears `auth`/`isLogout` and redirects to `/logout` whenever it sees `jwtExpired`, regardless of HTTP status.

### 2.3 Logout (`POST /api/logout`)

Protected route. Pulls the exact token from `loggedSessions` using `req.admin._id`. A missing token header is rejected by `isValidAuthToken`, so the `loggedSessions: []` clear-all branch in `logout.ts` is effectively unreachable through `/api/logout`. On success it returns `{success:true,result:{}}`. Changing a password does **not** clear other tokens; remove stale `loggedSessions` or rotate `JWT_SECRET` if needed.

### 2.4 Password reset

- `POST /api/forgetpassword`: validates email and returns the same generic 200 response for every syntactically valid address. Unknown addresses do not create a reset token or send email; registered addresses get a `shortid` reset link, with email delivery started asynchronously via Resend (`RESEND_API`), built from the hard-coded `https://cloud.idurarapp.com` in `settings/useAppSettings.ts`. This route shares a 20 requests / 15 min per-IP limiter with `/api/resetpassword`.
- `POST /api/resetpassword`: checks `resetToken`, rehashes with a new salt, rotates `resetToken`, pushes a new 24h JWT into `loggedSessions`, returns a login-style response. It shares the password-reset route limiter. Its backend Joi schema only requires a nonempty password (no 8-character minimum; the UI enforces it), and an unknown `userId` currently reaches `!user.enabled` before the null check.
- Profile password endpoints (`/api/admin/profile/password`, `/api/admin/password-update/:id`) enforce ≥8 chars. **Both reject password changes while `req.admin.email === 'admin@admin.com'`.** `updateProfilePassword` also requires `passwordCheck`. Separately, `updateProfile` blocks `admin@demo.com`, not `admin@admin.com`, when editing profile fields.

---

## 3. What is *not* implemented

| Missing control | Consequence |
| --- | --- |
| No role/permission middleware | Any valid token grants full CRUD on every entity and all settings. |
| No tenant/company scoping | One database is one business; cannot safely host multiple customers. |
| Login has no rate limiting | Password-reset routes have a shared 20 requests / 15 min per-IP limit, but login remains brute-forceable. |
| No CSRF protection | SPA uses a bearer header (not cookies), which helps, but CORS is `origin:true` with credentials. |
| No token refresh | "Remember me" issues a 365-day JWT; no rotation. |
| No email verification gate in API | `emailVerified` is stored but not checked by the auth guard. |
| No audit log | `createdBy` records authorship on invoices/payments; deletes and setting changes are untracked. |
| Public `/download/*` | PDFs are downloadable without a token; `removed` is not checked, so deleted invoices remain downloadable by URL. |

---

## 4. Public surface

| Route | Exposure | Guard |
| --- | --- | --- |
| `POST /api/login`, `/forgetpassword`, `/resetpassword` | intentionally public | Joi validation; `/forgetpassword` and `/resetpassword` share a 20 requests / 15 min per-IP limit |
| `/public/:subPath/:directory/:file` | uploaded images/logos | `isPathInside()` traversal check; 400 on escape, 404 on missing |
| `/download/:directory/:file` | generated PDFs | none; model existence check + id parsing |

The public file route decodes each path segment separately before joining, which is a good pattern; keep it when modifying uploads.

---

## 5. Hardening checklist (recommended for any real deployment)

### 5.1 Secrets and identity

- [ ] Replace the committed `JWT_SECRET = "your_private_jwt_secret_key"` with a long random value (e.g. `openssl rand -hex 32`) in `.env.local` or deploy secrets. Note dotenv precedence: `.env` wins for duplicate keys, so remove the placeholder from `.env` or set the secret only there.
- [ ] Change `admin@admin.com` / `admin123` immediately after successful setup. **Snapshot issue:** password change is rejected while the email remains `admin@admin.com`; first change email via `/api/admin/profile/update`, use `/api/resetpassword`, or edit `AdminPassword` directly, then remove the demo guard in code.
- [ ] Remove hard-coded demo values (`initialValues.email/password`, `remember:true`) from `frontend/src/pages/Login.tsx`, demo placeholders in `frontend/src/forms/LoginForm.tsx`, and any setup/diagnostic examples.
- [ ] Set `RESEND_API` and a real `from` address; `useAppSettings()` currently hardcodes the reset-link base URL — change it to your domain.
- [ ] Keep `loggedSessions` bounded: log out unused devices; consider pruning old tokens on login.

### 5.2 Transport and headers

- [ ] Terminate TLS at a reverse proxy; set `PUBLIC_SERVER_FILE` and `VITE_BACKEND_SERVER` to `https://` URLs.
- [ ] Replace `cors({ origin: true, credentials: true })` with an explicit origin allowlist.
- [ ] Add `helmet`-style security headers, request size limits, and rate limiting on `/api/login`; forgot/reset-password routes already share a 20 requests / 15 min per-IP limit.
- [ ] In production, sanitize error responses: `catchErrors` currently returns raw `error` objects and `productionErrors` leaks `error.message`.

### 5.3 Data access

- [ ] Add `removed:false` to `downloadPdf.ts` and consider signing PDF URLs or moving `/download` behind auth.
- [ ] Sanitize `q`/`fields` regex input and allowlist `filter` field names in CRUD handlers.
- [ ] Add a unique index on `Setting.settingKey`; guard setup against duplicates.
- [ ] Add size limits and extension checks to `singleStorageUpload`; it currently trusts client-declared MIME types.
- [ ] Create upload directories (`src/public/uploads/<entity>`) deliberately; multer will not create them.

### 5.4 Frontend

- [ ] Treat `localStorage.auth` as sensitive: clear on logout (already done), avoid logging tokens, prefer `httpOnly` cookies if you change the auth transport.
- [ ] Remove `console.log` statements and the customization banner comments from `IdurarOs.tsx`, `store.ts`, `auth.service.ts`, `request/errorHandler.ts`, and `HeaderContainer.tsx`.
- [ ] If you add staff accounts, implement route guards in `AppRouter.tsx` **and** server-side middleware; UI-only hiding is not security.

---

## 6. Adding a second user or roles (not supported by default)

If the solo-owner model no longer fits, the minimum coherent change set is:

1. Extend `Admin.role` enum and add a `Permission`/`Role` collection (or explicit allowlists).
2. Add an authorization middleware after `isValidAuthToken` that checks `req.admin.role` against route metadata.
3. Apply it to `coreApiRouter`, `erpApiRouter`, and each custom route in `appApi.ts`.
4. Add tenant/company keys to business schemas and scope every query (including downloads) if accounts must be isolated.
5. Add UI: restore/expand `pages/Admin`, `AdminForm.tsx`, guard `NavigationContainer.tsx` menu items and `DataTable` action menus.
6. Rework `AdminPassword.loggedSessions` semantics if sessions are per-user (it already is per-user; logout removes only the presented token for `req.admin`).
7. Update this document and [01-architecture.md](./01-architecture.md) — the "single owner" guarantee would no longer hold.

**Do not** attempt step 5 alone: the current backend authorizes any valid token for everything.
