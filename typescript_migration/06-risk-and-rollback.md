# 06 — Risk Register and Rollback

## 1. Risk register

Severity: **C** = could break production behavior or make the app unbootable; **H** = high; **M** = medium.

| ID | Sev | Risk | Trigger | Mitigation | Detection |
| --- | --- | --- | --- | --- | --- |
| R1 | **C** | Generated route table changes or disappears | CWD-relative globs keep matching only `.js` after build; model filenames changed | Rework all three glob engines in B1, match `.js`+`.ts`, dedupe by basename, keep filenames byte-identical | `route-table.test.js`; dev vs built route-table diff in B1 exit gate |
| R2 | **C** | `mongoose.model(name)` fails at boot because model registration order changed | Controllers loaded before model glob; computed requires resolved from `dist` incorrectly | Preserve `server.js` order: dotenv → DB config → model glob → `app` → `listen` | Boot smoke test; `mongoose.modelNames()` snapshot |
| R3 | **C** | `@` alias resolves to `src` from compiled `dist`, mixing old/new code | Relying on `tsconfig.paths` or static `_moduleAliases` | Explicit alias bootstrap (`IDURAR_BUILD`), verify `require('@/helpers')` from dist resolves to `dist/helpers.js` | Alias smoke check in CI + B1 exit gate |
| R4 | **C** | Invoice totals / payment credit change | Rewriting `invoiceController/create.js`, `update.js`, `paymentController/*` while typing | Type-only edits; characterization tests with fixed fixtures; separate commit for money paths (B5 part 2) | Fixture outputs in `07-checklists` §4 |
| R5 | **H** | Soft-deleted records reappear | `removed: false` filters dropped during controller typing | Search every converted controller for `removed` filter count; pre/post grep diff | Grep count comparison per commit |
| R6 | **H** | Working-tree feature work lost or overwritten | Converting from `HEAD` version of modified/untracked files | Snapshot procedure in §2; convert current working-tree versions; never `git checkout` those paths | `git status` after every phase |
| R7 | **H** | Settings `0`/`false` writes break | `updateBySettingKey` rejection removed "for cleanliness" | Keep rejection; use `updateManySetting` path unchanged | Settings verification in `07` §3 |
| R8 | **H** | Frontend stuck in `PageLoader` | `ErpApp` settings request fails after typing `settingsAction.list` | Keep dispatch shape `{ entity: 'setting' }` and `isSuccess` gating | Browser check after F2 |
| R9 | **H** | Auth gate or token handling changes | Typing `errorHandler`, `auth.service`, `IdurarOs` | Keep localStorage keys (`auth`, `isLogout`, `lang`), `jwtExpired` redirect, setup-status branch | Login/logout/401 walkthrough after F1/F2/F5 |
| R10 | **H** | UI copy changes | Enabling the commented-out dictionary lookup in `useLanguage` | Leave lookup commented; type `translate(key: string): string` only | Label snapshot before/after F3 |
| R11 | **H** | Generated PDFs or uploads 404 after build | `__dirname` assets not copied to `dist/` | `scripts/copy-assets.mjs` in Phase 0; verify PDF download in every backend phase gate | `/download/invoice/...` check |
| R12 | **M** | TypeScript errors flood CI | Enabling strict library typing too early | Strictness ramp + **explicit boundary `any`** (golden rules); no framework types, `skipLibCheck: true`, `no-explicit-any` lint off | `npm run typecheck` per commit |
| R21 | **M** | Over-typing React/Mongoose/DOM creates churn and hides our own type gaps | Someone adds `Model<T>`, `React.FC`, `ColumnsType<T>`, `ImportMetaEnv` or custom library interfaces | Golden rules in `README.md`; review checklist in `07` §8; boundary objects are `any` | Golden-rule grep audit per phase |
| R13 | **M** | `DynamicForm` behavior changes | Making `FieldConfig` readonly or normalizing mutation | Keep mutable `name`/`label`; type as-is | Create/edit form smoke test after F4 |
| R14 | **M** | `dist/` or generated artifacts committed | backend `.gitignore` lacks `dist/` | Add `dist/` to `backend/.gitignore` in Phase 0 | `git status` before each commit |
| R15 | **M** | ESLint config unusable in ESM package | `.eslintrc.js` uses `module.exports` with `"type": "module"` | Rename to `.eslintrc.cjs` in Phase 0; update `ignorePatterns` | `npm run lint` in CI |
| R16 | **M** | `vite.config.ts` breaks dev proxy | `__dirname` unavailable in ESM | `fileURLToPath(import.meta.url)`; keep proxy target logic | Vite dev on :3000 + `/api` proxy check |
| R17 | **M** | Implicit global in `models/utils/index.js` becomes a strict-mode error | `controllerName = ...` without declaration | Declare `const` in B1 (no behavior change) | `tsc --noEmit` after B3 |
| R18 | **M** | Cross-stack "unification" changes behavior | Someone merges `useMoney`, `useDate`, `currencyList`, `countryList`, translations | Decision D17: share types only; keep implementations separate | PR review checklist |
| R19 | **M** | Build assets path changes when switching to `dist` | `public/` served from `src/public` but built app looks in `dist/public` | Copy assets; keep `DOWNLOAD_BASE_URL`/`PUBLIC_SERVER_FILE` behavior | PDF + uploaded logo check |
| R20 | **L** | License metadata inconsistency | Not caused by migration | Record only; resolve in a separate legal/cleanup task | — |

