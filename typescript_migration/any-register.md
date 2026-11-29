# `any` Register — internal uses only

**Boundary `any` is not debt and is not tracked here.** Per the golden rules in [`README.md`](./README.md), Express `req`/`res`, Mongoose models/query results, React/DOM objects, AntD components, axios/Joi/multer/glob objects, and Node/Vite natives are *required* to be explicit `any`. Use as many as the code needs; there is no cap.

This register tracks only the opposite case: **`any` used inside our own logic where a real type from our own domain was available** (e.g. an invoice total, a `FieldConfig`, a Redux state slice, a prop we control). Those entries are the ones to remove.

| # | File (post-migration path) | Symbol / line | Why internal `any` was used | Removal phase |
| --- | --- | --- | --- | --- |
| — | _No entries yet — conversion has not started_ | | | |

## Rules

1. When an internal `any` is unavoidable for now, add a row here **in the same commit** plus a `// TODO(internal-any): <reason>` comment at the usage site.
2. Remove the row and the comment together when the real domain type is introduced.
3. Do **not** add rows for boundary `any`. Do not add TODOs to boundary casts; they are the intended final state.
4. Do not enable `@typescript-eslint/no-explicit-any` (decision D24); it would flag the intended boundary pattern.

## Audits

Golden-rule audit (run at every strictness gate — see `07-checklists-and-verification.md` §9):

```bash
# Must be empty — no framework types in our annotations
grep -R --include='*.ts' --include='*.tsx' -nE \
  '(req|res|next): *(Request|Response|NextFunction)|HTMLElement|React\.FC|ColumnsType|AxiosError|HydratedDocument|Model<|InferSchemaType' \
  backend/src frontend/src

# Expected to be large — boundary any is correct
grep -R --include='*.ts' --include='*.tsx' -nE '(: any|<any>|as any)' backend/src frontend/src | wc -l
```

Internal-`any` check (review each hit; boundary hits are expected and can be ignored):

```bash
grep -R --include='*.ts' --include='*.tsx' -nE '(: any|<any>|as any)' backend/src frontend/src
```
