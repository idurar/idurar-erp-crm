# 05 — Frontend Component & UI Playbook

Practical catalog of the UI building blocks and the fastest safe ways to assemble or customize screens. See [04-frontend-development.md](./04-frontend-development.md) for state/routing internals. Frontend examples use `.ts`/`.tsx` paths; component props are plain typed interfaces while React/AntD/DOM boundaries use explicit `any`.

---

## 1. Two UI engines

| | Generic CRUD engine | ERP document engine |
| --- | --- | --- |
| Entry | `modules/CrudModule/CrudModule.tsx` | `modules/ErpPanelModule/*` + `modules/<Entity>Module/*` |
| Redux slice | `crud` | `erp` |
| Context | `crudContext` (from `DefaultLayout`) | `erpContext` (from `ErpLayout`) |
| Pages | one route per entity (`/customer`) | separate `/create`, `/read/:id`, `/update/:id` routes |
| Best for | clients, lookup lists, settings-like data | invoices, quotes, payments: line items, totals, PDF, mail |
| Example | `pages/Customer/index.tsx` | `pages/Invoice/*`, `pages/Payment/*`, `modules/QuoteModule/*` |

Choose the generic engine unless you need line items, document totals, PDF, or custom multi-step flow.

---

## 2. Generic CRUD engine anatomy

```mermaid
flowchart TD
  P[pages/Entity/index.tsx<br/>entity + fields + labels] --> CM[CrudModule]
  CM --> CL[CrudLayout / DefaultLayout<br/>provides CrudContext]
  CM --> SP[SidePanel + CollapseBox]
  CM --> DT[DataTable]
  CM --> SF[SearchItem]
  CM --> CF[CreateForm + DynamicForm]
  CM --> UF[UpdateForm + DynamicForm]
  CM --> RI[ReadItem]
  CM --> DM[DeleteModal]
  DT --> TH[crud thunks → request → API]
  SF --> TH
  CF --> TH
  UF --> TH
  DM --> TH
```

What each piece does:

| Component | Responsibility | Key props/conventions |
| --- | --- | --- |
| `CrudModule` | Orchestrator; dispatches `crud.resetState()` on mount | `{ config, createForm, updateForm, withUpload=false }` |
| `CrudLayout` | Wraps in `DefaultLayout` (which mounts `CrudContextProvider`) | `fixHeaderPanel`, `sidePanelTopContent`, `sidePanelBottomContent`, children |
| `DataTable` | AntD `PageHeader` + search input + refresh + Add button + `Table`; action dropdown (`read`, `edit`, `delete`, `updatePassword`) | `config.{entity, fields, dataTableColumns, DATATABLE_TITLE, searchConfig}`; `extra` for custom actions |
| `SidePanel` / `CollapseBox` | Right drawer (width 450); swaps add form vs read/update view | `config.PANEL_TITLE` |
| `CreateForm` | Submits `crud.create`; unwraps `file[0].originFileObj` when `withUpload`; resets form and refetches list on success | `formElements`, `withUpload` |
| `UpdateForm` | Normalizes date fields via dayjs; `crud.update`; same success side effects | `formElements`, `withUpload` |
| `ReadItem` | Renders key/value list from `dataForRead(fields)`; formats dates | `config.fields` or `config.readColumns` |
| `SearchItem` | Debounced (500 ms) `crud.search`; selecting result opens read panel | `config.searchConfig` |
| `DeleteModal` | Confirms and dispatches `crud.delete`; refetches list | `config.deleteModalLabels`, `deleteMessage` |

Opening `readBox`/`editBox`/`advancedBox` closes the others (see `context/crud/reducer.tsx`).

---

## 3. The `config` object reference

Keys consumed by the generic engine (all optional except `entity`):