---

## 2. Protecting the pre-existing working tree

At the time of assessment, `master` has **7 modified** and **13 untracked** files. These are user work (invoice logic changes + a new Product/InventoryStock feature), not migration scaffolding.

**Do not run `git stash`, `git checkout --`, `git clean`, or `git reset --hard` at any point.**

Before creating the migration branch:

```bash
cd /Users/macbook/repo/idurar-erp-crm

# 1. Persist a readable patch of tracked modifications
mkdir -p migration/backups
git diff > migration/backups/pre-migration.patch

# 2. Persist the exact list and bytes of untracked files
git ls-files --others --exclude-standard > migration/backups/untracked-files.txt
tar -czf migration/backups/untracked.tar.gz -T migration/backups/untracked-files.txt

# 3. Also record status for later comparison
git status --porcelain=v1 > migration/backups/pre-migration-status.txt
```

Full list of files to preserve:

**Modified (7)**

- `backend/src/controllers/appControllers/invoiceController/create.js`
- `backend/src/controllers/appControllers/invoiceController/update.js`
- `backend/src/models/appModels/Invoice.js`
- `frontend/src/apps/Navigation/NavigationContainer.jsx`
- `frontend/src/locale/translation/en_us.js`
- `frontend/src/modules/ErpPanelModule/ItemRow.jsx`
- `frontend/src/router/routes.jsx`

**Untracked (13)**

- `backend/src/controllers/appControllers/inventoryStockController/index.js`
- `backend/src/controllers/appControllers/productCategoryController/index.js`
- `backend/src/controllers/appControllers/productController/index.js`
- `backend/src/controllers/appControllers/productController/summary.js`
- `backend/src/models/appModels/InventoryStock.js`
- `backend/src/models/appModels/Product.js`
- `backend/src/models/appModels/ProductCategory.js`
- `frontend/src/pages/InventoryStock/config.js`
- `frontend/src/pages/InventoryStock/index.jsx`
- `frontend/src/pages/Product/config.js`
- `frontend/src/pages/Product/index.jsx`
- `frontend/src/pages/ProductCategory/config.js`
- `frontend/src/pages/ProductCategory/index.jsx`

The list below is a **point-in-time snapshot**. Since the assessment, `invoiceController/remove.js` and `invoiceController/schemaValidate.js` also appeared as modified. Regenerate `git status --porcelain=v1` immediately before starting and treat that fresh output as authoritative; do not rely on the list below being complete.

Rules:

