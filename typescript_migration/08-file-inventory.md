# 08 — File-by-File Conversion Inventory

Ordering is deliberate: machinery before consumers. Do not reorder across phases. Within a row, convert alphabetically unless a note says otherwise.

Extension rules: backend `.js` → `.ts`; frontend logic `.js` → `.ts`, JSX-containing `.jsx` → `.tsx`, non-JSX `.jsx` hooks/providers-with-JSX handled per note.

Typing scope: for every file, apply the golden rules in [`README.md`](./README.md). Type our own functions/objects/props; use explicit `any` for Express `req`/`res`, Mongoose models/query results, React/DOM objects, AntD components, axios/Joi/multer/glob objects, and Node/Vite natives. The order below is about *which* files to convert, not about how deeply to type them.

---

## 1. Backend (`backend/src/`) — 115 `.js` files

### B1 — Convention engines (edit in place first; **no extension change in this phase**)

| File | Action |
| --- | --- |
| `src/server.js` | Rework model glob to `__dirname`-relative, `.js`+`.ts`, dedupe, prefer `.ts`; preserve registration order |
| `src/models/utils/index.js` | Same glob rework; declare `const controllerName`; scope glob to `appModels`/`coreModels`; keep exports |
| `src/controllers/appControllers/index.js` | `__dirname`-relative controller dir discovery; keep computed CJS `require`; keep object export |
| `src/routes/appRoutes/appApi.js` | Keep route generation; prepare for `ControllerMethods` typing in B4 |
| `src/locale/useLanguage.js` | Resolve dynamic locale `require` against `__dirname` |
| **new** `src/registerAliases.ts` | Alias bootstrap: `src` in dev, `dist` when `IDURAR_BUILD=dist` |
| **new** `src/types/common.ts` | `ApiEnvelope`, `Pagination`, `EntityDescriptor`, `ControllerMethods` |
| **new** `scripts/copy-assets.mjs` | Asset copy for build |

### B2 — Types + leaf modules (16 conversions)

| Directory | Files |
| --- | --- |
| `src/` | `helpers.js` |
| `src/utils/` | `currency.js`, `currencyList.js`, `countryList.js`, `is-path-inside.js` |
| `src/settings/` | `index.js`, `useMoney.js`, `useDate.js`, `useAppSettings.js` |
| `src/locale/` | `languages.js`, `useLanguage.js`, `translation/en_us.js` |
| `src/handlers/` | `errorHandlers.js`, `downloadHandler/downloadPdf.js` |
| `src/emailTemplate/` | `SendEmailTemplate.js`, `emailVerfication.js` |

Also finalize `src/types/express.d.ts` and `src/types/globals.d.ts`.

### B3 — Mongoose models (13 conversions)

| Directory | Files |
| --- | --- |
| `src/models/coreModels/` | `Admin.js`, `AdminPassword.js`, `Setting.js`, `Upload.js` |
| `src/models/appModels/` | `Client.js`, `PaymentMode.js`, `Taxes.js`, `ProductCategory.js`, `Product.js`, `InventoryStock.js`, `Payment.js`, `Invoice.js` |
| `src/models/utils/` | `index.ts` (finalize types after B1 rework) |

`Invoice.js`, `Product.js`, `InventoryStock.js`, `ProductCategory.js` are working-tree changes — convert current contents.

### B4 — CRUD factory, middleware, routers (56 conversions)