| Key | Used by | Meaning |
| --- | --- | --- |
| `entity` | all | Backend route token, e.g. `client` (frontend page may be named `Customer`) |
| `fields` | `DynamicForm`, `DataTable`, `ReadItem`, `SearchItem` | Map of field name → field definition; auto-generates form/table/read |
| `dataTableColumns` | `DataTable` | Explicit AntD columns; used only when `fields` is absent |
| `readColumns` | `ReadItem` | Explicit read-view columns; used only when `fields` is absent |
| `searchConfig` | `SearchItem`, `DataTable` search box | `{ displayLabels: ['name'], searchFields: 'name', outputValue:'_id' }` |
| `deleteModalLabels` | `DeleteModal`, `CrudModule` side panel | Field names joined to identify the record; supports dotted paths |
| `PANEL_TITLE`, `DATATABLE_TITLE`, `ADD_NEW_ENTITY`, `ENTITY_NAME` | UI labels | Usually `translate(...)` |
| `withUpload` (prop, not config) | `CrudModule` | Enables multipart create/update with a `file` field |

---

## 4. `DynamicForm` field types

`forms/DynamicForm/index.tsx` maps `field.type` to an Ant Design control. Each field definition may include `label`, `required`, `defaultValue`, `options`, `color`, `maxLength`, `dataIndex`, `disableForForm`, `disableForUpdate`, `disableForTable`, `renderAsTag`, `feedback`, `hasFeedback`, and async-select props.

### 4.1 Simple controls

| `type` | Rendered control | Notes |
| --- | --- | --- |
| `string` (default) | `Input` | Unknown types fall back here. |
| `url`, `website` | `Input` with `http://` addon | Validation rule `type:'url'`. |
| `textarea` | `Input.TextArea` (4 rows) | |
| `email` | `Input` with email placeholder | Validation rule `type:'email'`. |
| `number` | `InputNumber` | Validation rule `type:'number'`. |
| `phone` | `Input` with phone placeholder | String rule; use `validatePhoneNumber` for explicit checks. |
| `boolean` | `Switch` | `valuePropName:'checked'`. |
| `date` | `DatePicker` | Uses `useDate().dateFormat`; dayjs values serialize to ISO strings on update. |
| `currency` | `InputNumber` with symbol before/after | Uses `useMoney()` settings; `min=0`. |

### 4.2 Specialized form items

| `type` | Rendered control | Required extra props |
| --- | --- | --- |
| `select` | searchable `Select` | `options: [{value,label}]` |
| `selectWithTranslation` | `Select` with tags, labels translated | `options` |
| `selectWithFeedback` | `Select` that sets form-level feedback | `options`, `hasFeedback` or `feedback` on another field |
| `color` | `Select` with colored tags, filter/sort | `options: [{value,label,color}]` |
| `tag` | `Select` with tags | `options` |
| `array` | multi-select | `options` |
| `country` | searchable `Select` from `utils/countryList` | — |
| `search` | `AutoCompleteAsync` (debounced server search) | `entity`, `displayLabels`, `searchFields`, optional `outputValue`, `withRedirect`, `urlToRedirect`, `redirectLabel` |
| `async` | `SelectAsync` (loads full list) | `entity`, `displayLabels`, optional `outputValue`, `loadDefault`, redirect props |

### 4.3 Table generation from the same `fields`

`utils/dataStructure.tsx → dataForTable({ fields, translate, moneyFormatter, dateFormat })` supplies renderers for: `boolean` (Switch), `date` (Tag with `dateFormat`), `currency` (right-aligned `moneyFormatter`), `async` (Tag), `color`, `stringWithColor`, `tag`, `selectWithFeedback`, `select`, `selectWithTranslation`, `array`, `country`, plus a default. Supports `field.dataIndex` arrays for nested values (e.g. `['client','name']`) and `field.disableForTable`.

`dataForRead()` produces `{ title, dataIndex, isDate }`; `ReadItem` resolves dotted paths with `valueByString`.

---

## 5. Recipe: add a simple CRUD page (generic engine)

Example entity: `Project` (backend model `Project.ts`, entity `project`).

1. **Backend:** add the model with `removed`, `enabled`, `name`, `createdBy`, `created`, `updated`; restart (see [08-extend-entity-playbook.md](./08-extend-entity-playbook.md)).
2. **`frontend/src/pages/Project/config.ts`**:

