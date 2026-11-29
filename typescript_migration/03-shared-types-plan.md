# 03 — Shared Types Plan

## 1. Verdict

**Yes, add a shared types folder** — but make it **type-only declarations**, not a runtime package.

```text
shared/
  types/
    README.md
    index.d.ts          # barrel re-export
    api.d.ts            # response envelope, pagination, query params
    entities.d.ts       # business + core entity shapes
    enums.d.ts          # literal unions derived from source schemas
    settings.d.ts       # setting groups, keys, values, money/date format
    auth.d.ts           # admin/token/session shapes
    forms.d.ts          # FieldConfig used by DynamicForm and page configs
    navigation.d.ts     # route definitions, entity config, table config
```

Consumed from both packages via path aliases:

- `backend/tsconfig.json`: `"@shared/*": ["../shared/types/*"]`
- `frontend/tsconfig.json`: `"@shared/*": ["../shared/types/*"]`

Usage rule (enforced by review and a grep check in CI):

Correct form (one import per declaration file):

```ts
import type { ApiResponse } from '@shared/api';
import type { Invoice } from '@shared/entities';
```

Incorrect — a value import would emit a runtime require:

```ts
import { ApiResponse } from '@shared/api';
```

Always `import type`. Never a value import from `@shared/*`.

---

## 2. Why `.d.ts` instead of `.ts`

| Concern | `.ts` files in `shared/types` | `.d.ts` files in `shared/types` |
| --- | --- | --- |
| Backend `rootDir: "src"` | TS6059: file is not under `rootDir` | Safe — declarations emit nothing |
| Build step | Needs project references or a separate compile | None |
| Runtime coupling | Risk of emitting JS if a value is exported | Impossible |
| Monorepo changes | Tempting to add workspaces | None needed |

`enum` is forbidden in the shared folder because it emits runtime JavaScript. Use literal unions:

```ts
export type InvoiceStatus = 'draft' | 'open' | 'paid' | 'void'; // values MUST be copied from source
```

> **Rule:** do not invent enum values. Open `backend/src/models/appModels/Invoice.js`, `frontend/src/utils/statusTagColor.js`, and the invoice form before writing any union, and copy the exact values present in this snapshot.

---

## 3. Contract inventory

### 3.1 `api.d.ts`

Derived from `backend/src/handlers/errorHandlers.js`, CRUD controllers, and `frontend/src/request/`.

```ts
export interface ApiResponse<T> {
  success: boolean;
  result: T;
  message: string;
  pagination?: PaginationMeta;
}

export interface PaginationMeta {
  page: number;
  items: number;
  totalDocs: number;
  totalPages: number;
  hasNextPage?: boolean;
  hasPrevPage?: boolean;
}

export interface ListQuery {
  page?: number;
  items?: number;
  q?: string;
  fields?: string | string[];
  sort?: string;
  enabled?: boolean | string;
}

export interface FilterQuery {
  filter: string;
  equal?: string;
  value?: string;
}

export interface SetupStatusResponse {
  setup: boolean;
  connected: boolean;
  configured: boolean;
  message?: string;
}
```

Note: exact `pagination` field names should be verified against a real `/list` response before finalizing. If fields differ, adjust the declaration — do not adjust the backend response.

Also type the frontend request surface:

```ts
export interface RequestApi {
  create<T>(entity: string, jsonData: unknown): Promise<ApiResponse<T>>;
  read<T>(entity: string, id: string): Promise<ApiResponse<T>>;
  update<T>(entity: string, id: string, jsonData: unknown): Promise<ApiResponse<T>>;
  delete<T>(entity: string, id: string): Promise<ApiResponse<T>>;
  list<T>(entity: string, options?: ListQuery): Promise<ApiResponse<T[]>>;
  listAll<T>(entity: string, options?: ListQuery): Promise<ApiResponse<T[]>>;
  search<T>(entity: string, options?: ListQuery): Promise<ApiResponse<T[]>>;
  filter<T>(entity: string, options?: FilterQuery): Promise<ApiResponse<T[]>>;
  summary<T>(entity: string, params?: Record<string, string>): Promise<ApiResponse<T>>;
  // + post/get/patch/upload/mail/convert/setup/setupStatus/source
}
```

### 3.2 `entities.d.ts`

