# 07 — Checklists and Verification

Use these commands **before** conversion (baseline) and **after** every phase. Store outputs in `migration/baseline/` and `migration/reports/<phase>/` (local only; never commit tokens).

---

## 1. Backend baseline snapshot

Start from `backend/` with MongoDB configured via `DATABASE` (see `doc/00-first-time-setup.md`). Backend must be started from `backend/` during early phases.

```bash
cd backend

# 0. Route table (works without DB; used by B1 gate)
node - <<'NODE' > ../migration/baseline/route-table.txt
process.chdir(process.cwd()); // ensure CWD = backend/
require('module-alias/register');
require('./src/models/utils');
const { routesList } = require('./src/models/utils');
for (const e of routesList) {
  console.log(`${e.entity} | ${e.modelName} | ${e.controllerName}`);
  for (const [verb, path] of [
    ['POST','create'], ['GET','read/:id'], ['PATCH','update/:id'], ['DELETE','delete/:id'],
    ['GET','search'], ['GET','list'], ['GET','listAll'], ['GET','filter'], ['GET','summary'],
  ]) console.log(`  ${verb} /api/${e.entity}/${path}`);
}
NODE

# 1. Boot & auth boundary
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:8888/api/client/list   # expect 401

# 2. Login (use the credentials configured for this install)
TOKEN=$(curl -s -X POST http://localhost:8888/api/login \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"$ADMIN_EMAIL\",\"password\":\"$ADMIN_PASSWORD\"}" | jq -r .result.token)

# 3. All 8 generated entities
for E in client invoice payment paymentmode taxes product productcategory inventorystock; do
  echo "== $E =="
  curl -s -H "Authorization: Bearer $TOKEN" \
    "http://localhost:8888/api/$E/list?page=1&items=5" | jq '{success,message,result:(.result|length),pagination}'
done

# 4. Search / filter / summary
curl -s -H "Authorization: Bearer $TOKEN" 'http://localhost:8888/api/client/search?q=test&fields=name' | jq .
curl -s -H "Authorization: Bearer $TOKEN" 'http://localhost:8888/api/invoice/filter?filter=paymentStatus&equal=unpaid' | jq .
curl -s -H "Authorization: Bearer $TOKEN" 'http://localhost:8888/api/invoice/summary' | jq .

# 5. Settings
curl -s -H "Authorization: Bearer $TOKEN" 'http://localhost:8888/api/setting/listAll' | jq '.result|length'

# 6. PDF generation (use a real invoice id)
curl -s -o /tmp/invoice-baseline.pdf -w '%{http_code} %{size_download}\n' \
  http://localhost:8888/download/invoice/invoice-$INVOICE_ID.pdf
```

Record also:

- `mongoose.modelNames()` at startup — expect all app/core models including the trailing-space `'Upload '`.
- One invoice fixture: `number`, `items[]`, `total`, `discount`, `credit`, `paymentStatus` before and after an edit.
- One payment fixture: amount before/after edit and the resulting invoice `credit` delta.
- Setup status response shape from `request.setupStatus()` (used by `IdurarOs`).

---

## 2. Frontend baseline snapshot

```bash
cd frontend
npm run lint
npm run build
npm run dev        # :3000, /api proxied to :8888
```

Browser walkthrough to record (screenshots optional):

- [ ] Login page renders; demo guard behavior unchanged.
- [ ] Logged-in shell renders invoice list at `/`.
- [ ] Navigation contains all current items, including uncommitted Product/Inventory links.
- [ ] `/customer` list, add, read, edit, delete (soft) work.
- [ ] `/invoice/create` computes the same displayed totals; `/invoice/:id` PDF link works.
- [ ] `/invoice` row menu → Record Payment updates credit/paymentStatus.
- [ ] `/payment`, `/taxes`, `/payment/mode`, `/product`, `/productcategory`, `/inventorystock` lists load.
- [ ] `/settings` tabs load and a company change survives reload.
- [ ] Search box (debounced) and pagination work on a list page.
- [ ] Logout clears auth and redirects; `/forgetpassword`, `/resetpassword/:userId/:token` render.
- [ ] Browser console has no errors/warnings beyond known project banners.

---

## 3. Per-phase gates