```js
export const fields = {
  name: { type: 'string', required: true },
  description: { type: 'textarea' },
  enabled: { type: 'boolean' },
  created: { type: 'date', disableForForm: true },
};
```

3. **`frontend/src/pages/Project/index.tsx`**:

```jsx
import CrudModule from '@/modules/CrudModule/CrudModule';
import DynamicForm from '@/forms/DynamicForm';
import { fields } from './config';
import useLanguage from '@/locale/useLanguage';

export default function Project() {
  const translate = useLanguage();
  const entity = 'project';
  const searchConfig = { displayLabels: ['name'], searchFields: 'name' };
  const deleteModalLabels = ['name'];
  const config = {
    entity, fields, searchConfig, deleteModalLabels,
    PANEL_TITLE: translate('project'),
    DATATABLE_TITLE: translate('project_list'),
    ADD_NEW_ENTITY: translate('add_new_project'),
    ENTITY_NAME: translate('project'),
  };
  return (
    <CrudModule
      createForm={<DynamicForm fields={fields} />}
      updateForm={<DynamicForm fields={fields} isUpdateForm />}
      config={config}
    />
  );
}
```

4. **Route:** add a lazy import and a `default` group entry `/project` in `router/routes.tsx`.
5. **Navigation:** add a menu item in `apps/Navigation/NavigationContainer.tsx` with an AntD icon and translated label.
6. **Verify:** list loads, create/edit/delete work, search by `name` works, and the PDF/download URLs (if any) resolve.

For uploads, add a `file` field and pass `withUpload` to `CrudModule`; `CreateForm`/`UpdateForm` unwrap the AntD upload file automatically. The backend route must include the matching `singleStorageUpload` middleware.

---

## 6. Recipe: add an ERP document page

Use this when the entity needs line items, totals, PDF, or payments.

1. `pages/<Entity>/index.tsx` → `<EntityDataTableModule config={config}/>` with `entity`, `searchConfig.entity` (which entity to search for the client selector), `deleteModalLabels`, explicit `dataTableColumns`, and labels.
2. `modules/<Entity>Module/` wrappers, each with `ErpLayout`:
   - `<Entity>DataTableModule` → `<ErpPanel config={config} extra={[...]} />`
   - `Create<Entity>Module` → `<CreateItem config={config} CreateForm={<Entity>Form} />`
   - `Read<Entity>Module` / `Update<Entity>Module` → dispatch `erp.read({entity,id})` from `useParams().id`, gate on `selectReadItem`, then render `ErpPanelModule/ReadItem` or `<UpdateItem config={config} UpdateForm={...}/>`
   - `Forms/<Entity>Form.tsx` → `Form.List name="items"` with `ErpPanelModule/ItemRow`, `AutoCompleteAsync` for client, `useMoney()` / `useDate()`, and numbering from finance settings.
3. Routes: `/<entity>`, `/<entity>/create`, `/<entity>/read/:id`, `/<entity>/update/:id`.
4. Optional integrations already supported by the shell:
   - PDF: `${DOWNLOAD_BASE_URL}${entity}/${entity}-${record._id}.pdf` (the backend needs the model + Pug template).
   - Mail: `useMail({entity}).send(id)` (backend mail handler must be implemented; current ones are stubs).
   - Quote conversion: `ErpPanelModule/ReadItem.tsx` conditions on `entity === 'quote'`.
   - Record payment: invoice-only flow in `pages/Invoice/InvoiceRecordPayment.tsx`.

---

## 7. Async selectors and money/date helpers

| Helper | Location | Use |
| --- | --- | --- |
| `AutoCompleteAsync` | `components/AutoCompleteAsync` | Debounced `request.search`; optional synthetic "create new" option that navigates to a URL |
| `SelectAsync` | `components/SelectAsync` | Loads all rows via `request.list` and displays colored tags |
| `MultiStepSelectAsync` | `components/MultiStepSelectAsync` | Chained selects |
| `useMoney()` | `settings/useMoney.tsx` | `moneyFormatter({amount})`, `amountFormatter`, symbol placement from settings |
| `useDate()` | `settings/useDate.tsx` | `dateFormat` from `app_settings.idurar_app_date_format` (default `DD/MM/YYYY`) |
| `calculate` | `utils/calculate.ts` | `add/sub/multiply/divide` via `currency.js` |
| `statusTagColor`, `tagColor`, `color` | `utils/*` | Status and tag colors |

