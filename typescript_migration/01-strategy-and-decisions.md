# 01 — Strategy and Decisions

## 1. Chosen strategy: incremental strangler, behavior-first

Convert the codebase **file by file**, with TypeScript and JavaScript coexisting during the transition. Every phase leaves both apps runnable and every commit is revertible.

Reasons:

- 350 source files with no test suite and several convention-driven runtime mechanisms make a big-bang rewrite unsafe.
- `CLAUDE.md` documents exact behaviors (soft delete, server-side money math, generated routes) that a rewrite would likely change accidentally.
- The working tree contains uncommitted feature work that must be carried through, not replaced.

Ordering principle: **type the machinery before the consumers**.

- Backend: discovery engines → shared types → models → generic CRUD/middleware → custom controllers.
- Frontend: request/state contracts → utils/hooks → components/forms → modules/pages/router.

---

## 2. Decision matrix

| # | Decision | Choice | Why | Rejected alternative |
| --- | --- | --- | --- | --- |
| D1 | Conversion style | Incremental, one file per commit, `.js`→`.ts` rename + types together | Keeps app runnable; bisectable | Big-bang rewrite |
| D2 | Backend module format | **Keep CommonJS emit** for the entire migration | 91 files use `require`; 102 use `module.exports`; computed `require()` in 3 engines is CJS-specific | Convert to ESM first |
| D3 | Backend dev runner | `tsx watch src/server.js` until B5, then `.ts` | Runs both JS and TS directly, no extra config | `ts-node` (slower, config-heavy) |
| D4 | Backend build output | `dist/` via `tsc`, with asset-copy script | Clean separation; enables CI typecheck/build | Emit `.js` next to `.ts` (overwrites inputs with `allowJs`, git noise) |
| D5 | Runtime `@` alias | Explicit bootstrap choosing `src` in dev / `dist` in prod | `tsconfig.paths` does not rewrite emitted requires | Rely on `tsconfig.paths` alone; keep static `_moduleAliases` |
| D6 | Globs | `__dirname`-relative, match `.js` + `.ts`, dedupe by basename, prefer `.ts` | Works from both layouts during transition | Keep `./src/**/*.js` patterns |
| D7 | Frontend typecheck | `tsc --noEmit`; Vite transpiles TSX | Vite handles TSX natively; no second build pipeline | Babel/webpack pipeline |
| D8 | Frontend config | Rename `vite.config.js` → `vite.config.ts`; replace `__dirname` with `fileURLToPath(import.meta.url)`; move `base: '/'` to top level | ESM package has no `__dirname` | Keep JS config with `__dirname` |
| D9 | Monorepo | **Do not add npm workspaces.** Keep independent backend/frontend packages | No root package.json today; introducing workspaces changes install/CI semantics | Root workspace package |
| D10 | Shared code | Add `shared/types/` containing **type-only `.d.ts` declarations**, consumed via `@shared/*` in both tsconfigs | One source of truth for contracts with zero runtime coupling and no emit/rootDir problems | Shared runtime package; duplicated interfaces |
| D11 | Shared type syntax | `.d.ts` only; no `enum`, no runtime values, no implementations | `enum` emits JS; declaration files can live outside `rootDir` without TS6059 | `.ts` files with `as const` values |
| D12 | Import style for shared | Always `import type { ... } from '@shared/...'` | Guarantees erasure in emitted backend JS | Regular imports |
| D13 | Strictness | Ramp `strict:false` → `noImplicitAny:true` → `strict:true`, with **explicit `any` at every external boundary** | Catches missing annotations on *our* code without forcing library types | Exhaustive strict typing of framework data |
| D14 | `any` policy | **Boundary `any` is mandatory and correct.** `any` inside our own logic is the only thing tracked in `migration/any-register.md`. No cap on boundary `any` | Matches the golden rules; avoids re-modeling React/Mongoose/DOM | Prefer-`unknown`-everywhere; blanket ban on `any` |
| D15 | Component typing | Type **our props** with plain interfaces; all React APIs, hooks, DOM events/elements are `any`; no `React.FC`, no `ReactNode`/`ColumnsType<T>` gymnastics | Props are developer-owned; React is not | Wrapping components in `React.FC`, generic AntD column types |
| D16 | Redux | Keep hand-written reducers/actions/selectors; type our state/action objects; `dispatch`, `getState`, library APIs are `any` | State shape is ours; Redux internals are not | Rewrite to slices; `ThunkAction`/`TypedUseSelectorHook` generics |
| D17 | Shared runtime utils | Do **not** unify `useMoney`, `useDate`, `currencyList`, `countryList`, translations during migration | They differ intentionally; only share their types | Extract shared runtime package |
| D18 | Tests | Add minimal characterization harness in Phase 0 (`node:test` backend, Vitest frontend) using existing deps where possible | No safety net today; money and route behavior need protection | Migrate without tests |
| D19 | Bug fixes | Separate commits from type changes; document in `doc/12` | Preserves reviewability | Fix while typing |
| D20 | Model filenames | Never rename; only extension changes | Filename is the API contract | Rename to conventional casing |
| D21 | External boundary type | Explicit `any` for `req`, `res`, `Model`, `Document`, `Query`, React/DOM objects, library return values | Golden rule: those objects are not developer-written | `Request`/`Response` from Express, `Model<T>`, `HTMLElement`, `AxiosError<T>` |
| D22 | Library re-modeling | Forbidden: no custom interfaces mirroring Mongoose documents/React components/AntD props; no `InferSchemaType`, `HydratedDocument`, `z.infer` of Joi | Over-typing with zero benefit for this codebase | Generating a type layer for every library |
| D23 | Domain types | Plain interfaces for our own data shapes only (entity fields, config maps, settings, request envelopes) | These are the objects we own and control | Exhaustive ORM/React typed object graphs |
| D24 | Lint on `any` | `@typescript-eslint/no-explicit-any: off`; no type-aware unsafe-`any` rules | Boundary `any` is intentional | Error/warn on explicit `any` |

