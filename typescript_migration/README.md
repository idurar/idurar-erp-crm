# JavaScript → TypeScript Migration Plan

This folder contains the **plan only**. No source code is changed by this work.

Target: convert the IDURAR ERP/CRM v4.1.0 codebase from JavaScript to TypeScript **without changing runtime behavior**, in independently revertible phases.

---

## Documents

| File | Purpose |
| --- | --- |
| [`00-assessment.md`](./00-assessment.md) | Current state: file counts, tooling gaps, convention engines, repo state, duplication |
| [`01-strategy-and-decisions.md`](./01-strategy-and-decisions.md) | Strategy, accepted/rejected approaches, strictness ramp, definition of done |
| [`02-phase-0-foundation.md`](./02-phase-0-foundation.md) | Phase 0: toolchain, configs, CI, characterization tests — no source conversions |
| [`03-shared-types-plan.md`](./03-shared-types-plan.md) | `shared/types/` design, contract inventory, consumption rules |
| [`04-backend-migration.md`](./04-backend-migration.md) | Backend phases B0–B6, including the risky glob/alias/controller engines |
| [`05-frontend-migration.md`](./05-frontend-migration.md) | Frontend phases F0–F6, from request/state layer to router/pages |
| [`06-risk-and-rollback.md`](./06-risk-and-rollback.md) | Risk register, invariants, working-tree protection, per-phase rollback |
| [`07-checklists-and-verification.md`](./07-checklists-and-verification.md) | Exact acceptance commands and per-phase gates |
| [`08-file-inventory.md`](./08-file-inventory.md) | Ordered file-by-file conversion inventory |

---

## Executive summary

| Area | Today | End state |
| --- | --- | --- |
| Backend | 115 `.js` under `backend/src`, 100% CommonJS, 3 dynamic glob engines, runtime `@` alias via `module-alias`, no `tsconfig` | `.ts` only, CommonJS emit to `dist/`, strict mode, discovery engines still filename-driven |
| Frontend | 178 `.jsx` + 57 `.js` under `frontend/src`, Vite + ESM, `@` alias in `vite.config.js`, hand-written Redux reducers (no slices) | `.ts`/`.tsx` only, `noEmit` typecheck, strict mode, typed state/request/forms |
| Shared | No TypeScript anywhere outside `node_modules`; no root `package.json`, no workspaces | `shared/types/` with **type-only `.d.ts` contracts**, consumed by both packages via `@shared/*` path mapping, zero runtime coupling |
| CI | `ci.yml` runs `npm ci`, frontend lint + build; no typecheck | Adds backend/frontend `typecheck` and build gates |

**Total source files to convert:** 115 backend `.js` + 235 frontend `.js`/`.jsx` = **350**, plus tooling configs.

---

## Phase map

```
Phase 0  Foundation (toolchain, tsconfigs, CI, characterization tests)   ← no source conversions
   |
   +--- shared/types skeleton (type-only .d.ts)
   |
Backend                                   Frontend
B1  glob engines + alias (CRITICAL)        F1  config + request layer
B2  shared types + utils/leaf modules      F2  Redux + context state layer
B3  Mongoose models                        F3  utils, settings, locale, hooks
B4  CRUD factory, middleware, routers      F4  components, layout, forms
B5  custom controllers, money paths        F5  modules, pages, app shell, router
B6  strict mode + cleanup                  F6  strict mode + cleanup
   \________________ ____________________/
                   V
         Final verification + doc updates
```

Backend B1 (discovery/alias) is the **critical path**: the whole generated routing system depends on it. Frontend can proceed in parallel from F1 onward, but both packages must stay buildable after every phase.

---

## Golden rules (override all other typing advice)

1. **Type only code we write.** Our functions, our objects, our DTOs, our state shapes, our configs, our service methods — these get real types.
2. **Everything external is explicitly `any` at the boundary.** Express `req`/`res`, Mongoose `Model`/`Document`/`Query`, MongoDB drivers, React hooks/DOM events/`HTMLElement`, AntD components, axios, Joi, multer, `glob`, `window`/`document`, Node native APIs — all `any`.
3. **Do not re-model third-party libraries.** No `Model<MyDoc>`, no `HydratedDocument`, no `React.FC`, no `ColumnsType<T>` generics, no `AxiosError<T>`, no custom `ImportMetaEnv`. If it comes from a library or the platform, cast to `any` at the edge.
4. **`any` at a boundary is correct, not debt.** Do not "fix" it, do not hide it behind a wrapper type, and do not enable lint rules that ban it. Only `any` used **inside our own logic** (where a real type was available) needs justification.
5. **No overtyping.** No deep generic abstractions, no exhaustive discriminated unions for framework data, no schema-type inference gymnastics. A simple interface for our own fields is enough.
6. **Our own public APIs stay typed.** A function we export still declares its own parameters/return; its *implementation* may use `any` for the library calls it makes.

Full rationale and examples: [`01-strategy-and-decisions.md`](./01-strategy-and-decisions.md) §2a and [`03-shared-types-plan.md`](./03-shared-types-plan.md) §5a.

---

## Non-negotiable rules

1. **Start from a clean migration branch.** The working tree currently contains 7 modified and 13 untracked files (including new Product/InventoryStock entities and modified invoice logic). See [`06-risk-and-rollback.md`](./06-risk-and-rollback.md) §2 before touching anything.
2. **Rename `.js` → `.ts` / `.jsx` → `.tsx` in the same commit as the type annotations.** Never leave a half-typed file.
3. **One phase = one or more revertible commits.** Every commit must build and pass verification.
4. **No behavior changes during typing.** If a bug must be fixed, split it into its own commit with its own test and doc update.
5. **Never rename a model file.** Backend filenames are the public API contract (`InventoryStock.js` → `/inventorystock`).
6. **`import type` for everything from `@shared/*`** so no runtime code is emitted from the shared folder; shared types describe **our** contracts only, never framework shapes.
7. **Keep `removed: false` filters, server-side money math, auth gating, and settings semantics intact.**
8. **Update `doc/` in the same commit** when conventions, scripts, or route generation change (per `CLAUDE.md` §13).
9. **Apply the golden rules above before adding any type.** If the thing being typed belongs to React, Mongoose/MongoDB, the DOM, or another library, use `any`.

---

## How to use this plan

- Read [`00-assessment.md`](./00-assessment.md) and [`01-strategy-and-decisions.md`](./01-strategy-and-decisions.md) first.
- Work strictly in the order given in [`08-file-inventory.md`](./08-file-inventory.md).
- Before each phase, copy the relevant checklist from [`07-checklists-and-verification.md`](./07-checklists-and-verification.md) into the PR description and tick it.
- After each phase, run the full verification for that phase. Do not proceed on a red gate.
- If a step is blocked by a risk in [`06-risk-and-rollback.md`](./06-risk-and-rollback.md), stop and resolve it before continuing.