1. Convert the **current file contents**, not `git show HEAD:path`.
2. Keep the untracked files untracked until their phase; when converting them (`B3/B5`, `F5`), `git add` the `.ts`/`.tsx` version in that phase's commit and remove the `.js` version in the same commit.
3. After every phase, diff `git status --porcelain=v1` against `migration/backups/pre-migration-status.txt` and confirm no original change disappeared (extensions will legitimately differ for converted files).
4. Do not commit `migration/backups/` if it contains secrets or generated artifacts; add it to `.gitignore` or keep it local.

---

## 3. Behavioral invariants checklist (carry into every PR)

- [ ] Model filenames unchanged; entity URL tokens unchanged.
- [ ] All 9 generic CRUD routes still generated per entity; conditional `mail`/`convert` branches unchanged.
- [ ] Custom controller directory names still match `<controllerName>`; exports remain objects, not factories.
- [ ] `removed: false` filters present in every read/list/search/filter/delete path.
- [ ] Generic delete still soft-deletes (`removed: true`).
- [ ] `createdBy` set from `req.admin._id` in create paths that had it.
- [ ] Invoice totals recomputed server-side; payment credit deltas unchanged.
- [ ] `updateBySettingKey` still rejects `0`/`false`; `updateManySetting` behavior unchanged.
- [ ] Money/date format output identical; default date format `DD/MM/YYYY`.
- [ ] JWT auth boundary unchanged; `/download` and `/public` remain unauthenticated.
- [ ] Frontend `entity` strings match backend URLs.
- [ ] Auth state still hydrated from `localStorage.auth`; no silent refresh added.
- [ ] Translation dictionary lookup still commented out.
- [ ] No new routes for Dashboard or Quote.
- [ ] Golden rules honored: our functions/objects typed; Express/Mongoose/React/DOM/library objects are explicit `any`; no library re-modeling types.
- [ ] Docs updated in the same commit when conventions/scripts change (`CLAUDE.md` §13).

---

## 4. Rollback procedure

### Per-commit rollback

```bash
git revert <sha>          # no force, no reset
npm ci --prefix backend && npm ci --prefix frontend
cd backend && npm run typecheck && npm run build && npm test
cd ../frontend && npm run typecheck && npm run lint && npm run build && npm test
```

Commit boundaries are phase-aligned (see `04`/`05` commit series), so reverting a commit reverts a coherent phase. **Never revert a single file from the middle of a phase** — mixed `.ts` imports and `.js` exports will break the build.

### Rollback rules

| Situation | Action |
| --- | --- |
| B1 route-table diff fails | Revert the B1 commit immediately; do not proceed to B2. Diagnose glob/alias from baseline outputs. |
| Money fixture fails in B5 | Revert the specific money-path commit; re-apply with fewer changes. |
| Working-tree feature work accidentally overwritten | Restore from `migration/backups/pre-migration.patch` and `untracked.tar.gz` in a scratch copy, then re-apply carefully. |
| Shared types change breaks one package | Revert the shared-types commit in both packages simultaneously; fix both typechecks before re-applying. |
| CI red after strict-mode commit | Revert strictness commit (keep file conversions), fix strict errors in smaller commits. |
| Need to abandon the whole migration | Keep `master` untouched on branch `migration/typescript`; delete the branch. Baseline backups remain local. |

### Pre-rollback snapshot (optional but recommended)

Before reverting, capture current failing state for debugging:

```bash
git diff > migration/backups/pre-rollback-<phase>.patch
git status --porcelain=v1 > migration/backups/pre-rollback-<phase>-status.txt
```

---

## 5. Prevention measures baked into the plan

1. **Phase 0 characterization tests** (`route-table`, `model-registry`, money format, helpers, calculate) provide a mechanical safety net where none exists today.
2. **B1 exit gate** compares dev and built route tables before any file is renamed.
3. **One-concern-per-commit** keeps `git revert` viable.
4. **`@shared/*` is type-only** so shared changes cannot alter runtime behavior.
5. **Strictness ramp** avoids a single giant "fix all types" commit.
6. **Pre-flight backup** protects the uncommitted Product/InventoryStock work.
7. **`dist/` added to `backend/.gitignore`** prevents build artifacts from polluting reverts (Phase 0 task).
