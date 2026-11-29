# 05 — Frontend Migration Plan (JavaScript → TypeScript)

Scope: `frontend/src/` — **178 `.jsx` + 57 `.js` = 235 source files**, plus tooling configs. End state: `.ts`/`.tsx` only, `strict: true`, `noEmit` typecheck, Vite still the bundler.

Phase F0 (toolchain) is covered in [`02-phase-0-foundation.md`](./02-phase-0-foundation.md). Start here once F0 is green.

---

## 0. Invariants

1. **Auth gate in `IdurarOs.jsx`** — setup status check, `navigate('/setup')`, and `isLoggedIn` branching must be unchanged. Auth state comes from `localStorage.auth` at store creation; no silent refresh.
2. **`ErpApp` blocks the whole UI** until `settingsAction.list()` succeeds. A failed settings request = endless `PageLoader`. Typing must not change that.
3. **Redux uses hand-written reducers, not slices** (`0` occurrences of `createSlice`). Keep that architecture; see decision D16 in [`01-strategy-and-decisions.md`](./01-strategy-and-decisions.md).
4. **Root reducer key is misspelled `adavancedCrud`** — preserve it everywhere, including context folder names.
5. **`useLanguage` dictionary lookup is commented out**; `translate()` generates Title Case. Do not "fix" this during migration (it changes all visible copy and is modified in the working tree).
6. **`DynamicForm` mutates field config objects** (`field.name`, `field.label`) — `FieldConfig` must not be `readonly`.
7. **`entity` strings must match backend routes exactly**: `client`, `invoice`, `payment`, `paymentmode`, `taxes`, `product`, `productcategory`, `inventorystock`, `setting`.
8. **Quote and Dashboard modules exist but are unrouted** — do not add routes while typing.
9. **`index.html` entry** stays `/src/main.jsx` until F5 converts `main.jsx` → `main.tsx`, then both change in the same commit.
10. **Golden rules:** type our props, state, configs, DTOs and functions. React APIs, DOM events/elements, AntD objects, axios errors, Node/Vite objects are `any` at the boundary. No `React.FC`, `ReactNode`, `ColumnsType<T>`, `AxiosError<T>`, `HTMLElement`, or custom `ImportMetaEnv` types. See [`README.md`](./README.md) §Golden rules.

---

## 1. F1 — Config, environment, request layer (9 files)

**Goal:** all network calls typed against shared API contracts before components consume them.

### New package-local declarations

```text
frontend/src/types/api.d.ts        # local aliases/re-exports of @shared/api (our contracts only)
frontend/src/types/globals.d.ts    # one-line shims for untyped third-party modules, if needed
```

**Do not create `env.d.ts` with a custom `ImportMetaEnv`.** Vite's environment object belongs to Vite (golden rules). Read it as `any`:

```ts
const env: any = import.meta.env;
const API_BASE_URL: string = env.PROD ? env.VITE_BACKEND_SERVER + 'api/' : 'http://localhost:8888/api/';
```

The exported constants are ours and stay `string`; the env object they come from is `any`.

### Files to convert

| File | Target | Typing notes |
| --- | --- | --- |
| `src/config/serverApiConfig.ts` | `.js` → `.ts` | `API_BASE_URL`, `BASE_URL`, `WEBSITE_URL`, `DOWNLOAD_BASE_URL`, `ACCESS_TOKEN_NAME`, `FILE_BASE_URL` as `string`. Preserve the inconsistent `VITE_DEV_REMOTE` checks (`== 'remote'` for API vs truthiness for BASE/DOWNLOAD) — see §6. |
| `src/request/request.ts` | `.js` → `.ts` | Our method signatures are typed (`create<T>`, `list<T>` returning `ApiResponse<T>`); axios objects/defaults are `any`; keep global `axios.defaults` mutation and `includeToken()`; type `source()` around deprecated `axios.CancelToken` with an explicit `// TODO` (do not migrate to AbortController). |
| `src/request/errorHandler.ts` | `.js` → `.ts` | `error: any`; our normalized failure object is typed (`{ success: false; result: null; message: string }`). Preserve `jwtExpired` and `JsonWebTokenError` branches (localStorage cleanup + `/logout` redirect). |
| `src/request/successHandler.ts`, `codeMessage.ts`, `checkImage.ts`, `index.ts` | `.js` → `.ts` | `codeMessage: Record<number, string>`; exported `request` typed as `RequestApi` from `@shared/api`. |
| `src/auth/auth.service.ts`, `src/auth/index.ts` | `.js` → `.ts` | Use `storePersist.get<AuthState>('auth')`; keep `ACCESS_TOKEN_NAME` semantics. |