| Directory | Files |
| --- | --- |
| `src/controllers/middlewaresControllers/createCRUDController/` | `create.js`, `read.js`, `update.js`, `remove.js`, `search.js`, `filter.js`, `summary.js`, `listAll.js`, `paginatedList.js`, `index.js` |
| `src/controllers/middlewaresControllers/createAuthMiddleware/` | `authUser.js`, `checkAndCorrectURL.js`, `forgetPassword.js`, `index.js`, `isValidAuthToken.js`, `login.js`, `logout.js`, `resetPassword.js`, `sendMail.js` |
| `src/controllers/middlewaresControllers/createUserController/` | `index.js`, `read.js`, `updatePassword.js`, `updateProfile.js`, `updateProfilePassword.js` |
| `src/middlewares/settings/` | `index.js`, `listAllSettings.js`, `listBySettingKey.js`, `readBySettingKey.js`, `increaseBySettingKey.js`, `updateBySettingKey.js`, `loadSettings.js` |
| `src/middlewares/inventory/` | `generateUniqueNumber.js`, `index.js` |
| `src/middlewares/uploadMiddleware/` | `index.js`, `singleStorageUpload.js`, `LocalSingleStorage.js`, `DoSingleStorage.js`, `img402Upload.js`, `utils/LocalfileFilter.js`, `utils/fileFilterMiddleware.js` |
| `src/middlewares/` | `serverData.js` |
| `src/config/` | `database.js` |
| `src/controllers/coreControllers/` | `setup.js`, `adminAuth/index.js`, `adminController/index.js`, `settingController/index.js`, `settingController/listAll.js`, `settingController/listBySettingKey.js`, `settingController/readBySettingKey.js`, `settingController/updateBySettingKey.js`, `settingController/updateManySetting.js` |
| `src/routes/` | `appRoutes/appApi.js`, `coreRoutes/coreApi.js`, `coreRoutes/coreAuth.js`, `coreRoutes/coreDownloadRouter.js`, `coreRoutes/corePublicRouter.js` |

### B5 — Custom controllers, PDF, setup, entry (30 conversions)

| Directory | Files |
| --- | --- |
| `src/controllers/appControllers/` | `index.js` |
| `.../clientController/` | `index.js`, `summary.js` |
| `.../inventoryStockController/` | `index.js` *(untracked)* |
| `.../productCategoryController/` | `index.js` *(untracked)* |
| `.../productController/` | `index.js`, `summary.js` *(untracked)* |
| `.../paymentModeController/` | `index.js` |
| `.../taxesController/` | `index.js` |
| `.../paymentController/` | `index.js`, `create.js`, `update.js`, `remove.js`, `summary.js`, `sendMail.js` |
| `.../invoiceController/` | `index.js`, `create.js` *(modified)*, `update.js` *(modified)*, `paginatedList.js`, `read.js`, `remove.js`, `schemaValidate.js`, `sendMail.js`, `summary.js` |
| `src/controllers/pdfController/` | `index.js` |
| `src/setup/` | `installer.js`, `setup.js`, `reset.js` |
| `src/` | `app.js`, `server.js` (extension change here, not in B1) |
| **outside `src/`** | `test-chrome.js` (convert or delete after confirming it is dead scratch code) |

Do not convert: `src/pdf/*.pug` (4 templates), `src/setup/*.json` (8), `src/public/**` (runtime artifacts).

### B6 — Strictness + docs

`tsconfig.json`, `tsconfig.build.json`, `package.json`, `jsconfig.json` (remove), `.gitignore` (already updated in Phase 0), `CLAUDE.md`, `README.md`, `doc/01`, `doc/02`, `doc/03`, `doc/07`, `doc/08`.

---

## 2. Frontend (`frontend/src/`) — 235 `.js`/`.jsx` source files

### F1 — Config, env, request (8 conversions + 3 new declarations)

| Directory | Files |
| --- | --- |
| `src/config/` | `serverApiConfig.js` → `.ts` |
| `src/request/` | `checkImage.js`, `codeMessage.js`, `errorHandler.js`, `index.js`, `request.js`, `successHandler.js` → `.ts` |
| `src/auth/` | `auth.service.js`, `index.js` → `.ts` |
| **new** `src/types/` | `env.d.ts`, `api.d.ts`, `components.d.ts` |

### F2 — Redux + context (52 conversions + 1 new hook file)

