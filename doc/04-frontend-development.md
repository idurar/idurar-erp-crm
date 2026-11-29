# 04 — Frontend Development Guide

Implementation-level guide to `frontend/`. Pair with [05-frontend-component-playbook.md](./05-frontend-component-playbook.md) for UI recipes.

---

## 1. Stack and build

| Concern | Choice | Evidence |
| --- | --- | --- |
| Framework | React 18 + ReactDOM 18 | `frontend/package.json` |
| Bundler | Vite 5, `@vitejs/plugin-react` | `frontend/vite.config.ts` |
| UI | Ant Design 5, `@ant-design/pro-layout` (PageHeader) | components import from `antd` |
| State | Redux Toolkit `configureStore` + classic `combineReducers` slices, `reselect` selectors | `frontend/src/redux/` |
| Routing | React Router 6 (`BrowserRouter`, `useRoutes`, `Routes`) | `RootApp.tsx`, `AppRouter.tsx`, `AuthRouter.tsx` |
| HTTP | axios with a hand-written wrapper | `frontend/src/request/request.ts` |
| Forms | Ant Design `Form`, `DynamicForm`, `react-quill` available | `frontend/src/forms/` |
| Date/money | `dayjs`, `currency.js` | `frontend/src/settings/`, `utils/` |
| Alias | `@` → `frontend/src`, `@shared/*` → `shared/types` (type-only) | `vite.config.ts`, `frontend/tsconfig.json` |
| Language | TypeScript 5.x, `strict: true`, `noEmit: true` typecheck | `frontend/tsconfig.json` |

Scripts: `npm run dev` (port 3000), `npm run build`, `npm run preview`, `npm run typecheck`, `npm test` (Vitest characterization tests), `npm run lint`, `npm run dev:remote` (sets `VITE_DEV_REMOTE=remote`).

All frontend source files are `.ts`/`.tsx`; `vite.config.ts` replaces the old `vite.config.js`, `.eslintrc.cjs` replaces the ESM-incompatible `.eslintrc.js`, and `jsconfig.json` is gone. `shared/types/*.d.ts` holds type-only contracts consumed via `import type` — no runtime code is imported from it. React/AntD/DOM/Redux/axios boundaries intentionally use explicit `any`; see `migration/any-register.md`.

---

## 2. Environment variables

`frontend/.env` and `frontend/temp.env`:

| Variable | Effect |
| --- | --- |
| `VITE_BACKEND_SERVER` | Used in production and remote-dev mode as the API origin; must include scheme and trailing `/` because code appends `'api/'`. |
| `VITE_DEV_REMOTE` | `npm run dev:remote` sets `remote`. API selection uses `PROD || VITE_DEV_REMOTE == 'remote'`; `BASE_URL`/`DOWNLOAD_BASE_URL` use `PROD || VITE_DEV_REMOTE`, and Vite's proxy target requires exactly `remote`. Use only `remote` or leave it unset. |
| `VITE_FILE_BASE_URL` | Used by `FILE_BASE_URL` export for building file URLs; committed value is `http://localhost:8888/`. |
| `PROD` | Present in `.env` but `import.meta.env.PROD` is a Vite built-in boolean controlled by build mode — setting `PROD=false` in `.env` does not force development behaviour in a production build. |

`serverApiConfig.ts` exports `API_BASE_URL`, `BASE_URL`, `WEBSITE_URL`, `DOWNLOAD_BASE_URL`, `ACCESS_TOKEN_NAME = 'x-auth-token'`, `FILE_BASE_URL`.

**Gotcha:** default dev uses the absolute URL `http://localhost:8888/api/`; the Vite `/api` proxy exists but is not used on that path. If backend port changes, update `API_BASE_URL` logic or use a proxy-based path.

---

## 3. Boot chain and auth gate

```text
main.tsx
  createRoot(...).render(<RootApp/>)
RootApp.tsx
  BrowserRouter > Provider(store) > Suspense > IdurarOs
IdurarOs.tsx
  useSelector(selectAuth) → isLoggedIn?
    false → Localization > AuthRouter  (login, forgot, reset, 404)
    true  → Localization > AppContextProvider > Suspense > ErpApp
ErpApp.tsx
  dispatch(settingsAction.list({entity:'setting'}))
  wait for selectSettings.isSuccess
  Layout > Navigation + HeaderContent + Content > AppRouter
AppRouter.tsx
  flatten routes object → useRoutes(); sets active app group in AppContext
```

Implications:

- `store.ts` hydrates `auth` from `localStorage` at module load. There is no token introspection on boot; an expired token is discovered on the first API call.
- The entire authenticated UI is gated on `settingIsloaded`. If `GET /api/setting/listAll` fails (wrong token, API down), users see only the loader. Fix the API before debugging UI "blank screen".
- `ConfigProvider` theme is applied in `Localization`; it wraps both auth and app shells.

---

## 4. Routing