`request/index.ts` should export one typed object so callers get `ApiResponse<T>` inference:

```ts
import type { RequestApi } from '@shared/api';
const request: RequestApi = { /* ...existing methods... */ };
export default request;
```

If a method cannot be typed without changing behavior, use `unknown` + narrowing or a documented `any` in `migration/any-register.md`.

**Exit gate:** `npm run typecheck` clean for F1 files; login, list, and error redirect still work in the browser.

---

## 2. F2 — Redux and context state layer (52 files)

This is the largest *logic* typing task. Do not convert to slices.

### Redux (`src/redux/`, 28 `.js` files)

Convert 5 slice folders (`auth`, `crud`, `erp`, `adavancedCrud`, `settings`) plus root files. Within each folder convert in this order:

1. `types.ts` — string literal action types + discriminated union `Actions` (**our** action objects).
2. `actions.ts` — typed action creators; hand-written thunks use `dispatch: any`, `getState: any` (Redux library objects):
   ```ts
   export type AppThunk = (dispatch: any, getState: any) => Promise<any> | any;
   ```
   The action objects we return and the arguments we accept are typed; the dispatch/getState functions are not.
3. `reducer.ts` — `State` interface + `(state = initialState, action: Actions): State`.
4. `selectors.ts` — our input state is `RootState` (ours); `reselect`'s selector factory objects are `any`.
5. `index.ts` — barrel exports unchanged.

Root files:

| File | Typing |
| --- | --- |
| `src/redux/rootReducer.ts` | `combineReducers(...)` is a library call → `any`; our state shape is `RootState` (a plain interface we write, not `ReturnType<typeof rootReducer>` gymnastics). Keep the 5 root keys. |
| `src/redux/store.ts` | `preloadedState: { auth }` typed as `Partial<RootState>`; `auth` from `storePersist.get<AuthState>('auth') ?? AUTH_INITIAL_STATE`; `dispatch: any`; keep `devTools: (import.meta as any).env.PROD === false`. |
| `src/redux/storePersist.ts` | Generic `get<T>`, `set<T>` are **our** helpers → keep typed. `localStorage` is a browser API → `any` inside the implementation. |
| **new** `src/redux/hooks.ts` | Our typed hooks may accept a `RootState` selector and return our state; `useDispatch`/`useSelector` from React-Redux are `any`. Add this file and migrate consumers gradually. |

**Do not** change `adavancedCrud` to `advancedCrud`. Note that `redux/*/index.js` files are currently byte-identical; keep them duplicated during migration and dedupe only in a later cleanup.

### Context (`src/context/`, 24 `.jsx` files)

5 groups: `adavancedCrud`, `appContext`, `crud`, `erp`, `profileContext`.