```ts
export interface BaseEntity {
  _id: string;
  removed: boolean;
  enabled?: boolean;
  created?: string;
  updated?: string;
  createdBy?: string | AdminRef;
}

export interface AdminRef { _id: string; email?: string; name?: string; }

export interface Client extends BaseEntity {
  name: string;
  email?: string;
  phone?: string;
  address?: string;
  // ...mirror backend/src/models/appModels/Client.js exactly
}

export interface Invoice extends BaseEntity {
  number?: string;
  client?: string | Client;
  items: InvoiceItem[];
  total: number;
  discount?: number;
  credit?: number;
  paymentStatus?: PaymentStatus;
  status?: InvoiceStatus;
  expiredDate?: string;
  recurring?: Recurring;
}

export interface InvoiceItem {
  itemName?: string;
  description?: string;
  quantity: number;
  price: number;
  total?: number;
}

export interface Payment extends BaseEntity {
  invoice?: string | Invoice;
  amount: number;
  paymentMode?: string;
  // ...mirror paymentController credit rules
}

export interface Product extends BaseEntity { /* mirror Product.js + uncommitted changes */ }
export interface InventoryStock extends BaseEntity { /* mirror InventoryStock.js */ }
export interface ProductCategory extends BaseEntity { /* mirror ProductCategory.js */ }
export interface PaymentMode extends BaseEntity { /* mirror PaymentMode.js */ }
export interface Taxes extends BaseEntity { /* mirror Taxes.js */ }
export interface Setting { settingKey: string; settingValue: SettingValue; settingGroup?: string; isPrivate?: boolean; }
export interface Admin { _id: string; email: string; name?: string; photo?: string; role?: 'owner'; }
```

All optionality must be checked against the actual Mongoose schemas. Where a field is populated conditionally, use `string | Client` rather than `any`.

### 3.3 `enums.d.ts`

Literal unions to derive from source (do **not** guess):

```ts
export type InvoiceStatus = /* copy from Invoice.js */;
export type PaymentStatus = /* copy from Invoice.js / payment controllers */;
export type Recurring = /* copy from Invoice.js */;
export type CurrencyPosition = 'left' | 'right' | /* copy from settings form */;
export type AppEntity =
  | 'client' | 'invoice' | 'payment' | 'paymentmode' | 'taxes'
  | 'product' | 'productcategory' | 'inventorystock' | 'setting' | 'admin';
```

Include the 8 generated entities plus core entities needed by `request`/Redux. If a Quote entity is added later, update this union and this plan.

### 3.4 `settings.d.ts`

Shared by backend `settings/useMoney.js`, PDF templates, and frontend `settings/useMoney.jsx`, `useDate.jsx`, Redux settings selectors.

```ts
export type SettingValue = string | number | boolean | null;

export type SettingGroup =
  | 'app_settings'
  | 'company_settings'
  | 'money_format_settings'
  | 'finance_settings'
  | 'invoice_settings'
  | 'client_settings'
  | 'quote_settings';

export interface MoneyFormatSettings {
  default_currency_code: string;
  currency_name?: string;
  currency_symbol?: string;
  currency_position?: string;
  decimal_sep?: string;
  thousand_sep?: string;
  cent_precision?: number;
  zero_format?: boolean;
}

export interface AppSettings {
  idurar_app_date_format?: string; // default DD/MM/YYYY
  idurar_app_language?: string;
  timezone?: string;
  // ...mirror backend/src/setup/defaultSettings/appSettings.json
}

export interface CompanySettings { /* mirror companySettings.json */ }
export interface FinanceSettings { /* mirror financeSettings.json; includes last_invoice_number */ }

export interface SettingsState {
  app_settings?: AppSettings;
  company_settings?: CompanySettings;
  money_format_settings?: MoneyFormatSettings;
  finance_settings?: FinanceSettings;
  [key: string]: unknown;
}
```

Remember: MongoDB setting keys are `lower_snake_case`, env vars are `UPPER_SNAKE_CASE`. `updateBySettingKey` rejects `0`/`false`; use `updateManySetting` for those. This is a behavior note, not a type note — keep it in `07-checklists-and-verification.md` too.

### 3.5 `auth.d.ts`

```ts
export interface AuthCurrent {
  token: string;
  admin?: Admin;
  remember?: boolean;
}

export interface AuthState {
  current: AuthCurrent | Record<string, never>;
  isLoggedIn: boolean;
  isLoading: boolean;
  isSuccess: boolean;
}

export interface TokenPayload {
  id: string;
  iat?: number;
  exp?: number;
}
```

Used by backend `req.admin` augmentation (in `backend/src/types/express.d.ts`, which re-exports/extends these) and frontend Redux auth selectors/`storePersist.get<AuthState>('auth')`.

### 3.6 `forms.d.ts`

Frontend `DynamicForm` supports these types (from `forms/DynamicForm/index.jsx`):

`string | url | textarea | email | number | phone | boolean | date | async | currency | select | selectWithTranslation | selectWithFeedback | color | tag | array | country | search`

