# 11 — Deployment & Operations

How to run this repository outside a developer laptop. The code implements **one Express API process, one React SPA build, one MongoDB database, and a local filesystem for uploads/PDFs**. There are no Docker files, compose files, app build/test CI workflows, or health-check endpoints in this snapshot (version `4.1.0`, HEAD `e935dec1`). The existing `.github/workflows/codesee-arch-diagram.yml` and `github-repo-stats.yml` are repository tooling, not app verification; anything below labelled **Recommendation** is deployment advice you must add yourself.

---

## 1. Topology

### Development (repo default)

```mermaid
flowchart LR
  B[Browser :3000] -->|Vite proxy /api| API[Express :8888]
  API --> DB[(MongoDB)]
  API --> FS[backend/src/public<br/>uploads + download]
  API -.optional.-> E[Resend / OpenAI]
```

- Vite serves the SPA on `:3000` and proxies only `/api` to `http://localhost:8888/` (`frontend/vite.config.ts`).
- The backend builds absolute URLs for `/download` and `/public` from `PUBLIC_SERVER_FILE` / `VITE_FILE_BASE_URL`, so those paths are **not** covered by the dev proxy by default.
- Backend env files are read from the **current working directory**; start commands from `backend/`.

### Production (recommended)

```mermaid
flowchart LR
  U[Owner browser] -->|HTTPS| P[Reverse proxy / TLS]
  P -->|static files| SPA[frontend/dist]
  P -->|/api, /download, /public| API[Express :8888]
  API --> DB[(MongoDB)]
  API --> FS[shared or local volume]
  API -.optional.-> E[Resend / OpenAI]
```

- Serve `frontend/dist` with nginx/Caddy/Apache/a static bucket with SPA fallback to `index.html`.
- Proxy `/api`, `/download`, and `/public` to the backend on the same hostname if possible.
- Terminate TLS at the proxy. Set `PUBLIC_SERVER_FILE` and `VITE_FILE_BASE_URL` to the externally reachable HTTPS origin.
- If the SPA and API are on different origins, set `VITE_BACKEND_SERVER` to the full API origin and replace the reflective CORS config with an allowlist.

---

## 2. Prerequisites

| Requirement | Notes |
| --- | --- |
| Node.js `20.9.0`, npm `10.2.4` (backend); Node.js `22.12.0`, npm `11.20.0` (frontend) | Declared in each `package.json` engines field. Other versions may work but are unverified. |
| MongoDB | Local or Atlas. For Atlas, whitelist the API server's public IP. |
| Domain + TLS | Required for real use; PDF/image URLs are embedded in documents and email links. |
| Process manager | `systemd`, PM2, or a container supervisor. `npm run dev` uses nodemon and is not for production. |
| Backup destination | MongoDB dumps plus `backend/src/public`. See §7. |
| Known code fixes | This checkout has boot/setup defects; read [12-troubleshooting-and-known-gaps.md](./12-troubleshooting-and-known-gaps.md) before deploying. |

Both packages have lockfiles (`backend/package-lock.json`, `frontend/package-lock.json`), so use `npm ci` for reproducible installs.

---

## 3. Environment variables

### 3.1 Backend — `backend/.env` and `backend/.env.local`

`server.ts`, `setup.ts`, `reset.ts`, and `pdfController` call:

```js
require('dotenv').config({ path: '.env' });
require('dotenv').config({ path: '.env.local' });
```

**Important:** dotenv does not overwrite variables already set in `process.env`. Therefore, for duplicate keys, **`.env` wins over `.env.local`**, and an externally provided environment variable wins over both files. `backend/.env` is committed and already contains `JWT_SECRET` and `PUBLIC_SERVER_FILE`; edit those placeholders in `.env` (or remove them there) before relying on `.env.local`. `.env.local` is ignored by git and is the right place for secrets that are not already defined in `.env`.