---

## 2a. Golden rules — typing scope

These rules override any earlier or later suggestion that would type a library or platform object.

**Do type (developer-owned):**

- Function signatures we wrote: parameters, return values, our async service methods.
- Plain objects we define: entity field shapes, `fields` config maps, settings objects, Redux state slices, our action objects, API response envelopes we produce/consume.
- Constants and literal unions whose values come from our own schemas/forms (`InvoiceStatus`, `AppEntity`, `FieldType`).
- Props interfaces for components we wrote — and nothing else about React.

**Do not type — use explicit `any` (external):**

| Boundary | Use |
| --- | --- |
| Express | `(req: any, res: any) => any`; no `Request`, `Response`, `NextFunction`, no `Express.Request` augmentation |
| Mongoose / MongoDB | `const Model: any = mongoose.model(...)`; no `Model<T>`, `Document`, `Query`, `InferSchemaType` |
| React / DOM | `any` for events, refs, `useState`/`useEffect` results, `window`, `document`, `HTMLElement`; props interfaces are the only typed React surface |
| AntD / other UI libs | `any` for component props, `ColumnsType`, form instances, menu items |
| axios / Joi / multer / glob / resend / html-pdf | `any` for their objects and return values |
| Node native | `any` for `fs`, `path`, `process`, timers, buffers unless we wrapped them in our own typed function |

**Illustrative backend pattern:**

```ts
// Our domain shape — typed
export interface InvoiceTotals { subtotal: number; tax: number; total: number; }

// Our function — typed signature
export function calculateTotals(items: any[]): InvoiceTotals { /* ... */ }

// External objects — any
const Model: any = mongoose.model('Invoice');
module.exports = (req: any, res: any) => { /* ... */ };
```

**Illustrative frontend pattern:**

```ts
// Our props — typed
interface InvoiceRowProps { invoice: Invoice; onSelect: (id: string) => void; }

// React/Antd internals — any
export default function InvoiceRow({ invoice, onSelect }: InvoiceRowProps) {
  const [open, setOpen] = (useState as any)(false);
  const handleClick = (event: any) => { /* ... */ };
  return <Button onClick={handleClick as any}>{/* ... */}</Button>;
}
```

**What this means for the `any` register:** boundary `any` is expected and is **not** recorded there. `migration/any-register.md` only tracks `any` appearing inside our own logic where a real domain type was available. The 50-entry cap is removed.

---

## 3. Strictness ramp (concrete)

| Phase | Backend `tsconfig` | Frontend `tsconfig` |
| --- | --- | --- |
| 0 | `strict:false`, `allowJs:true`, `checkJs:false`, `noEmitOnError:false` | `strict:false`, `noEmit:true`, `isolatedModules:true` |
| 1–2 | same; converted leaf files get explicit parameter/return types manually | same; converted request/config files get explicit generics |
| 3–4 | `noImplicitAny:true`, `strictNullChecks:false` | `noImplicitAny:true`, `strictNullChecks:false` |
| 5 | `noImplicitReturns:true` (optional) | `noFallthroughCasesInSwitch:true` (optional) |
| 6 | `strict:true`, `allowJs:false`, `noEmitOnError:true` — with explicit boundary `any` | `strict:true` — with explicit boundary `any`; `noUnusedLocals/Parameters` optional |

With `noImplicitAny: true`, **write `any` explicitly at every external boundary** instead of leaving parameters unannotated. An unannotated parameter is a missed annotation on our code; an explicit `any` on `req`, `res`, a Mongoose model, or a DOM event is the intended pattern.

`exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `strictNullChecks` on heterogeneous third-party data, and type-aware lint rules are **not goals** for this migration. `skipLibCheck: true` stays on. `@typescript-eslint/no-explicit-any` stays **off** (D24). Keep the ramp light: the point is to type our functions and objects, not to satisfy the compiler on library types.

---

## 4. Shared types decision (detailed rationale)

Yes — a shared types folder is worth it, with strict limits:

**What goes in `shared/types/`**
- API envelope and pagination shapes shared by backend responses and frontend `request/` generics.
- Entity interfaces (Client, Invoice, Payment, Product, InventoryStock, ...), core entities (Admin, Setting).
- Enum-like literal unions (invoice status, payment status, setting groups) — derived from source, never invented.
- Money/format setting shapes used by both `useMoney` implementations.
- `FieldConfig` shape used by frontend `DynamicForm` and referenced by backend field validation where applicable.
- Auth/token shapes used by our auth state and our session service (the Express request carrying them is still `any`).

**What stays out (golden rules)**
- Runtime values, `enum`, functions, classes, constants.
- **All framework/platform shapes**: Express `Request`/`Response`, Mongoose `Model`/`Document`/`Query`, React props/children/events, AntD `ColumnsType`/form instances, axios errors, Node `fs`/`path` objects. Cast these to `any` in the owning package; never put them here.
- Mongoose `Model<T>` wrappers and schema-inference helpers (`InferSchemaType`, `HydratedDocument`).
- Implementations of duplicated utilities — see D17.

**Why `.d.ts`**
- A `.ts` file under `../shared/types` included by `backend/tsconfig.json` with `rootDir: "src"` triggers TS6059 ("not under rootDir"). Declaration files are exempt because they emit nothing.
- Both packages can reference `../shared/types/*.d.ts` via path aliases with no build step, no project references, and no workspace protocol.
- `import type` ensures the shared folder never appears in emitted JS.

Full design: [`03-shared-types-plan.md`](./03-shared-types-plan.md).

---

## 5. Tooling summary

### Backend additions

```bash
cd backend
npm i -D typescript tsx @types/node @types/express @types/cors \
  @types/cookie-parser @types/compression @types/jsonwebtoken \
  @types/bcryptjs @types/lodash @types/node-cache @types/express-fileupload
```

Possible local shims: `html-pdf`, `moment` typings if needed, `glob` v10 is self-typed.

New scripts: `typecheck`, `build`, `dev` (tsx), `start` (dist), `test` (characterization).

### Frontend additions

```bash
cd frontend
npm i -D typescript @types/node @typescript-eslint/parser \
  @typescript-eslint/eslint-plugin @types/react-quill
```

Possible: `vitest` for characterization tests (or `node:test` for pure utils to avoid a new runner).

New scripts: `typecheck`, `lint` extended to `ts,tsx`, `test`.

### CI additions (`.github/workflows/ci.yml`)

- Backend job: `npm run typecheck`, `npm run build`, `npm test` (once harness exists).
- Frontend job: `npm run typecheck`, `npm run lint`, `npm run build`, `npm test`.
- Optional root-level `migration/check-contracts.yml` to typecheck both packages when `shared/types/**` changes (CI already checks both on every PR, so this is redundant unless PRs skip a package).

---

## 6. Definition of done

The migration is complete when **all** of the following are true:

1. No `.js`/`.jsx` files remain in `backend/src` or `frontend/src` (except intentionally non-code config files and `public/` artifacts).
2. `backend`: `npm run typecheck`, `npm run build`, `npm start`, `npm test` all pass with `strict: true`.
3. `frontend`: `npm run typecheck`, `npm run lint`, `npm run build`, `npm test` all pass with `strict: true`.
4. `shared/types/` contains only `.d.ts` files; no runtime imports from it exist (`grep -r "from '@shared/"` shows only `import type`).
5. Backend route table in dev and built modes is identical (see [`07-checklists-and-verification.md`](./07-checklists-and-verification.md)).
6. All 8 entities' CRUD routes, invoice payment/credit rules, PDF downloads, settings persistence, login/setup flows, and search/pagination behave identically to baseline.
7. `CLAUDE.md` and `doc/00`–`doc/12` are updated for new commands/paths; `README.md` stack section mentions TypeScript.
8. The uncommitted Product/InventoryStock work from the starting working tree is present and typed, not reverted or overwritten.
9. Golden-rule audit passes: no `Request`/`Response` annotations from Express, no `Model<T>`/`Document` generics from Mongoose, no `React.FC`/`ColumnsType<T>`/`HTMLElement` annotations, and no custom types re-modeling a library. Boundary `any` is present and expected; `migration/any-register.md` contains only `any` inside our own logic, each justified.

---

## 7. Effort shape (order-of-magnitude)

| Phase | Files touched | Relative effort |
| --- | ---: | --- |
| 0 Foundation | config + CI + ~4 test files | M |
| B1 Discovery/alias | 5 critical files | M (high risk) |
| B2 Shared types + backend utils | 16 | S |
| B3 Models | 13 | S |
| B4 CRUD/auth/user middleware/routers | 56 | L |
| B5 Custom controllers | ~30 | L (money paths) |
| B6 Strict backend | all | M |
| F1 Request/config | ~8 | M |
| F2 Redux/context | 52 | L |
| F3 Utils/locale/hooks | ~27 | M |
| F4 Components/layout/forms | ~50 | M |
| F5 Modules/pages/router | ~95 | L |
| F6 Strict frontend | all | M |

These are planning estimates for sequencing, not a schedule. The two critical paths are backend B1 and the invoice/payment money paths in B5.