Mark each row complete before moving on.

| Phase | Commands / checks | Gate |
| --- | --- | --- |
| **Phase 0** | `backend: typecheck && build && test && start`; `frontend: typecheck && lint && test && build && dev` | Both boot; baseline recorded; no source file renamed |
| **B1 engines** | `npm test` (`route-table`, `model-registry`); dump route table from **dev** and from **built** app and diff | Diff is empty; all 9×8 routes present; alias smoke test passes from `dist` |
| **B2 types/utils** | `typecheck`, `build`, `test`; compare money/date formatter outputs to baseline | Identical outputs; no `.js` left in converted dirs |
| **B3 models** | `typecheck`, `build`; `mongoose.modelNames()` snapshot diff | Identical model names; all 8 entity lists respond |
| **B4 CRUD/middleware** | Full backend checklist §1; `removed` filter grep count | Create/read/update/delete/search/filter/list/listAll/summary OK; soft delete hides record; 401 OK |
| **B5 controllers** | Money fixtures (§4), payment credit check, PDF downloads, setup on scratch DB | Identical values; no mail stub accidentally enabled |
| **B6 strict** | `typecheck && build && test` with `strict:true`, `allowJs:false` | Clean; docs updated; `any` register reviewed |
| **F1 request** | `typecheck`, `lint`, browser login/list/error redirect | API calls return typed envelopes; `jwtExpired` still redirects |
| **F2 state** | `typecheck`, `lint`, browser login/logout/settings/list CRUD | No endless `PageLoader`; context providers work |
| **F3 utils/hooks** | `typecheck`, `lint`; formatter outputs; label snapshot | Money/date/translation unchanged |
| **F4 components/forms** | `typecheck`, `lint`, create/edit/delete UI smoke | Payload field names unchanged; no console errors |
| **F5 modules/pages/router** | `typecheck`, `lint`, `build`, full frontend checklist §2 | All routes reachable; entry `main.tsx` + `index.html` consistent |
| **F6 strict** | `typecheck && lint && build && test` with `strict:true` | Clean; docs updated; `any` register reviewed |

---

## 4. Money and payment verification (B5 — critical)

Use a scratch database or a dedicated test invoice; never mutate real financial records during migration.

### Invoice create

- [ ] Post an invoice with 3 line items.
- [ ] Compare `result.total`, `result.subtotal`, `result.tax`, `result.discount` to baseline fixture.
- [ ] Confirm totals cannot be overridden from the client payload.
- [ ] Confirm `last_invoice_number` increments exactly once.

### Invoice update

- [ ] Change an item quantity; totals recompute from items.
- [ ] Compare resulting JSON to baseline.

### Payment

- [ ] Record a payment ≤ `invoice.total - discount - credit`.
- [ ] Confirm invoice `credit` and `paymentStatus` match baseline.
- [ ] Edit the payment amount; confirm credit adjusts by the **delta**, not the full amount.
- [ ] Attempt to delete a payment; confirm credit restoration unchanged.

### Formatting

- [ ] Download Invoice PDF; money strings (symbol, position, separators, precision) match baseline.
- [ ] `zero_format: false` and `cent_precision: 0` remain settable only via `updateManySetting`.

---

## 5. Auth and security checks (after B4, F1, F2, F5)

- [ ] Unauthenticated `GET /api/client/list` → 401 with `jwtExpired: true` where applicable.
- [ ] `/api/login`, `/api/forgetpassword`, `/api/resetpassword`, `/public/*`, `/download/*` remain the only unauthenticated paths.
- [ ] Frontend `jwtExpired` handler removes `auth` and `isLogout` from localStorage and redirects to `/logout`.
- [ ] Auth still initializes from `localStorage.auth`; no refresh endpoint added.
- [ ] "Remember me" token lifetime unchanged.
- [ ] No new role/tenant logic introduced (solo-owner design).
- [ ] `req.admin._id` still drives `createdBy`.

---

## 6. Build-layout checks (B1 onward)

```bash
cd backend
npm run build
npm start &
# In a second shell, from a DIFFERENT cwd (e.g. /tmp):
node -e "require('/Users/macbook/repo/idurar-erp-crm/backend/node_modules/module-alias').addAlias('@','/Users/macbook/repo/idurar-erp-crm/backend/dist'); const h=require('@/helpers'); console.log(typeof h.calculate)"
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:8888/api/client/list
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:8888/public/uploads/setting/company-logo.png
```