| Key | Required | Purpose / example |
| --- | --- | --- |
| `DATABASE` | Yes, unless using first-run web setup | Mongo URI including database name, e.g. `mongodb://127.0.0.1:27017/idurar`. Currently commented out in `.env`. Without it, the backend starts in setup mode and connects only after `POST /api/setup` supplies a URL. |
| `JWT_SECRET` | Yes | Long random secret, e.g. `openssl rand -hex 32`. Replace `your_private_jwt_secret_key`. Rotating it invalidates all existing sessions. |
| `PORT` | No | API port; defaults to `8888`. |
| `NODE_ENV` | No | `.env` currently sets `production`. `npm run production` only sets this variable and then exits; it does **not** start the server. |
| `TRUST_PROXY` | No | Reverse-proxy trust used to derive `req.ip` for rate limiting. Defaults to `loopback` (the documented same-host nginx setup); set a hop count such as `1`, an address list such as `127.0.0.1,10.0.0.0/8`, or `0` when the API is directly exposed. |
| `PUBLIC_SERVER_FILE` | Yes for PDFs | Public file origin used when rendering PDFs, e.g. `https://erp.example.com/`. Keep trailing slash. |
| `RESEND_API` | For email | Resend API key used by password reset and the auth mail helper. Invoice/payment mail endpoints are still stubs. |
| `OPENAI_API_KEY` | No | Read in `server.ts`; no core route uses it in this snapshot. |
| `OPENSSL_CONF` | Workaround | `.env` sets `/dev/null` for `html-pdf`/PhantomJS compatibility. Keep it if PDF generation fails on modern OpenSSL. |

Example backend `.env.local` (after removing duplicates from `.env`):

```dotenv
DATABASE="mongodb://127.0.0.1:27017/idurar"
JWT_SECRET="replace-with-a-long-random-value"
PUBLIC_SERVER_FILE="https://erp.example.com/"
RESEND_API="re_..."
# Optional: defaults to loopback; use 0 when the API is directly exposed.
# TRUST_PROXY="loopback"
```

### 3.2 Frontend — build-time variables

The frontend reads variables through Vite's `import.meta.env`; they are **baked into the JavaScript bundle at build time**. Changing them requires `npm run build` again.

| Key | Purpose / example |
| --- | --- |
| `VITE_BACKEND_SERVER` | API origin. Must end with `/`. For same-origin proxying use `/`; for a separate API use `https://api.example.com/`. The committed `.env` has a placeholder URL. |
| `VITE_FILE_BASE_URL` | Origin for uploaded images/avatars, e.g. `https://erp.example.com/`. Used by `FILE_BASE_URL` in `serverApiConfig.ts`. |
| `VITE_DEV_REMOTE` | Optional dev override. `npm run dev:remote` sets it to `remote`, forcing `VITE_BACKEND_SERVER` even in dev. |
| `PROD` | The line `PROD = false` in `frontend/.env` is not a useful switch: `import.meta.env.PROD` is Vite-defined and is `true` in production builds. |

`frontend/src/config/serverApiConfig.ts` concatenates the origin directly:

```js
API_BASE_URL  = VITE_BACKEND_SERVER + 'api/'
DOWNLOAD_BASE_URL = VITE_BACKEND_SERVER + 'download/'
BASE_URL = VITE_BACKEND_SERVER
```

So a missing trailing slash produces URLs like `https://hostapi/`. Also note `WEBSITE_URL` is hard-coded to `http://cloud.idurarapp.com/` when `PROD` is true; change that source file if production links must point at your domain.

### 3.3 Local vs secret files

- Backend: `.env.local` is gitignored; `.env` is not.
- Frontend: `.env.local`, `.env.production.local`, etc. are gitignored; `.env` is not.
- Never commit real Mongo credentials, `JWT_SECRET`, or `RESEND_API`. Keep deployment secrets in your secret manager or ignored files.

---

## 4. Install and run

### 4.1 Development

```bash
# backend — must run from backend/ because globs are relative
cd backend
npm ci
# edit .env / .env.local
npm run setup     # creates the owner + default settings once per fresh DB; see doc 00
npm run dev       # http://localhost:8888

# frontend — separate terminal
cd frontend
npm ci
npm run dev       # http://localhost:3000
```

### 4.2 Production build

```bash
# backend
cd backend
npm ci
NODE_ENV=production npm start      # tsx src/server.ts on PORT or 8888

# frontend
cd frontend
npm ci
# set VITE_BACKEND_SERVER and VITE_FILE_BASE_URL first
npm run build                      # output: frontend/dist
npm run preview                    # optional local smoke test of dist
```

`npm run build` does not start the API and `npm start` does not build the SPA. Run both pieces.

A PM2-style start, executed from `backend/`:

```bash
pm2 start dist/server.js --name idurar-api
pm2 save
```

With systemd, set `WorkingDirectory=/srv/idurar/backend`, `ExecStart=/usr/bin/node dist/server.js`, and `Environment=NODE_ENV=production`. Run `npm run build` on deploy; the built server resolves model globs, Pug templates, and download/upload directories relative to `dist/`, so the shell CWD no longer affects discovery. `.env`/`.env.local` are still read from the `backend/` package root.

---

## 5. Serving the SPA and proxying the API

### 5.1 Static SPA

Serve `frontend/dist` with any static server. Configure an SPA fallback so client-side routes like `/invoice/read/:id` return `index.html`:

```nginx
location / {
  try_files $uri $uri/ /index.html;
}
```

### 5.2 Example nginx configuration (same origin)

Set `VITE_BACKEND_SERVER="/"` and `VITE_FILE_BASE_URL="https://erp.example.com/"` before building the frontend.

```nginx
server {
    listen 443 ssl http2;
    server_name erp.example.com;

    root /srv/idurar/frontend/dist;
    index index.html;

    ssl_certificate     /etc/letsencrypt/live/erp.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/erp.example.com/privkey.pem;

    client_max_body_size 25m;

    location /api/ {
        proxy_pass http://127.0.0.1:8888;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /download/ {
        proxy_pass http://127.0.0.1:8888;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /public/ {
        proxy_pass http://127.0.0.1:8888;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

Notes:

- `proxy_pass http://127.0.0.1:8888;` (no trailing path) preserves the original URI, so `/api/...` reaches Express unchanged.
- The API trusts a loopback reverse proxy by default, so this same-host nginx setup uses the forwarded client address for the password-reset limit. For other topologies set `TRUST_PROXY` to the number of hops or the proxy address list; when the API is directly exposed, set `TRUST_PROXY=0`.
- Align `client_max_body_size` with what your upload flows actually send. Express JSON parsing has its own limit (100 kb by default in Express 5 unless changed); `singleStorageUpload` has no explicit multer size limit; test real files before raising proxy limits.
- `/download/*` and `/public/*` are unauthenticated in the application; restrict or sign them at the proxy if links must be private. See [07-authentication-and-security.md](./07-authentication-and-security.md).
- Create persistent `backend/src/public/download/invoice`, `.../payment`, `.../offer`, `.../quote`, and upload directories. `html-pdf` does not create the target directory in this code; also test on the production OS because `html-pdf` uses PhantomJS.
- If the SPA is on a different origin, use `VITE_BACKEND_SERVER="https://api.example.com/"`, set `PUBLIC_SERVER_FILE="https://api.example.com/"`, and change backend CORS from `cors({ origin: true, credentials: true })` to an explicit origin allowlist.

---

## 6. Security at the edge

**Recommendation** — the application defaults are developer-friendly, not hardened:

- Terminate TLS; redirect HTTP → HTTPS; enable HSTS after verification.
- Replace reflective CORS with an allowlist of your SPA origin(s).
- Add security headers (`helmet` at the app level or headers at the proxy).
- Rate-limit `/api/login`. `express-rate-limit` currently protects setup and applies a shared 20 requests / 15 min per-IP limit to `/api/forgetpassword` + `/api/resetpassword`, but not login. The reset limit uses `req.ip`, so configure `TRUST_PROXY` to match your proxy chain (default `loopback`) or every client behind the proxy shares one bucket.
- Do not expose MongoDB or the raw API admin port publicly; proxy only the required paths.
- Remove demo credential prefill from `frontend/src/pages/Login.tsx` after first setup.
- Consider putting `/download/*` behind authentication or signed URLs; the app checks model/id but not `removed` and requires no token.

---

## 7. Backup and restore

### 7.1 What must be backed up

1. MongoDB: `admins`, `adminpasswords`, `settings`, `clients`, `invoices`, `payments`, plus collections for any entities you add.
2. `backend/src/public/uploads/` — company logo, icons, avatars.
3. `backend/src/public/download/` — generated PDFs (regenerable from DB + templates, but cheap to keep). The directory is not present in the source snapshot; create it before first PDF.
4. Configuration: `backend/.env*`, `frontend/.env*`, proxy config. Store secrets encrypted.

### 7.2 Dump

Run from anywhere with `mongodump`/`mongorestore` installed:

```bash
STAMP=$(date +%Y%m%d-%H%M%S)

# MongoDB (use the same URI your backend uses)
mongodump --uri "$DATABASE" \
  --archive=/backups/idurar-db-$STAMP.archive.gz --gzip

# Uploaded files and generated PDFs
tar -czf /backups/idurar-files-$STAMP.tar.gz \
  -C /srv/idurar/backend/src public/uploads public/download

# Config (encrypt this archive)
tar -czf /backups/idurar-config-$STAMP.tar.gz \
  -C /srv/idurar backend/.env backend/.env.local frontend/.env
```

Schedule daily (or more often if invoice volume is high), retain at least 7 daily and 12 monthly copies, and copy them off the application host.

### 7.3 Restore drill

Test on a scratch database first; `--drop` is destructive.