`frontend/src/router/routes.tsx` exports a map of groups:

```js
let routes = {
  expense: [],
  default: [ /* / , /customer, /invoice/*, /quote/*, /payment/*, /settings*, /profile, /about, * */ ],
};
```

`AppRouter` flattens all groups into one array, uses `useRoutes()`, and calls `app.open(<group>)` based on the current path (with `/` resetting to `app.default()`). This is why group names (`expense`, `default`) affect app context state but not URL prefixes.

`AuthRouter` handles `/`, `/login`, `/logout` (redirect), `/forgetpassword`, `/resetpassword/:userId/:resetToken`, plus a catch-all.

**Snapshot caveat (app-breaking):** `routes.tsx` references `Quote`, `QuoteCreate`, `QuoteRead`, `QuoteUpdate`, `PaymentMode`, and `Taxes` without imports or declarations. Because the `routes` object is built at module evaluation, this throws a `ReferenceError` and the SPA cannot boot as checked out. Remove or restore those route entries first; see [12-troubleshooting-and-known-gaps.md](./12-troubleshooting-and-known-gaps.md). Their modules (`modules/QuoteModule/*`) still exist, but the page wrappers do not.

---

## 5. Redux architecture

`rootReducer.ts` combines five slices:

| Slice | Files | Responsibility |
| --- | --- | --- |
| `auth` | `redux/auth/*`, `auth/auth.service.ts` | Login/logout/register/verify/reset state, `isLoggedIn`, `current` user |
| `crud` | `redux/crud/*` | Generic entity list/create/read/update/delete/search state, keyed by `keyState` |
| `adavancedCrud` | `redux/adavancedCrud/*` (note the deliberate misspelling) | Alternate CRUD state for specialized modules |
| `erp` | `redux/erp/*` | Invoice/payment/quote module state |
| `settings` | `redux/settings/*` | Settings list grouped by `settingCategory` |

Thunk pattern (`crud.list`):

```js
dispatch({ type: REQUEST_LOADING, keyState: 'list' });
const data = await request.list({ entity, options });
if (data.success) {
  dispatch({ type: REQUEST_SUCCESS, keyState: 'list', payload: {
    items: data.result,
    pagination: { current: parseInt(data.pagination.page), pageSize: options.items, total: parseInt(data.pagination.count) },
  }});
} else dispatch({ type: REQUEST_FAILED, keyState: 'list' });
```

`crudReducer` holds a state slot per `keyState` (`list`, `create`, `update`, `delete`, `read`, `search`, `current`) with `isLoading`, `isSuccess`, `result`. Selectors in `redux/crud/selectors.ts` expose `selectListItems`, `selectCurrentItem`, `selectCreatedItem`, etc.

`settingsAction.list()` groups settings rows into category objects and mirrors them into `localStorage.settings`. `settings/selectors.ts` exposes `selectMoneyFormat`, `selectAppSettings`, `selectCompanySettings`, etc.

Persistence helper: `redux/storePersist.ts` provides `get/set/remove/clear/getAll` over `localStorage` with JSON validation. The request layer uses `storePersist.get('auth')` to set the axios header on every call.

---

## 6. Request layer

`request/request.ts` sets on each call:

```js
axios.defaults.baseURL = API_BASE_URL;
axios.defaults.withCredentials = true;
const auth = storePersist.get('auth');
if (auth) axios.defaults.headers.common['Authorization'] = `Bearer ${auth.current.token}`;
```

`successHandler.ts` shows notifications based on response flags; `errorHandler.ts`:

- Uses Ant Design `notification` with 15–20 s duration.
- On `jwtExpired` or `JsonWebTokenError`, removes `auth`/`isLogout` from localStorage and navigates to `/logout`.
- Distinguishes offline (`navigator.onLine`) from server-unreachable errors.
- Returns a normalized `{ success:false, result:null, message }` object on connection failures.

**Rule for new UI data access:** call `request.*` (or a Redux thunk that does) rather than using axios directly, so auth headers, notifications, and error handling stay consistent. `auth/auth.service.ts` is the exception for auth endpoints.

---

## 7. Contexts (UI state, distinct from Redux)

| Context | Provider location | Used for |
| --- | --- | --- |
| `AppContext` | `IdurarOs.tsx` | nav menu collapse, active app group, app default/open actions |
| `CrudContext` | `DefaultLayout/index.tsx` | side panel, edit box, read box, delete modal, advanced box; actions `panel`, `collapsedBox`, `modal`, `readBox`, `editBox`, `advancedBox` |
| `ErpContext` | `ErpLayout/index.tsx` | ERP-specific panels and delete modal |
| `AdavancedCrudContext` | specialized modules | alternate panel state (misspelling is in the code) |

`useCrudContext()` throws if no provider — components using it must be rendered inside a page using `CrudLayout`/`DefaultLayout`. `CrudModule` satisfies this automatically.

---

## 8. Settings, language, and theme

