# 09 — Customization Playbook

Recipes for changing the *look, language, documents, and behaviour* of this single-admin ERP/CRM without breaking its conventions. Each recipe lists the exact files to touch and the verification step.

---

## 1. Branding / white-label checklist

The app is not a configurable white-label platform; branding is spread across settings, CSS, assets, and a few hard-coded strings.

| Area | Files / settings | How |
| --- | --- | --- |
| Company name, address, tax IDs, bank | `Setting` rows in `company_settings` (seed: `backend/src/setup/defaultSettings/companySettings.json`) | Edit via `/settings` → Company Settings; persists to MongoDB. |
| Logo / icon in documents | `company_logo`, `company_icon` settings | Upload via `/settings` → Company Logo; image is uploaded to img402 free API (`POST https://img402.dev/api/free`, 1MB max, PNG/JPEG/GIF/WebP) and the public CDN URL is stored as `settingValue` (e.g. `https://i.img402.dev/<id>.png`). No local disk storage is used; free images ≤1MB are permanent, 1–10MB last 30 days. |
| Logo in SPA | `frontend/src/style/images/logo.svg`, `logo-text.svg`, `logo-icon.svg`, `logo*.png` | Replace assets (keep filenames) or change imports in `Navigation/NavigationContainer.jsx`, auth layout, About page. |
| Primary color / radius | `frontend/src/locale/Localization.jsx` | AntD `ConfigProvider` tokens: `colorPrimary`, `colorLink`, `borderRadius`. |
| Global CSS | `frontend/src/style/app.css` + `style/partials/*.css` | Override utility classes; note some hard-coded hex colors in components. |
| PDF accent color | `backend/src/pdf/Invoice.pug` (and Offer/Quote/Payment) | Replace `#52008c` etc. |
| Customization banners | `IdurarOs.jsx`, `redux/store.js`, `auth/auth.service.js`, `request/request.js`, `HeaderContainer.jsx` | Remove console messages / comments before shipping. |
| Legal / license | root `LICENSE` (AGPL-3.0), `README.md` | `backend/package.json` says "Fair-code License" — reconcile if you redistribute. |

**Verification:** reload SPA, check sidebar/auth logos, open Settings and save a company change, download an invoice PDF, inspect logo and colors.

---

## 2. Change currency and number formatting

1. `/settings` → Currency Settings (backend category `money_format_settings`). Keys: `default_currency_code`, `currency_name`, `currency_symbol`, `currency_position`, `decimal_sep`, `thousand_sep`, `cent_precision`, `zero_format`.
2. Both stores format through their `useMoney` helpers: backend `settings/useMoney.ts` (PDFs) and frontend `settings/useMoney.tsx` (UI). Money math uses `helpers.calculate`, backed by `currency.js`. They read the same keys, so no code change is needed for symbol/separator changes.
3. If you add a currency, update `frontend/src/utils/currencyList.ts` and `backend/src/utils/currencyList.ts` for dropdown options.
4. Never change money math in the UI only: invoice `create.ts`/`update.ts` recompute totals server-side with `helpers.calculate`.

**Gotcha:** `updateBySettingKey` rejects `0`/`false`; use `PATCH /api/setting/updateManySetting` with `{ settings:[{settingKey,settingValue}] }` to set `zero_format: false` or precision `0`. Current `updateManySetting` applies the write but can return 404 because it checks legacy `nMatched`; re-read settings to verify.

---

## 3. Change date format / timezone

- `idurar_app_date_format` (default `DD/MM/YYYY`) is consumed by `useDate` on both sides: AntD `DatePicker`, `DataTable` date columns, `ReadItem`, and PDF templates.
- Timezone (`idurar_app_timezone`) is seeded but not applied by code. Recommendation: normalize stored dates to UTC server-side and format display per setting; add explicit timezone handling in `useDate` if you need it.

---

## 4. Language / copy customization

Current reality (see [04-frontend-development.md](./04-frontend-development.md) §8.2):

- `translate(key)` produces Title Case automatically; dictionaries are disconnected.
- Backend locale helper hardcodes `en_us` for PDF text.

To get exact, editable copy:

1. Uncomment the lookup in `frontend/src/locale/useLanguage.jsx`:

```js
import lang from './translation/translation'; // map of language code → dictionary
const dict = lang['en_us'] || {};
if (dict[lowerCaseKey]) return dict[lowerCaseKey];
```

2. Add keys to `frontend/src/locale/translation/en_us.ts`.
3. Add matching keys to `backend/src/locale/translation/en_us.ts` for PDF/email strings.
4. For a second language: add a translation file, register it in `translation.js`, `coreTranslation.js`, `antdLocale.js`, wire selection in `IdurarOs.jsx`/`ErpApp.jsx` boot, and update `backend/src/locale/useLanguage.ts` to honour `idurar_app_language`.

**Verification:** change a dictionary entry, hard-reload, confirm the exact string appears in both UI and PDF.

---

## 5. Customize invoice/quotes/payment documents

### PDF layout

- Templates: `backend/src/pdf/{Invoice,Offer,Quote,Payment}.pug` (Pug + inline CSS).
- Renderer: `backend/src/controllers/pdfController/index.ts` → `generatePdf(modelName, info, result, callback)`.
- Available template variables: `model`, `settings` (flattened, plus `public_server_file`), `translate`, `dateFormat`, `moneyFormatter`, `moment`.
- Download URL convention: `/download/<entity>/<entity>-<id>.pdf`; format is A4 portrait with 10 mm border.
- PDFs are generated on request and cached on disk under `src/public/download/<entity>/`; the renderer deletes and regenerates each time.

Common edits: add a field from `model` (e.g. `notes`, `company_vat_number`), change table columns, add payment history, adjust footer, change logo size.