`src/redux/` — all 28 `.js` → `.ts`:

- Root: `rootReducer.js`, `store.js`, `storePersist.js`
- `adavancedCrud/`: `actions.js`, `index.js`, `reducer.js`, `selectors.js`, `types.js`
- `auth/`: `actions.js`, `index.js`, `reducer.js`, `selectors.js`, `types.js`
- `crud/`: `actions.js`, `index.js`, `reducer.js`, `selectors.js`, `types.js`
- `erp/`: `actions.js`, `index.js`, `reducer.js`, `selectors.js`, `types.js`
- `settings/`: `actions.js`, `index.js`, `reducer.js`, `selectors.js`, `types.js`
- **new** `hooks.ts` (`useAppDispatch`, `useAppSelector`)

`src/context/` — 24 `.jsx`, rename each group's `index.jsx` → `index.tsx` (contains `<Provider>`), remaining files → `.ts`:

- `adavancedCrud/`: `actions.jsx`, `index.jsx`, `reducer.jsx`, `selectors.jsx`, `types.jsx`
- `appContext/`: `actions.jsx`, `index.jsx`, `reducer.jsx`, `types.jsx`
- `crud/`: `actions.jsx`, `index.jsx`, `reducer.jsx`, `selectors.jsx`, `types.jsx`
- `erp/`: `actions.jsx`, `index.jsx`, `reducer.jsx`, `selectors.jsx`, `types.jsx`
- `profileContext/`: `actions.jsx`, `index.jsx`, `reducer.jsx`, `selectors.jsx`, `types.jsx`

### F3 — Utils, settings, locale, hooks (27 conversions)

| Directory | Files | Target |
| --- | --- | --- |
| `src/utils/` | `calculate.js`, `color.js`, `countryList.js`, `currencyList.js`, `helpers.js`, `isBrowser.js`, `statusTagColor.js`, `tagColor.js`, `valueType.js` | `.ts` |
| `src/utils/` | `dataStructure.jsx` | `.tsx` (contains JSX renderers) |
| `src/settings/` | `index.jsx`, `useMoney.jsx`, `useDate.jsx` | `.ts` (hooks, no JSX) |
| `src/locale/` | `antdLocale.js`, `coreTranslation.js`, `useLanguage.jsx`, `translation/en_us.js`, `translation/otherTranslation.js`, `translation/translation.js` | `.ts` |
| `src/locale/` | `Localization.jsx` | `.tsx` (ConfigProvider) |
| `src/hooks/` | `useDebounce.jsx`, `useFetch.jsx`, `useMail.jsx`, `useNetwork.jsx`, `useOnFetch.jsx`, `useResponsive.jsx`, `useTimeoutFn.jsx` | `.ts` |

`en_us.js` is modified in the working tree — convert current content.

### F4 — Components, layout, forms (50 conversions)

`src/components/` — 24 files:

- `.jsx` → `.tsx`: `AutoCompleteAsync/index.jsx`, `CollapseBox/index.jsx`, `CreateForm/index.jsx`, `CrudModal/index.jsx`, `DataTable/DataTable.jsx`, `DeleteModal/index.jsx`, `IconMenu/index.jsx`, `Loading/index.jsx`, `MoneyInputFormItem/index.jsx`, `MultiStepSelectAsync/index.jsx`, `NotFound/index.jsx`, `Notification/index.jsx`, `PageLoader/index.jsx`, `ReadItem/index.jsx`, `SearchItem/index.jsx`, `SelectAsync/index.jsx`, `SelectTag/index.jsx`, `SidePanel/index.jsx`, `TabsContent/TabsContent.jsx`, `Tag/index.jsx`, `UpdateForm/index.jsx`, `Visibility/index.jsx`
- `.js` → `.ts`: `outsideClick.js/index.js`, `outsideClick.js/demo.js` (**do not rename the directory**)

