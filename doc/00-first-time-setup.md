# 00 — First-Time Setup

> **Scope:** This document describes the end-to-end first-time setup flow for IDURAR ERP/CRM v4.1.0. It replaces all previous setup documentation. If you find setup instructions in other doc files, they are superseded by this one.

---

## 1. Overview

IDURAR is a **single-owner, single-database** application. Setup happens once per database and does two things:

1. Creates the **owner (admin) account** in MongoDB.
2. Seeds **default settings** (company, money format, finance, app settings) into MongoDB.

All configuration lives in MongoDB after setup. The MongoDB connection string (`DATABASE`) is **ops configuration** — it must live in `backend/.env` or the server environment. It is **never** accepted from the setup wizard UI and **never** stored in the database.

---

## 2. Prerequisites

Before running setup:

| Requirement | Detail |
|-------------|--------|
| Node.js | Version 20 or higher |
| MongoDB | Running and reachable (local `mongod`, MongoDB Atlas, or managed service) |
| `backend/.env` | Contains `DATABASE` (MongoDB URI) and `JWT_SECRET` |

### MongoDB connection string format

```
mongodb://localhost:27017/idurar
mongodb+srv://user:pass@cluster.xxxxx.mongodb.net/idurar?retryWrites=true&w=majority
```

The committed `backend/.env` includes an example `DATABASE` value. Uncomment or replace it with your own URI.

---

## 3. Step-by-Step Setup

### Step 1 — Configure the environment

Edit `backend/.env` (or set server environment variables):

```bash
DATABASE = "mongodb://localhost:27017/idurar"
JWT_SECRET = "your_strong_random_secret"
NODE_ENV = "development"
```

> `DATABASE` is **required**. Without it, the backend will not accept API calls and the setup wizard will show a configuration error screen.

### Step 2 — Install backend dependencies

```bash
cd backend
npm install
```

### Step 3 — Start the backend

```bash
npm run dev        # API on :8888
# or
npm run start      # API on :8888
```

The server starts even if MongoDB is not yet reachable. API calls return `503` until the database connection succeeds.

### Step 4 — Run the setup wizard

Open the frontend:

```bash
cd ../frontend
npm install
npm run dev        # SPA on :3000
```

Visit **http://localhost:3000**.

- If the database is not configured (`DATABASE` missing), you will see a screen telling you to set it in `backend/.env` and restart the backend.
- If MongoDB is not reachable, you will see a connection error screen with a **Retry** button.
- If everything is ready and no owner exists yet, you will see the **setup wizard**:
  1. **Owner account** — full name, email, password (min 8 chars, lowercase + number), confirm password.
  2. **Organization** — company name (saved as the `company_name` setting), country, timezone, language, currency (saved as `default_currency_code`; symbol/format stay at the seeded defaults until changed in **Settings**).

After submitting, you are redirected to **http://localhost:3000/login** with a "Setup complete" notification.

### Step 5 — Log in

Default credentials depend on how you ran setup:

- **Setup wizard:** The email/password you entered in step 4.
- **`npm run setup` CLI:** `admin@admin.com` / `admin123` (change immediately).

> The demo guard blocks password changes while the email remains `admin@admin.com`. Change the email in the profile first, then change the password.

---

## 4. Alternative: Headless CLI Setup

For automated or CI environments, run setup from the command line:

```bash
cd backend
npm run setup      # tsx src/setup/setup.ts
```

Requirements:
- `DATABASE` must be set in `backend/.env` or the server environment.
- `SETUP_ADMIN_EMAIL` and `SETUP_ADMIN_PASSWORD` are optional (default: `admin@admin.com` / `admin123`).

The CLI connects to MongoDB, creates the owner, seeds settings, then exits.

---

## 5. Reset (Destructive)

To wipe the owner and all settings and start over:

```bash
cd backend
npm run reset      # tsx src/setup/reset.ts
```

> **Warning:** This deletes `Admin`, `AdminPassword`, and `Setting` collections, plus the setup lock. Never run against production data. After reset, run setup again to recreate the owner.

---