After adding a new document type: create `<Model>.pug`, add its lowercase name to `pugFiles`, ensure the model exists, and confirm `/download/<entity>/<entity>-<id>.pdf`.

### Email

- `invoiceController/sendMail.ts` and `paymentController/sendMail.ts` are **stubs** in this snapshot (`"Please Upgrade to Premium Version..."`). To enable: build HTML from `backend/src/emailTemplate/SendEmailTemplate.ts` and send via `resend` using `RESEND_API`, mirroring `createAuthMiddleware/sendMail.ts`.
- Frontend already calls `request.mail({entity, jsonData})` / `useMail({entity}).send(id)`.

### Numbering and prefixes

Counters live in `finance_settings` (`last_invoice_number`, etc.). Invoice create increments via `increaseBySettingKey`; quote form reads `last_quote_number`. Prefix strings (`inv-`, `qot-`, ...) are display-only. To change numbering logic, edit `invoiceController/create.ts` and the corresponding frontend form; consider making increments awaited and atomic.

---

## 6. Customize workflows

| Goal | Where to change |
| --- | --- |
| Add an invoice status | `Invoice.status` enum in schema, Joi schema, frontend status options/colors (`utils/statusTagColor.js`, invoice form), translations, PDF display. |
| Change payment-status rules | `invoiceController/create.ts` and `update.ts`, `paymentController/create.ts`/`update.ts`/`remove.ts` (credit calculations), frontend display. |
| Add a custom field to a form/table | `backend/src/models/appModels/<Entity>.ts` + frontend `pages/<Entity>/config.js` `fields` map. `DynamicForm` and `dataForTable` pick it up automatically. |
| Add a calculated field | Backend controller computes it before save; use `helpers.calculate`; expose in `fields` with `disableForForm`. |
| Add a workflow action (approve, archive) | Custom controller method + route in `appApi.ts` + frontend `DataTable` `extra` menu item (ERP engine) or a new button in `CrudModule`. |
| Change dashboard KPIs | `modules/DashboardModule/*` (currently unrouted); to enable, route `/` to it in `router/routes.jsx`. It uses `request.summary` and antd `Progress`/`Statistic` (no chart library installed). |
| Add recurring billing | `Invoice.recurring` exists but no scheduler. Add a worker/cron outside this single-process app; do not use `setInterval` inside request handlers. |

---

## 7. Feature flags and environment-driven customization

- There is no feature-flag service. `setupConfig.json` contains flags (`idurar_maintenance_mode`, `idurar_load_demo_data`, `idurar_load_default_settings`) but is not loaded at runtime.
- **Practical options:**
  1. Use `Setting` rows with `isPrivate:true` and read them via `loadSettings()` on the backend.
  2. Use `.env.local` keys for deployment-level switches (read them in `server.ts` or the relevant controller). On the backend, `.env` wins duplicate keys because `.env` is loaded first and dotenv does not overwrite; see [11-deployment-operations.md](./11-deployment-operations.md).
  3. Gate frontend UI behind settings loaded into Redux (`selectAppSettings`) — remember UI gating is not authorization.

Example: hide a nav item based on a setting:

```jsx
const appSettings = useSelector(selectAppSettings);
const items = [
  ...(appSettings?.enable_projects ? [projectMenuItem] : []),
  // ...
];
```

Server-side enforcement must mirror the flag in the route or controller.

---

## 8. Deployment-level customization

- `VITE_BACKEND_SERVER` sets the API origin for production/remote builds; `PUBLIC_SERVER_FILE` sets the public file origin used inside backend PDFs; **`VITE_FILE_BASE_URL`** sets frontend `FILE_BASE_URL` for avatars/logos. Keep these pointing at hosts that can actually serve `/api`, `/download`, and `/public`, usually the same host.
- **Image uploads (logo/photo):** company logo and admin profile photo uploads use img402's free API (`POST https://img402.dev/api/free`); the public CDN URL is stored as the setting/photo value instead of writing files to local disk. Downloads and other PDF output still use `backend/src/public/download/<entity>/` locally.
- Non-image local uploads (if any) use `backend/src/public/uploads/<entity>/`. If you run multiple instances, use shared storage (the unused `DoSingleStorage.ts` shows a DigitalOcean Spaces/S3 pattern) or sticky volumes.
- For scheduled work or email queues, add a separate process; this app has no queue, worker, or event bus.

See [11-deployment-operations.md](./11-deployment-operations.md).

---

## 9. Change impact matrix

| Change | Backend files | Frontend files | Docs to update |
| --- | --- | --- | --- |
| Rebrand SPA | — | `style/images/*`, `Localization.jsx`, `style/partials/*`, components with hex colors | `09` |
| Company details | default settings JSON (fresh installs) | Settings pages/forms | `06` |
| PDF template | `pdf/*.pug`, `pdfController/index.ts` | download URL consumers | `09` |
| Language | `locale/*`, `settings/useLanguage.ts` | `locale/*`, `useLanguage.jsx`, app boot | `04`, `05`, `09` |
| New entity | `models/appModels/*`, optional custom controller | `pages/*`, `router/routes.jsx`, navigation | `03`, `06`, `08` |
| New field type | — | `forms/DynamicForm`, `utils/dataStructure.jsx` | `05` |
| Role/team support | `Admin`, auth middleware, all routers | `routes.jsx`, navigation, admin pages | `01`, `07` |

---

## 10. Customization verification checklist

- [ ] Fresh install path still works (`npm install` in both packages, setup on a clean DB).
- [ ] Login, settings load, list/create/edit/delete, PDF download, and search all work after the change.
- [ ] Settings changes survive reload and appear in PDFs.
- [ ] No hard-coded demo credentials, secrets, or placeholder backend URLs remain.
- [ ] Documentation updated in the same commit.