`MoneyInputFormItem` wraps `InputNumber` with the configured symbol and precision; prefer it over raw numeric inputs for money fields.

---

## 8. Settings screens and deep links

`pages/Settings/Settings.tsx` builds a tabbed UI (`TabsContent`) with five tabs:

| Tab key | Page | Category |
| --- | --- | --- |
| `general_settings` | `GeneralSettings.tsx` | `app_settings` |
| `company_settings` | `CompanySettings.tsx` | `company_settings` |
| `company_logo` | `CompanyLogoSettings.tsx` | `company_settings` (image upload) |
| `currency_settings` | `MoneyFormatSettings.tsx` | `money_format_settings` |
| `finance_settings` | `FinanceSettings.tsx` | `finance_settings` |

Each page passes `entity: 'setting'` and a `settingsCategory` to a module in `modules/SettingModule/`. `UpdateSettingForm` hydrates from Redux settings and submits either multipart upload (`settingsAction.upload`) or a bulk list (`settingsAction.updateMany`) whose `Form.Item name` values are the backend `settingKey`s.

Deep link: `/settings/edit/:settingsKey` sets `TabsContent.defaultActiveKey`; `Settings.tsx` reads `useParams().settingsKey`, matching the route.

To add a settings tab: create the page + module + form, add it to the `content` array, add default key/value JSON in `backend/src/setup/defaultSettings/`, and update [06-data-model-and-settings.md](./06-data-model-and-settings.md).

---

## 9. Theme, CSS, branding

- Ant Design tokens: `locale/Localization.tsx` sets `colorPrimary:'#339393'`, `colorLink:'#1640D6'`, `borderRadius:0`. Change there for a global re-theme.
- Global CSS: `style/app.css` imports `partials/rest.css`, `customAntd.css`, `layout.css`, `core.css`, `auth.css`, `navigation.css`, `header.css`, `sidePanel.css`, `collapseBox.css`, `erp.css`.
- Utility classes: `whiteBox`, `shadow`, `layoutPadding`, `pad5…pad40`, `space10/20/30`, `line`, `left/right`, `alignLeft/alignRight`, `strong`, `w-full`, `capitalize`.
- Logo assets: `style/images/logo*.{svg,png}`, `logo-icon.svg`, `logo-text.svg`; imported as modules in `NavigationContainer.tsx`, auth layout, About page.
- Hard-coded colors remain in a few components and in `Invoice.pug` (`#52008c`). Search for hex codes when rebranding PDFs.
- There is no theme switcher; a dormant `[data-theme='dark']` rule exists in `customAntd.css`.

---

## 10. Copy and translation work

1. Call `translate('your_key')` in UI — it renders "Your Key" out of the box.
2. If exact wording matters, add `"your_key": "Exact copy"` to `frontend/src/locale/translation/en_us.ts` and re-enable the lookup in `useLanguage.tsx` (currently commented out).
3. Add the same key to `backend/src/locale/translation/en_us.ts` if it appears in a Pug PDF or email template.
4. Remember the backend locale helper hardcodes `en_us`, so additional languages need coordinated changes in both packages.

---

## 11. UI change checklist

- [ ] Chosen the right engine (generic vs ERP document).
- [ ] `entity` string matches the backend route exactly.
- [ ] `fields` keys match API field names; dotted `dataIndex` used for nested fields.
- [ ] Required labels added through `translate()`; exact copy added to dictionaries if needed.
- [ ] Route added to `router/routes.tsx` and nav item added to `NavigationContainer.tsx`.
- [ ] Money/date rendered via `useMoney()`/`useDate()`.
- [ ] Settings keys added to backend defaults and consumed through selectors.
- [ ] Verified list/search/create/edit/delete and reload persistence.
- [ ] Fixed the known `routes.tsx` undefined-component issue before testing (see `12`).