```bash
# DATABASE must be set in the restore shell (same URI the backend uses)
mongorestore --uri "$DATABASE" \
  --archive=/backups/idurar-db-YYYYMMDD-HHMMSS.archive.gz --gzip --drop
```

Then:

```bash
tar -xzf /backups/idurar-files-YYYYMMDD-HHMMSS.tar.gz -C /srv/idurar/backend/src
```

Verify: login, settings load, client/invoice/payment counts match, company logo resolves, and an invoice PDF downloads. Restart the API after restoring files. PDFs are regenerated on each request and written to disk; there is no in-memory PDF cache in this code.

---

## 8. Upgrades and migrations

There is no migration framework and `npm run upgrade` points to the missing `backend/src/setup/upgrade.js`. Treat upgrades as a manual, staged procedure:

1. Take a DB dump and file backup (§7). Never run `npm run reset` on a live database.
2. Read the git diff for schema, route, settings, and env changes; check this doc set for updates.
3. Apply in staging: `git pull`, `npm ci` in both packages, rebuild frontend, restart backend.
4. Smoke test login, list/create/edit/delete, PDF download, settings persistence, and file uploads.
5. Deploy to production with the same steps; keep the previous release available for rollback.
6. If a schema change needs data migration, write an explicit script. Do not re-run `npm run setup` on a live database: it refuses with `Application is already installed.`, and `npm run reset` would wipe the owner and settings.

For future releases, **Recommendation**: add idempotent migrations with version tracking, and replace the broken `upgrade` script with a real migration entrypoint.

---

## 9. Monitoring and logging

No `/health` endpoint exists. Current useful probes:

```bash
curl -i http://localhost:8888/api/invoice/list        # expect 401 jwtExpired:true when unauthenticated
curl -i http://localhost:8888/api/login               # expect 409 validation error without a body
curl -i https://erp.example.com/public/uploads/setting/company-logo.png
```

**Recommendation** — add a `/health` route that pings MongoDB and returns a small JSON status, then monitor:

- API process uptime/restarts and error logs.
- HTTP 401/403/500 rates, especially on `/api/login`.
- MongoDB connectivity, disk usage, and backup job success.
- Growth of `backend/src/public/download/` and `uploads/`.
- Frontend bundle deploy version and browser console errors.

`errorHandlers.catchErrors` and `productionErrors` currently return raw `error` objects / `error.message`; sanitize these before exposing logs or responses to untrusted users. See [12-troubleshooting-and-known-gaps.md](./12-troubleshooting-and-known-gaps.md).

---

## 10. Multi-instance caveats

The architecture is single-process by default. If you scale horizontally:

| Concern | Why it matters | Recommendation |
| --- | --- | --- |
| Local filesystem | Uploads and PDFs live under `backend/src/public` on the instance that handled the request. | Use a shared volume or replace storage with object storage; keep public URLs stable. |
| PDF generation | `downloadPdf` writes to `src/public/download/<entity>/` on every request and serves from that path. | Shared storage is simplest; otherwise expect per-instance duplicates. |
| Auth sessions | JWT validity depends on `AdminPassword.loggedSessions` in MongoDB, not local memory, so sticky sessions are not required for auth. | Still use a shared Mongo cluster and the same `JWT_SECRET` everywhere. |
| Caches | The frontend mirrors settings in each browser's `localStorage`. | Reload after settings changes; consider invalidating clients on updates. |
| Background work | No queue, scheduler, or worker exists. Any cron you add inside the API process will run once per replica. | Run scheduled jobs in exactly one dedicated process. |
| Migrations/setup | Setup and reset are not safe to run concurrently. | Run them once from a single maintenance job. |

---

## 11. Deployment checklist

- [ ] Node/npm versions match `package.json` engines.
- [ ] `npm ci` run in `backend/` and `frontend/`; lockfiles unchanged.
- [ ] `DATABASE`, strong `JWT_SECRET`, and `PUBLIC_SERVER_FILE` set; `.env` placeholders replaced.
- [ ] `VITE_BACKEND_SERVER` and `VITE_FILE_BASE_URL` set **before** `npm run build`; trailing slashes correct.
- [ ] Known boot/setup defects fixed or worked around (doc 12); PDF output/upload directories created and writable.
- [ ] API started from `backend/` with a process manager; logs captured.
- [ ] SPA served with SPA fallback; `/api`, `/download`, `/public` reachable.
- [ ] TLS, CORS allowlist, rate limits, and security headers in place.
- [ ] Default admin password changed; demo prefill removed.
- [ ] Backup job and restore drill verified.
- [ ] Smoke test: login → create client → create invoice → download PDF → record payment → settings change survives reload.
- [ ] Upgrade runbook and rollback artifact recorded.