### 8.1 Money/date display

`frontend/src/settings/useMoney.tsx` and `useDate.tsx` mirror the backend helpers but read from Redux `settings`. They expose `moneyFormatter({amount})`, `amountFormatter`, `currency_symbol`, `currency_position`, `decimal_sep`, `thousand_sep`, `cent_precision`, `zero_format`, and `dateFormat`.

`DataTable` and `DynamicForm` already use these hooks — if you add a currency or date field through `fields`, formatting is automatic.

### 8.2 Language

`useLanguage()` (`frontend/src/locale/useLanguage.ts`) currently **does not use the translation dictionaries**. It lowercases the key, replaces non-alphanumerics with `_`, converts it to Title Case, and writes that fallback into `localStorage.lang`. The actual lookup line in `getLabel()` is commented out:

```js
// if (lang[lowerCaseKey]) return lang[lowerCaseKey];
```

Dictionaries exist (`locale/translation/en_us.ts`, registered only for `en_us` in `translation.ts`) but are effectively dead code; `en_us.ts` is imported by `redux/store.ts` and left unused.

**Practical consequence:** `translate('client_list')` renders "Client List" automatically, but exact copy cannot be changed by editing the dictionary until the lookup is re-enabled. The language setting in MongoDB does not switch dictionaries today. To add real i18n: (a) re-enable the lookup in `useLanguage`, (b) register additional translation files in `translation.ts` and `coreTranslation.ts`/`antdLocale.ts`, (c) wire selection on app boot, and (d) update the backend locale used by PDFs (`backend/src/locale/useLanguage.ts` hardcodes `en_us`).

### 8.3 Theme

`locale/Localization.tsx` sets Ant Design tokens:

```js
theme: { token: { colorPrimary: '#339393', colorLink: '#1640D6', borderRadius: 0 } }
```

Global CSS lives in `style/app.css` and `style/partials/*.css` (`auth`, `core`, `erp`, `customAntd`, `collapseBox`). Branding assets are in `style/images/` (logo, logo-icon, logo-text). See [09-customization-playbook.md](./09-customization-playbook.md).

---

## 9. Page → module → component composition

```mermaid
flowchart LR
  P[pages/Customer/index.tsx<br/>entity + labels + fields] --> M[modules/CrudModule]
  M --> L[layout/CrudLayout → DefaultLayout → CrudContextProvider]
  M --> D[components/DataTable]
  M --> F[components/CreateForm / UpdateForm / ReadItem / DeleteModal / SearchItem]
  F --> DF[forms/DynamicForm]
  D --> DS[utils/dataStructure.tsx]
  D --> R[redux/crud thunks]
  R --> Q[request/request.ts → axios → API]
```

`utils/dataStructure.tsx` converts the same `fields` map into:

- `dataForTable()` → Ant Design columns with renderers for `boolean`, `date`, `currency`, `async`, `color`, `stringWithColor`, `tag`, `selectWithFeedback`, `select`, and defaults.
- `dataForRead()` → label/value pairs for the read panel.

This is why a single `fields` config can drive form, table, and read view.

---

## 10. Worked data flow: creating a customer

1. `CreateForm` renders `<DynamicForm fields={fields}/>` inside an Ant Design `Form`.
2. Submit → `dispatch(crud.create({entity:'client', jsonData: fieldsValue}))`.
3. Thunk sets `create.isLoading`, calls `request.create`, which attaches the token and POSTs `client/create`.
4. Backend generic `create` saves the document and returns the standard envelope.
5. On `isSuccess`, `CreateForm` opens read/collapsed/panel, resets fields, resets the `create` action, and re-dispatches `crud.list` to refresh the table.

Notice the UI orchestration is distributed across components via context actions rather than a single container — when adding a new module, follow this pattern rather than bypassing it.

---

## 11. Frontend change rules and caveats

- Add pages under `src/pages/<Entity>/`, lazy-import them in `router/routes.tsx`, add a nav item in `apps/Navigation/NavigationContainer.tsx`, and add translation keys in both frontend and backend dictionaries.
- Prefer `DynamicForm` + `CrudModule` for simple entities; hand-written forms (see `pages/Invoice/*`) are only needed for multi-step/domain-specific flows.
- Use `useMoney()`/`useDate()` in custom renderers rather than formatting numbers yourself.
- Keep routes grouped in `routes.tsx`; the group keys drive `AppContext.currentApp`.
- `hooks/useFetch.tsx` re-fetches whenever `isLoading` changes and expects `fetchFunction()` to return `{result}` — use it carefully; `request` already returns the full envelope.
- Several `useEffect`s create an `AbortController` but never pass its signal to axios — refreshing a list too fast can race. Recommendation: add real cancellation in request methods.
- No frontend test suite is present in this snapshot. Recommendation: add component tests for `DynamicForm` field mapping and reducer tests for `crud`/`settings` before large UI refactors.
