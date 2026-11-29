# 08 — Playbook: Add a New Entity End-to-End

This is the working procedure for adding a business entity (e.g. `Project`, `Supplier`, `Expense`) to both backend and frontend. It exploits the repository's convention engines, so the fully generic case requires only a model file plus a frontend page/route. Frontend files are TypeScript (`.ts`/`.tsx`); import our contracts from `@shared/*` with `import type` only.

> **Prerequisite:** fix the broken route file first (see [12-troubleshooting-and-known-gaps.md](./12-troubleshooting-and-known-gaps.md)). Otherwise the frontend will not boot and none of this can be verified.

---

## 0. Decide the shape

| Requirement | Choose |
| --- | --- |
| Plain list/create/edit/delete of records | Generic entity (backend model + generic CRUD UI) |
| Custom validation, calculated fields, ownership, cascades | Add a custom controller directory |
| Line items, totals, PDF, email, multi-page detail flow | ERP document engine (see [05-frontend-component-playbook.md](./05-frontend-component-playbook.md) §6) |
| Only a new configuration value | Setting, not an entity (see [06-data-model-and-settings.md](./06-data-model-and-settings.md)) |

---

## 1. Backend: generic entity in 5 steps

### Step 1 — Add the Mongoose model

Create `backend/src/models/appModels/Project.ts`:

```js
const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  removed: { type: Boolean, default: false },
  enabled: { type: Boolean, default: true },
  name: { type: String, required: true },
  description: String,
  status: {
    type: String,
    enum: ['draft', 'active', 'done'],
    default: 'draft',
  },
  createdBy: { type: mongoose.Schema.ObjectId, ref: 'Admin' },
  created: { type: Date, default: Date.now },
  updated: { type: Date, default: Date.now },
});

schema.plugin(require('mongoose-autopopulate'));
module.exports = mongoose.model('Project', schema);
```

Conventions to follow:

- Filename is the API contract: `Project.ts` → model `Project`, entity `/project`, controller `projectController`.
- Multiword names are lowercased without separators: `SalesOrder.ts` → `/salesorder`.
- Include `removed`; include `enabled` if you want `?enabled=` filtering; include `createdBy` for owner attribution.
- Add `mongoose-autopopulate` if you rely on `.populate()` with no arguments.
- Do not put helper modules under `src/models/` — every `.ts` file there is `require`d at boot.

### Step 2 — Restart the backend

Glob discovery happens when modules are first required:

```bash
cd backend
npm run dev
```

From the logs you will see the Express port; no route list is printed. Verify with curl (see Step 4).

### Step 3 — Routes are generated automatically

`models/utils/index.ts` derives a `routesList` entry; `appApi.ts` mounts nine routes; `appControllers/index.ts` supplies `createCRUDController('Project')`. **Do not edit `appApi.ts` for a standard entity.**

Generated endpoints:

```text
POST   /api/project/create
GET    /api/project/read/:id
PATCH  /api/project/update/:id
DELETE /api/project/delete/:id
GET    /api/project/search?q=&fields=name
GET    /api/project/list?page=1&items=10&sortBy=created&sortValue=-1
GET    /api/project/listAll?sort=desc
GET    /api/project/filter?filter=status&equal=active
GET    /api/project/summary
```

### Step 4 — Verify the API

```bash
TOKEN=$(curl -s -X POST http://localhost:8888/api/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@admin.com","password":"admin123"}' | jq -r .result.token)

curl -s -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"First project"}' http://localhost:8888/api/project/create

curl -s -H "Authorization: Bearer $TOKEN" 'http://localhost:8888/api/project/list?page=1&items=10'
```

Expected envelope: `{ "success": true, "result": [...], "pagination": {...}, "message": "..." }`.

### Step 5 — Handle the generic `summary` caveat

The generic `summary.ts` handler is broken (it checks `.length` on a number) and always returns 203. If the UI needs counts, add a custom controller with a working `summary` (see below) or use `listAll` and count client-side.

---

## 2. Backend: adding a custom controller

Create `backend/src/controllers/appControllers/projectController/index.ts` (the directory name **must** equal `projectController`):

```js
const mongoose = require('mongoose');
const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');
const create = require('./create');
const summary = require('./summary');

function modelController() {
  const Model = mongoose.model('Project');
  const methods = createCRUDController('Project'); // inherit all nine handlers
  methods.create = (req, res) => create(Model, req, res);
  methods.summary = (req, res) => summary(Model, req, res);
  return methods;
}

module.exports = modelController(); // export the object, not the factory
```

`create.ts` (owner attribution + Joi validation pattern):

```js
const Joi = require('joi');

const schema = Joi.object({
  name: Joi.string().required(),
  description: Joi.string().allow(''),
  status: Joi.string().valid('draft', 'active', 'done'),
});

module.exports = async (Model, req, res) => {
  const { error, value } = schema.validate(req.body);
  if (error) {
    return res.status(400).json({
      success: false, result: null, message: error.details[0]?.message,
    });
  }

  const result = await new Model({
    ...value,
    removed: false,
    createdBy: req.admin._id, // populated by isValidAuthToken
  }).save();

  return res.status(200).json({
    success: true, result, message: 'Project created successfully',
  });
};
```

`summary.ts`:

```js
module.exports = async (Model, req, res) => {
  const [active, total] = await Promise.all([
    Model.countDocuments({ removed: false, status: 'active' }),
    Model.countDocuments({ removed: false }),
  ]);
  return res.status(200).json({
    success: true, result: { active, total }, message: 'Project summary',
  });
};
```

Rules:

- Keep the full method set by starting from `createCRUDController(...)`; otherwise `appApi.ts` may mount `undefined` handlers.
- Always filter `removed:false`.
- Set `createdBy: req.admin._id` on create.
- Use `calculate` from `@/helpers` for money.
- Wrap any new route you add manually with `catchErrors()`.

### Custom non-CRUD actions

`appApi.ts` only auto-adds `mail` (invoice/quote/payment) and `convert` (quote). For `/api/project/approve/:id`:

```js
// in backend/src/routes/appRoutes/appApi.ts, AFTER routesList.forEach(...),
// not inside routerApp
routesList.forEach(({ entity, controllerName }) => {
  routerApp(entity, appControllers[controllerName]);
});

router.route('/project/approve/:id').patch(catchErrors(appControllers.projectController.approve));
```

Implement and export `approve` in the custom controller, then document the endpoint in [03-backend-api-reference.md](./03-backend-api-reference.md).

---

## 3. Frontend: simple CRUD page

1. Create `frontend/src/pages/Project/config.ts`:

```js
export const fields = {
  name: { type: 'string', required: true },
  description: { type: 'textarea' },
  status: {
    type: 'select',
    required: true,
    options: [
      { value: 'draft', label: 'Draft', color: 'default' },
      { value: 'active', label: 'Active', color: 'green' },
      { value: 'done', label: 'Done', color: 'blue' },
    ],
    renderAsTag: true,
  },
  created: { type: 'date', disableForForm: true },
};
```

2. Create `frontend/src/pages/Project/index.tsx` using `CrudModule` + `DynamicForm` (full example in [05-frontend-component-playbook.md](./05-frontend-component-playbook.md) §5).
3. Register the route in `frontend/src/router/routes.tsx`:

```jsx
const Project = lazy(() => import('@/pages/Project'));
// inside routes.default:
{ path: '/project', element: <Project /> },
```

4. Add a sidebar item in `frontend/src/apps/Navigation/NavigationContainer.tsx`:

```jsx
{ key: 'project', icon: <ShopOutlined />, label: <Link to={'/project'}>{translate('projects')}</Link> },
```

5. Add labels through `translate()` (e.g. `project`, `projects`, `add_new_project`). Exact copy requires re-enabling the dictionary lookup, see [05-frontend-component-playbook.md](./05-frontend-component-playbook.md) §10.

---

## 4. Frontend: document-style entity (if needed)

Follow the ERP engine:

- `pages/Project/index.tsx` → `ProjectDataTableModule` with explicit `dataTableColumns` and `searchConfig.entity`.
- `modules/ProjectModule/` → `ProjectDataTableModule`, `CreateProjectModule`, `ReadProjectModule`, `UpdateProjectModule`, `Forms/ProjectForm.tsx`.
- Use `ErpPanelModule/CreateItem`, `UpdateItem`, `ReadItem`, `DeleteItem`, and `Form.List` + `ItemRow` for line items.
- Routes: `/project`, `/project/create`, `/project/read/:id`, `/project/update/:id`.
- If you need PDFs, add `backend/src/pdf/Project.pug`, add `'project'` to `pugFiles` in `pdfController/index.ts`, and use `/download/project/project-<id>.pdf`.

---

## 5. Verification checklist

Backend:

- [ ] `POST /api/project/create` returns the created document with `success:true`.
- [ ] `GET /api/project/list` paginates with `pagination` object; `?q=&fields=` search works.
- [ ] `DELETE` sets `removed:true` and the record disappears from list/read/filter.
- [ ] Unauthenticated request returns 401 with `jwtExpired:true`.
- [ ] Custom `summary` returns real counts (not 203).
- [ ] `createdBy` equals the owner id when using a custom create handler.

Frontend:

- [ ] List page renders table columns from `fields`.
- [ ] Create form submits correct field names and refreshes the list.
- [ ] Read panel shows all fields; dates formatted via `dateFormat`.
- [ ] Update form populates existing values (dates normalized by `UpdateForm`).
- [ ] Delete modal shows identifying labels and refreshes the list.
- [ ] Search (debounced) and pagination work.
- [ ] Route and nav item are present; no console `ReferenceError`.

---

## 6. Common mistakes

| Mistake | Symptom | Fix |
| --- | --- | --- |
| Backend started from repo root instead of `backend/` | no routes registered / 404s | `cd backend && npm run dev` |
| Model filename differs from intended entity | unexpected URL `/salesorder` | Treat filenames as API contracts; update frontend `entity` |
| Custom controller exports a function instead of object | `controller['create']` undefined | `module.exports = modelController();` |
| Custom controller omits methods | route throws on call | Start from `createCRUDController(modelName)` |
| Forgot `removed:false` in custom query | deleted records reappear | Add filter everywhere |
| New setting not seeded | `null` values in UI | Add JSON to `src/setup/defaultSettings/` and re-run setup on a fresh DB (or insert manually) |
| Frontend entity string mismatch | all requests 404 | `entity` must match backend route (`client` not `customer`) |
| Page added but not routed / no nav item | unreachable feature | Update `routes.tsx` and `NavigationContainer.tsx` |
| Upload field added without backend middleware | file bytes posted as JSON | Add `singleStorageUpload` to the matching route and create the upload directory |

---

## 7. Documentation updates after adding an entity

Update these files in the same commit:

- `Doc/03-backend-api-reference.md` — new endpoints.
- `Doc/06-data-model-and-settings.md` — schema table and settings keys.
- `Doc/08-extend-entity-playbook.md` — if you established a new pattern.
- `Doc/05-frontend-component-playbook.md` — if you added a new field type or module pattern.
- `README.md` (Documentation section) — if you added a new doc or major capability.