`src/layout/` — 9 `.jsx` → `.tsx`: `index.jsx`, `AuthLayout/index.jsx`, `CrudLayout/index.jsx`, `DashboardLayout/index.jsx`, `DefaultLayout/index.jsx`, `ErpLayout/index.jsx`, `Footer/index.jsx`, `ProfileLayout/index.jsx`, `SettingsLayout/index.jsx`

`src/forms/` — 17 `.jsx` → `.tsx`: `AdminForm.jsx`, `AdvancedSettingsForm.jsx`, `CurrencyForm.jsx`, `CustomerForm.jsx`, `EmployeeForm.jsx`, `ForgetPasswordForm.jsx`, `InventoryForm.jsx`, `LeadForm.jsx`, `LoginForm.jsx`, `OrderForm.jsx`, `PaymentForm.jsx`, `PaymentModeForm.jsx`, `RegisterForm.jsx`, `ResetPasswordForm.jsx`, `TaxForm.jsx`, `UpdateEmail.jsx`, `DynamicForm/index.jsx`

### F5 — Modules, pages, app shell, router (97 conversions + `index.html`)

`src/modules/` — 55 `.jsx` → `.tsx`:

| Group | Files |
| --- | --- |
| `AuthModule/` | `SideContent.jsx`, `index.jsx` |
| `CrudModule/` | `CrudModule.jsx` |
| `DashboardModule/` | `index.jsx`, `components/CustomerPreviewCard.jsx`, `components/PreviewCard.jsx`, `components/SummaryCard.jsx`, `components/RecentTable/index.jsx` |
| `ErpPanelModule/` | `CreateItem.jsx`, `DataTable.jsx`, `DeleteItem.jsx`, `ItemRow.jsx` *(modified)*, `ReadItem.jsx`, `SearchItem.jsx`, `UpdateItem.jsx`, `index.jsx` |
| `InvoiceModule/` | `CreateInvoiceModule/index.jsx`, `Forms/InvoiceForm.jsx`, `InvoiceDataTableModule/index.jsx`, `ReadInvoiceModule/index.jsx`, `RecordPaymentModule/index.jsx`, `RecordPaymentModule/components/Payment.jsx`, `RecordPaymentModule/components/RecordPayment.jsx`, `UpdateInvoiceModule/index.jsx` |
| `PaymentModule/` | `PaymentDataTableModule/index.jsx`, `ReadPaymentModule/index.jsx`, `ReadPaymentModule/components/ReadItem.jsx`, `UpdatePaymentModule/index.jsx`, `UpdatePaymentModule/components/Payment.jsx`, `UpdatePaymentModule/components/UpdatePayment.jsx` |
| `ProfileModule/` | `index.jsx`, `components/AdminInfo.jsx`, `components/PasswordModal.jsx`, `components/Profile.jsx`, `components/ProfileAdminForm.jsx`, `components/UpdateAdmin.jsx`, `components/UploadImg.jsx` |
| `QuoteModule/` | `CreateQuoteModule/index.jsx`, `Forms/QuoteForm.jsx`, `QuoteDataTableModule/index.jsx`, `ReadQuoteModule/index.jsx`, `UpdateQuoteModule/index.jsx` |
| `SettingModule/` | `CompanyLogoSettingsModule/index.jsx`, `CompanyLogoSettingsModule/forms/AppSettingForm.jsx`, `CompanySettingsModule/index.jsx`, `CompanySettingsModule/SettingsForm.jsx`, `FinanceSettingsModule/index.jsx`, `FinanceSettingsModule/SettingsForm.jsx`, `GeneralSettingsModule/index.jsx`, `GeneralSettingsModule/forms/GeneralSettingForm.jsx`, `MoneyFormatSettingsModule/index.jsx`, `MoneyFormatSettingsModule/SettingsForm.jsx`, `components/SetingsSection.jsx`, `components/UpdateSettingForm.jsx`, `components/UpdateSettingModule.jsx` |