## 6. Setup Status API (for debugging)

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/setup/status` | `GET` | Returns `{ installed, configured, connected, connectionError }`. Unauthenticated. |
| `/api/setup` | `POST` | Runs the setup wizard payload. Rate limited (10 req / 15 min). Unauthenticated. |

Example response when not configured:

```json
{
  "success": true,
  "result": {
    "installed": false,
    "configured": false,
    "connected": false,
    "connectionError": "DATABASE environment variable is not set.",
    "app": { "name": "IDURAR", "version": "4.1.0" }
  },
  "message": "MongoDB URL required"
}
```

Example response when configured but MongoDB unreachable:

```json
{
  "success": false,
  "result": {
    "installed": false,
    "configured": true,
    "connected": false,
    "connectionError": "Cannot connect to MongoDB. Make sure MongoDB is running..."
  },
  "message": "Cannot connect to MongoDB"
}
```

---

## 7. Where Setup Config Lives

| What | Where |
|------|-------|
| MongoDB connection string | `backend/.env` or server env (`DATABASE`) |
| JWT secret | `backend/.env` or server env (`JWT_SECRET`) |
| Owner account | MongoDB `Admin` collection (created by setup) |
| Default settings | MongoDB `Setting` collection (seeded from `backend/src/setup/defaultSettings/*.json`) |
| Setup code | `backend/src/setup/setup.ts` (CLI), `backend/src/setup/installer.ts` (shared logic), `backend/src/setup/reset.ts` (CLI reset) |
| Setup HTTP API | `backend/src/controllers/coreControllers/setup.ts` (`GET /api/setup/status`, `POST /api/setup`) |
| Frontend wizard | `frontend/src/pages/Setup.tsx` |
| Frontend boot check | `frontend/src/apps/IdurarOs.tsx` |

### Settings seed files

All default settings are JSON files under `backend/src/setup/defaultSettings/`:

- `appSettings.json` — date format, language, country, timezone, email
- `companySettings.json` — company name, address, tax/VAT numbers, bank account
- `moneyFormatSettings.json` — currency code, symbol, position, decimals
- `financeSettings.json` — invoice/quote/payment numbering counters
- `invoiceSettings.json`, `quoteSettings.json`, `clientSettings.json` — entity-specific defaults

These are read once at setup time and inserted into MongoDB. After setup, edit settings via the **Settings** UI (`/settings`).

---

## 8. Common Setup Errors and Fixes

| Symptom | Cause | Fix |
|---------|-------|-----|
| `DATABASE is not set` | `DATABASE` missing from `.env` | Add `DATABASE = "..."` to `backend/.env`, restart backend |
| `ECONNREFUSED` / `Cannot connect to MongoDB` | MongoDB not running or wrong URI | Start MongoDB; verify `DATABASE` URI and network/Atlas IP allowlist |
| `Invalid DATABASE` | URI doesn't start with `mongodb://` or `mongodb+srv://` | Correct the URI format in `backend/.env` |
| `Application is already installed` (409) | Owner already exists | Use `npm run reset` to wipe, then re-run setup — or just log in |
| Setup wizard shows blank / stuck | Frontend can't reach backend API | Verify backend is running on :8888; check CORS and `VITE_BACKEND_SERVER` |
| Setup failed half-way (DB hiccup, crash) | A write failed after the owner was created | Nothing to clean up: setup rolls back its writes and releases its lock, so just run it again. If a crashed process left the lock behind, it is taken over after 5 minutes, or run `npm run reset` |

---

## 9. Security Notes

- Change `admin@admin.com` / `admin123` immediately after first login.
- `DATABASE` and `JWT_SECRET` are secrets — do not commit real values to version control. The committed `.env` contains placeholder/example values only.
- Setup endpoints (`/api/setup`, `/api/setup/status`) are **unauthenticated** by design (first-run access). Protect them with network-level controls in production.
- There is one login (the owner) with full access — no staff roles, no audit trail per user. Treat the bearer token as full control.

---

## 10. Setup Test Suite

`cd backend && npm test` includes `backend/test/setup/`, which proves the first-time setup against a **real MongoDB** (a throwaway `mongod` started by `mongodb-memory-server`, real Mongoose models, real bcrypt, real Express app). The first run downloads the `mongod` binary; set `MONGOMS_SYSTEM_BINARY=/path/to/mongod` to use a local one. The tests never read or touch the `DATABASE` from `.env`/`.env.local`.

| File | What it proves |
|------|----------------|
| `default-settings.test.mjs` | Every seed JSON is a valid, non-empty array that passes the real `Setting` schema, keys are unique, `valueType` matches the value, and every key/counter the backend reads is seeded |
| `installer.test.mjs` | Owner, password hash (login-able), all settings and wizard overrides are written; second/concurrent installs are refused; stale vs. fresh lock; validation errors; rollback when saving the password or settings fails (including a half-inserted batch); broken seed files abort cleanly; a fresh install can load settings, format money/dates and issue document numbers |
| `wizard.test.mjs` | The wizard journey over HTTP: missing/invalid `DATABASE`, lock conflict (409), unexpected failure (500, nothing left behind), success, login with the wizard credentials, authenticated API call, second attempt (409) |
| `wizard-validation.test.mjs`, `wizard-rate-limit.test.mjs` | Every payload rule of `POST /api/setup` and the 10-per-window rate limit |
| `wizard-db-down.test.mjs` | Unreachable MongoDB (no password leak in responses), then Retry once it is up |
| `cli.test.mjs`, `cli-db-down.test.mjs` | `npm run setup` / `npm run reset` as the owner runs them: success, custom credentials, repeat run, reset then setup again, missing/invalid/unreachable `DATABASE` |

The two `*-db-down` files wait out the 10 s MongoDB server-selection timeout on purpose.

---

## 11. Related Documents

| Topic | Doc |
|-------|-----|
| Architecture & directory map | [01-architecture.md](./01-architecture.md) |
| Backend development | [02-backend-development.md](./02-backend-development.md) |
| HTTP API reference | [03-backend-api-reference.md](./03-backend-api-reference.md) |
| Data model & settings | [06-data-model-and-settings.md](./06-data-model-and-settings.md) |
| Authentication & security | [07-authentication-and-security.md](./07-authentication-and-security.md) |
| Solo-owner operations | [10-solo-owner-operations.md](./10-solo-owner-operations.md) |
| Deployment & operations | [11-deployment-operations.md](./11-deployment-operations.md) |
| Troubleshooting & known gaps | [12-troubleshooting-and-known-gaps.md](./12-troubleshooting-and-known-gaps.md) |