- [ ] Alias from `dist` resolves to compiled file, not `src`.
- [ ] API responds when the process is launched from a different CWD (proves globs are `__dirname`-relative).
- [ ] `dist/setup/defaultSettings`, `dist/pdf`, `dist/locale/translation`, `dist/public` exist after build.
- [ ] `dist/` is ignored by git.

Frontend:

```bash
cd frontend
npm run build
npm run preview
```

- [ ] Built SPA loads at `/`, assets resolve, and `/api` requests point at the configured backend (remote mode too: `npm run dev:remote`).

---

## 7. CI verification

`.github/workflows/ci.yml` must pass on a PR containing **any** migration commit:

- [ ] backend `npm ci` → `npm run typecheck` → `npm run build` → `npm test`
- [ ] frontend `npm ci` → `npm run typecheck` → `npm run lint` → `npm test` → `npm run build`
- [ ] No new warnings from `--max-warnings 0`
- [ ] Lockfiles committed after dependency additions

Shared-type guard:

```bash
if grep -R "from '@shared/" backend/src frontend/src | grep -v 'import type'; then
  echo 'ERROR: value import from @shared/*'; exit 1
fi
```

---

## 8. Final definition of done

- [ ] `find backend/src -name '*.js'` → empty (excluding `src/public` artifacts, which are not code).
- [ ] `find frontend/src \( -name '*.js' -o -name '*.jsx' \)` → empty.
- [ ] `backend`: `strict: true`, `allowJs: false`, `noEmitOnError: true`; all scripts green.
- [ ] `frontend`: `strict: true`; all scripts green.
- [ ] `shared/types/` contains only `.d.ts` + README; no runtime imports.
- [ ] Golden-rule audit passes (§9 below): boundary `any` present and expected; no library re-modeling types.
- [ ] `migration/any-register.md` contains only `any` inside our own logic where a real type was available; each entry justified. No cap on boundary `any`.
- [ ] All sections of §1, §2, §4, §5 pass against the converted app.
- [ ] Dev vs built backend route tables identical.
- [ ] `CLAUDE.md`, `README.md`, and affected `doc/00`–`doc/12` files updated for new commands/paths/extensions.
- [ ] Original 7 modified + 13 untracked working-tree files still present (as `.ts`/`.tsx` where converted).
- [ ] No new multi-tenant/role/staff logic; no quote/dashboard routes added.
- [ ] No hard-coded secrets or tokens added to `migration/` reports.

---

## 9. Golden-rule audit (run at every strictness gate)

Purpose: confirm we typed **our** code and used `any` at **external** boundaries — not the reverse.

```bash
# Should print nothing: no Express/DOM/framework types in our annotations
grep -R --include='*.ts' --include='*.tsx' -nE \
  '(req|res|next): *(Request|Response|NextFunction)|HTMLElement|MouseEvent|React\.FC|ReactNode|ColumnsType|AxiosError|HydratedDocument|Model<|InferSchemaType' \
  backend/src frontend/src

# Should print nothing: no custom ImportMetaEnv declaration
grep -R --include='*.ts' --include='*.tsx' -n 'interface ImportMetaEnv' frontend/src

# Boundary any is expected — this count should be LARGE (do not try to reduce it)
grep -R --include='*.ts' --include='*.tsx' -nE '(: any|<any>|as any)' backend/src frontend/src | wc -l

# Value imports from shared must not exist
grep -R "from '@shared/" backend/src frontend/src | grep -v 'import type'
```

- [ ] First two greps are empty.
- [ ] Boundary `any` is present at Express handlers, Mongoose model/query sites, React hooks/events, AntD callbacks, axios errors.
- [ ] Our own functions, entity/config/state objects, props interfaces, and API envelopes still have real types (spot-check 5 files per phase).
- [ ] ESLint has `@typescript-eslint/no-explicit-any: 'off'`.
- [ ] `migration/any-register.md` lists only internal (non-boundary) `any`.

If the first greps find matches, remove the library type and replace it with `any` — do not add more type scaffolding.