- Files with JSX (each group's `index.jsx` containing `<Context.Provider>`) → `.tsx`.
- Pure logic files (`actions`, `reducer`, `selectors`, `types`) → `.ts`.
- Type our context value shape; React's `createContext`/`useContext` calls are `any`:
  ```ts
  type ContextValue<S> = [S, any];   // state is ours, dispatch belongs to React → any
  const CrudContext: any = (createContext as any)(undefined);
  ```
  `CrudState`/`CrudAction` remain our own typed interfaces; do not import `Dispatch` or `ReactNode` from React.
- Keep the `useXContext()` hook shape: `{ state, xAction, xSelector }`, with the `context === undefined` throw.
- `AppContextProvider` is mounted in `IdurarOs`; `CrudContextProvider` in `DefaultLayout`; `ErpContextProvider` in `ErpLayout`; `ProfileContextProvider` in `ProfileLayout`; `AdavancedCrudContextProvider` is unmounted — do not wire it up.

**Exit gate:** `npm run typecheck` clean; login/logout, settings load, list/create/edit/delete, and side-panel modals still work. `ErpApp` must not get stuck in `PageLoader`.

---

## 3. F3 — Utils, settings, locale, hooks (~27 files)

| Group | Files | Target extension | Notes |
| --- | --- | --- | --- |
| `src/utils/` (10) | `calculate.js`, `color.js`, `countryList.js`, `currencyList.js`, `helpers.js`, `isBrowser.js`, `statusTagColor.js`, `tagColor.js`, `valueType.js` | `.ts` | Pure functions/data; add explicit return types. `dateStructure.jsx` → `dataStructure.tsx` (contains JSX renderers). |
| `src/settings/` (3) | `index.jsx`, `useMoney.jsx`, `useDate.jsx` | `.ts` | Hooks with no JSX. Use `MoneyFormatSettings`/`AppSettings` from `@shared/settings`. Keep `storePersist` fallback and default `DD/MM/YYYY`. |
| `src/locale/` (7) | `useLanguage.jsx`, `Localization.jsx`, `antdLocale.js`, `coreTranslation.js`, `translation/*.js` | hooks/dicts `.ts`, `Localization.tsx` | `translate(key: string): string`; keep dictionary lookup commented out; keep `localStorage.lang` write. `en_us.js` is modified in the working tree — convert that version. |
| `src/hooks/` (7) | `useDebounce`, `useFetch`, `useMail`, `useNetwork`, `useOnFetch`, `useResponsive`, `useTimeoutFn` | `.ts` | Our hooks' public inputs/outputs get simple types; React hooks, refs, timers and events inside them are `any`. No React ref/event types. |

Adopt `FieldConfig` from `@shared/forms` in `utils/dataStructure.tsx` and `forms/DynamicForm` (F4). Note the 19 field types and the in-place mutation again — mutable interface, not readonly.

**Exit gate:** typecheck clean; money/date formatting output unchanged; table columns render identically; translated labels still Title Case (not dictionary text).

---

## 4. F4 — Components, layout, forms (~50 files)

### Components (`src/components/`, 24 files)

- 22 `.jsx` → `.tsx`; 2 `.js` → `.ts`.
- **Do not rename the directory `src/components/outsideClick.js/`** — it is a directory literally named `outsideClick.js`. Rename only its inner `index.js` → `index.ts` and `demo.js` → `demo.ts` (or delete `demo.js` in a separate cleanup commit).
- `DataTable.jsx` → `DataTable.tsx`: type **our props** only — `config: DataTableConfig` (from `@shared/navigation`), `extra: RowAction[]` (our own interface). AntD `columns`, `Dropdown` items, pagination callbacks and row objects are `any`. No `DataTable<T>` generic, no `ColumnsType<T>`.
- `DynamicForm/index.jsx` → `.tsx`: `fields: Record<string, FieldConfig>`, `isUpdateForm?: boolean`; keep in-place `field.name`/`field.label` assignment. AntD `Form`/`Form.Item`/rule objects are `any`.
- AntD `Form.Item` rules use `filedType[field.type] ?? 'any'` — `filedType` is a plain map of our `FieldType` to `any` values; do not import AntD `RuleType`. Keep fallbacks identical.

### Layout (`src/layout/`, 9 files)

All `.jsx` → `.tsx`. These mount the context providers, so verify provider/hook type compatibility here. Keep `useResponsive()` usage in `ErpApp`/layouts unchanged.

### Forms (`src/forms/`, 17 files)

All `.jsx` → `.tsx`, including `DynamicForm/index.tsx` (already mentioned). Type each form's `values` object from `@shared/entities` where possible; otherwise define a local `interface FormValues`. Form instances, `onFinish` event objects and AntD validation errors are `any`. No `React.FC`.

- `PaymentForm.jsx`, `InvoiceForm.jsx` etc. must keep client-side validation and field names identical — the backend Joi schemas and server-side money math depend on those names.
- `react-quill` instances are `any`; `@types/react-quill` is only needed if module resolution fails, and must not be used to type our forms beyond the values we own.

**Exit gate:** typecheck clean; create/update forms submit identical payloads; delete modal, read panel, side panels, dropdown actions all render; `npm run lint` clean (including `react-refresh/only-export-components` warnings — fix per file rather than disabling).

---

## 5. F5 — Modules, pages, app shell, router (~98 files)

Convert in this dependency order:

1. `src/modules/` — 55 `.jsx` files across 8 groups:
   - `CrudModule` (1), `ErpPanelModule` (8 — **ItemRow.jsx is modified in the working tree**), `InvoiceModule` (8), `PaymentModule` (6), `ProfileModule` (7), `SettingModule` (13), `AuthModule` (2), `DashboardModule` (5), `QuoteModule` (5).
   - `ErpPanelModule/ItemRow.tsx` uses `Form.List` — type the list item shape without changing `name` paths.
   - Keep `DashboardModule` and `QuoteModule` files typed but unrouted.
2. `src/pages/` — 32 files:
   - 4 `config.js` → `.ts`: `Customer/config.ts`, `Product/config.ts`, `ProductCategory/config.ts`, `InventoryStock/config.ts`. These are the new entity pages from uncommitted work — convert current versions. Type as `Record<string, FieldConfig>`; keep field names exactly.
   - 28 `.jsx` → `.tsx`, including `pages/Invoice/*`, `pages/Payment/*`, `pages/Settings/*`, auth/setup pages.
3. `src/apps/` — 5 `.jsx` → `.tsx`:
   - `IdurarOs.tsx` — setup-status gate and auth branch unchanged.
   - `ErpApp.tsx` — `dispatch(settingsAction.list({ entity: 'setting' }))`, `selectSettings.isSuccess`, `PageLoader`.
   - `Header/HeaderContainer.tsx`, `Header/UpgradeButton.tsx`, `Navigation/NavigationContainer.tsx` (**modified in working tree** — preserve nav changes, including any new Product/Inventory links).
4. `src/router/` — 3 `.jsx` → `.tsx`:
   - `routes.tsx` (**modified in working tree** — preserve newly added routes). Export `routes: Record<string, AppRoute[]>`; keep the 22 authenticated paths and the `expense: []` group.
   - `AuthRouter.tsx` — preserve 7 auth routes.
   - `AppRouter.tsx` — `Object.entries(routes)` typed; keep exact-path `getAppNameByPath()` fallback to `'default'`.
5. Entry point:
   - `src/main.jsx` → `src/main.tsx`
   - `src/RootApp.jsx` → `src/RootApp.tsx`
   - **`index.html`**: `<script type="module" src="/src/main.tsx">` in the same commit.

**Exit gate:** typecheck + lint + build clean; full browser walkthrough (login, navigation, invoice CRUD, payment record, settings, product/inventory pages, PDF download link, logout/setup flows).

---

## 6. F6 — Strict mode and cleanup

1. Set `strict: true` with **explicit boundary `any`**; keep `noEmit: true`. Do not add `noUncheckedIndexedAccess`/`exactOptionalPropertyTypes`.
2. Remove `jsconfig.json` once editors resolve `@/*` via `tsconfig.json`.
3. ESLint: **`@typescript-eslint/no-explicit-any: 'off'`** (golden rules). `consistent-type-imports` is fine; type-aware unsafe-`any` rules stay off.
4. Audit `migration/any-register.md`: it should contain only `any` used inside our own logic where a real type was available. Boundary `any` is not listed and has no cap.
5. Optional cleanup in separate commits (not part of strict typing):
   - Delete legacy `rollup.config.js` (unused by Vite, references an uninstalled plugin).
   - Delete `frontend/src/components/outsideClick.js/demo.js` if unused.
   - Deduplicate byte-identical `context/*` files.
   - Rename misspelled `adavancedCrud` — **only as a deliberate follow-up project**, with backend/docs coordination.
6. Update docs: `README.md` stack section, `CLAUDE.md` §1/§2 (commands + `.ts`/`.tsx` extensions), `doc/04`, `doc/05`, `doc/08`.

---

## 7. Known traps to avoid

| Trap | Consequence | Mitigation |
| --- | --- | --- |
| Renaming `entity` strings or model-derived URLs | All requests 404 | Keep exact strings; add a type union `AppEntity` from `@shared/enums` |
| Making `FieldConfig` readonly | Forces `DynamicForm` behavior change | Keep mutable fields `name`/`label` |
| Enabling the translation dictionary | All UI copy changes | Leave lookup commented out; convert `en_us.js` content as-is |
| Rewriting axios `CancelToken` to AbortController | Behavior change in `request.source()` | Keep + TODO |
| Adding route for Dashboard/Quote | New public surface | Leave unrouted |
| Renaming `adavancedCrud` | Breaks selectors/context consumers | Preserve spelling |
| Changing `API_BASE_URL` conditionals | Remote/dev API target changes | Preserve exact expressions, including the `== 'remote'` vs truthiness inconsistency |
| Converting `Localization.jsx` token values | Theme changes | Keep `#339393`, `#1640D6`, `borderRadius: 0` |
| Marking all React props optional to satisfy tsc | Hides real bugs | Required props stay required; use `?` only when callers genuinely omit them |
| Typing React/Mongoose/DOM objects "properly" | Over-typing, churn, fights golden rules | Use explicit `any` at the boundary; type only our props/state/DTOs |
| Adding `no-explicit-any` lint rule | CI fails on intentional boundary `any` | Keep the rule off; audit only our own logic |

---

## 8. Suggested commit series

| Commit | Contents |
| --- | --- |
| `types(frontend): add env/API declarations and type the request layer` | F1 |
| `types(frontend): type Redux store, actions, reducers, selectors` | F2 part 1 |
| `types(frontend): type context providers and hooks` | F2 part 2 |
| `types(frontend): type utils, settings, locale, custom hooks` | F3 |
| `types(frontend): type shared components, layouts, forms` | F4 |
| `types(frontend): type ERP modules and generic CRUD pages` | F5 part 1 |
| `types(frontend): type invoice/payment modules and settings pages` | F5 part 2 |
| `types(frontend): type app shell, router, entry point; update index.html` | F5 part 3 |
| `types(frontend): enable strict mode and finalize lint/docs` | F6 |