```ts
export type FieldType =
  | 'string' | 'url' | 'textarea' | 'email' | 'number' | 'phone'
  | 'boolean' | 'date' | 'async' | 'currency' | 'select'
  | 'selectWithTranslation' | 'selectWithFeedback' | 'color'
  | 'tag' | 'array' | 'country' | 'search';

export interface FieldOption { value: string | number; label: string; color?: string; }

export interface FieldConfig {
  name?: string;        // set in place by DynamicForm
  label?: string;       // set in place by DynamicForm
  type: FieldType;
  required?: boolean;
  options?: FieldOption[];
  renderAsTag?: boolean;
  disableForForm?: boolean;
  // ...additional keys observed in pages/*/config.js
}
```

**Do not mark `FieldConfig` as `readonly`** — `DynamicForm` mutates `field.name` and `field.label` in place. Typing them as readonly would force a behavior change.

### 3.7 `navigation.d.ts`

```ts
export interface AppRoute {
  path: string;
  element: any;          // React element — external object → any (golden rules)
  children?: AppRoute[];
}

export interface DataTableConfig {
  entity: AppEntity;
  fields: Record<string, FieldConfig>;
  DATATABLE_TITLE?: string;
  dataTableColumns?: any[];   // AntD column objects → any
  searchConfig?: { fields?: string[] };
}
```

The `path` string and the shape of our route config are ours; the element and column objects belong to React/AntD and are `any`. Do not replace these with `ReactNode` or `ColumnsType<T>`.

---

## 4. Consumption rules

1. Every cross-package import uses `import type`. Add a CI grep check:
   ```bash
   grep -R "from '@shared/" backend/src frontend/src | grep -v 'import type' && exit 1 || exit 0
   ```
2. Shared declarations never import from `express`, `mongoose`, `react`, or `antd` — and never re-create their types under another name. Framework values are `any` in the owning package.
3. If a *developer-owned* type needs framework specifics, keep the framework part as `any` in the owning package; do not add a framework-shaped type to `shared/types/`.
4. Changing `shared/types/**` requires both `npm run typecheck` jobs to pass in CI before merge.
5. Version the contracts implicitly via git: no semver package, no publish step.

---

## 5. What is explicitly out of scope

| Item | Why |
| --- | --- |
| Moving `useMoney`, `useDate`, `currencyList`, `countryList`, translations into shared runtime code | Implementations differ intentionally; unify only as a separate feature project |
| Generating types from an OpenAPI schema | No schema exists; routes are generated from filenames at runtime |
| Adding npm workspaces / `workspace:*` deps | No root package.json; would change install and CI semantics |
| Runtime `const` objects or `enum` in shared | Would emit JS and create a build dependency |
| Making `FieldConfig` readonly | Would require changing `DynamicForm` behavior |
| **Express `Request`/`Response`, Mongoose `Model`/`Document`/`Query`, React props/events, AntD types, axios/Joi/multer objects, DOM/Node native types** | Golden rules: these are not developer-written; use explicit `any` at the boundary |

---

## 5a. Golden-rule examples for shared types

**Correct** — our shape only, framework data as `any` where it appears:

```ts
// shared/types/entities.d.ts — plain data fields we own
export interface Invoice {
  _id: string;
  number?: string;
  total: number;
  paymentStatus?: PaymentStatus;
  removed: boolean;
}
```

```ts
// backend controller — external objects are any
const Model: any = mongoose.model('Invoice');
module.exports = async (req: any, res: any) => { /* ... */ };
```

```ts
// frontend page — our props typed, React/DOM objects any
interface InvoiceListProps { entity: AppEntity; title: string; }
export default function InvoiceList({ entity, title }: InvoiceListProps) {
  const handleChange = (event: any) => { /* ... */ };
  return <Table onChange={handleChange as any} />;
}
```

**Incorrect** — re-modeling a library:

```ts
import type { Request, Response } from 'express';
import type { Model, HydratedDocument } from 'mongoose';
import type { ReactNode } from 'react';
// Do not do this. These types describe other people's code.
```

Note: `entities.d.ts` describes **plain data fields we own**, not Mongoose documents. A populated `client` field is typed as our `Client | string` shape; the Mongoose document object that carries it is still `any` at the controller boundary.

---

## 6. Rollout

| Phase | Shared types work |
| --- | --- |
| 0 | Folder + placeholder `.d.ts` files; path aliases wired in both tsconfigs |
| B2 | `api`, `entities`, `enums`, `settings`, `auth` filled from backend schemas/controllers |
| F1 | Frontend `request/` and `config/` adopt `ApiResponse<T>`, `ListQuery`, `AuthState` |
| F2 | Redux/context adopt `AuthState`, `SettingsState`, `AppEntity` |
| F3 | `FieldConfig` adopted by `DynamicForm`, `dataStructure`, page configs |
| F4–F5 | Components/modules use entity types instead of inline shapes |
| B6/F6 | Final audit: no inline duplicate of a shared shape remains; `any` register reviewed |
