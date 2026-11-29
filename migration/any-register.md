# Frontend `any` register

Per the completed TypeScript migration, explicit `any` at external boundaries (React hooks and
events, DOM, AntD, Redux `dispatch`, axios, untyped third-party modules) is intentional and is
**not** recorded here. Only deliberate `any` inside developer-owned frontend logic is listed.

These entries preserve the current runtime behavior of the JavaScript snapshot: they were either
already untyped in the source or are required because the value is a heterogeneous config/state
map that the app reads dynamically.

| Location | `any` | Justification |
| --- | --- | --- |
| `frontend/src/redux/**/reducer.ts`, `frontend/src/context/**/reducer.ts` | `state: any`, `action: any`, `INITIAL_*` maps typed `Record<string, any>` | Hand-written reducers use computed state keys (`keyState`) and action shapes that vary per action type. Typing them concretely would require a reducer rewrite (out of scope). |
| `frontend/src/redux/**/actions.ts` | `dispatch: any`, action payloads `any` | Redux thunk dispatch and payloads cross the Redux boundary; thunk middleware is not typed in this snapshot. |
| `frontend/src/forms/DynamicForm/index.tsx`, `frontend/src/utils/dataStructure.tsx` | `FieldConfig` index signature `any`, component maps `Record<string, any>` | Field configs are data-driven and consumed by generic render maps keyed by a runtime `field.type`. |
| `frontend/src/locale/translation/en_us.ts` | `@ts-nocheck` + duplicate keys preserved | Copy is converted verbatim; deduplicating keys would change initialization order/values. |
| `frontend/src/components/SelectTag/index.tsx` | `@ts-nocheck` | Pre-existing component references undeclared globals (`option`, `translate`); left untouched to avoid behavior changes. |
| `frontend/src/modules/ErpPanelModule/SearchItem.tsx`, `frontend/src/components/SidePanel/index.tsx`, `frontend/src/layout/CrudLayout/index.tsx` | `timer: any`, `delayTimer: any` | Browser `setTimeout` handle stored in a dynamic array/variable (DOM boundary). |
| `frontend/src/utils/helpers.ts` | `(Object as any).byString`, `declare const dayjs: any` | Legacy globals/extensions preserved exactly as in the source. |
| `frontend/src/types/globals.d.ts` | `declare module 'shortid'`, `declare module '@rollup/plugin-dynamic-import-vars'` | Third-party modules without declaration files; boundary shims only. |

Audit commands (from the migration checklist) are clean for the frontend:

```bash
grep -R --include='*.ts' --include='*.tsx' -nE \
  '(req|res|next): *(Request|Response|NextFunction)|HTMLElement|MouseEvent|React\.FC|ReactNode|ColumnsType|AxiosError|HydratedDocument|Model<|InferSchemaType' \
  frontend/src
grep -R --include='*.ts' --include='*.tsx' -n 'interface ImportMetaEnv' frontend/src
grep -R "from '@shared/" frontend/src | grep -v 'import type'
```