`src/pages/` — 32 files:

- `.js` → `.ts`: `Customer/config.js`, `Product/config.js` *(untracked)*, `ProductCategory/config.js` *(untracked)*, `InventoryStock/config.js` *(untracked)*
- `.jsx` → `.tsx`: `About.jsx`, `ForgetPassword.jsx`, `Login.jsx`, `Logout.jsx`, `NotFound.jsx`, `Profile.jsx`, `ResetPassword.jsx`, `Setup.jsx`, `Customer/index.jsx`, `Product/index.jsx` *(untracked)*, `ProductCategory/index.jsx` *(untracked)*, `InventoryStock/index.jsx` *(untracked)*, `Invoice/index.jsx`, `Invoice/InvoiceCreate.jsx`, `Invoice/InvoiceRead.jsx`, `Invoice/InvoiceRecordPayment.jsx`, `Invoice/InvoiceUpdate.jsx`, `Payment/index.jsx`, `Payment/PaymentRead.jsx`, `Payment/PaymentUpdate.jsx`, `PaymentMode/index.jsx`, `Taxes/index.jsx`, `Settings/index.jsx`, `Settings/CompanyLogoSettings.jsx`, `Settings/CompanySettings.jsx`, `Settings/FinanceSettings.jsx`, `Settings/GeneralSettings.jsx`, `Settings/MoneyFormatSettings.jsx`

`src/router/` — 3 `.jsx` → `.tsx`: `routes.jsx` *(modified)*, `AuthRouter.jsx`, `AppRouter.jsx`

`src/apps/` — 5 `.jsx` → `.tsx`: `ErpApp.jsx`, `Header/HeaderContainer.jsx`, `Header/UpgradeButton.jsx`, `Navigation/NavigationContainer.jsx` *(modified)*, `IdurarOs.jsx`

`src/` root — `main.jsx` → `main.tsx`, `RootApp.jsx` → `RootApp.tsx`; update `frontend/index.html` script src in the same commit.

### F6 — Strictness + cleanup

`tsconfig.json`, `.eslintrc.cjs`, `package.json`, `jsconfig.json` (remove), `README.md`, `CLAUDE.md`, `doc/04`, `doc/05`, `doc/08`.

Leave untouched: `src/style/**` (30 assets), `rollup.config.js` (legacy, remove in a separate cleanup), `.env`/`temp.env` (no content change), `.prettierrc`.

---

## 3. Counts reconciliation

| Bucket | Files | Phase |
| --- | ---: | --- |
| Backend B1 engines (edited in place, counted in later phases) | 5 (+3 new) | B1 |
| Backend leaf modules | 16 | B2 |
| Backend models | 13 | B3 |
| Backend CRUD/auth/user middleware + routers | 56 | B4 |
| Backend custom controllers + PDF/setup/entry | 30 | B5 |
| **Backend total converted** | **115** | B2–B5 (5 of these also edited in B1) |
| Frontend F1 | 9 (+3 new) | F1 |
| Frontend F2 | 52 (+1 new) | F2 |
| Frontend F3 | 27 | F3 |
| Frontend F4 | 50 | F4 |
| Frontend F5 | 97 | F5 |
| **Frontend total converted** | **235** | F1–F5 |

Plus, outside `src/`: backend `test-chrome.js` and `.eslintrc.js`, frontend `.eslintrc.js` (→ `.cjs`), `vite.config.js` (→ `.ts`), `rollup.config.js` (leave), and the two `jsconfig.json` files (remove/replace).

Before starting each phase, verify the inventory against the tree:

```bash
find backend/src -name '*.js' | sort
find frontend/src \( -name '*.js' -o -name '*.jsx' \) | sort
```

If a file is missing from this inventory, add it to backend B2 (or B4 if it is a controller/middleware) or to frontend F3 (or F4 if it contains JSX).
