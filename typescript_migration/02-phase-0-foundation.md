# 02 — Phase 0: Foundation (no source conversions)

**Goal:** make both packages compilable and testable with TypeScript while the source is still 100% JavaScript. Nothing under `backend/src` or `frontend/src` is renamed in this phase.

**Gate:** `npm run typecheck`, `npm run build`, `npm run lint`, `npm test` all pass; both apps boot; baseline behavior recorded.

---

## 0. Pre-flight (do this before any edits)

1. Create branch: `git switch -c migration/typescript`.
2. Protect the dirty working tree — see [`06-risk-and-rollback.md`](./06-risk-and-rollback.md) §2:
   ```bash
   mkdir -p migration/backups
   git diff > migration/backups/pre-migration.patch
   git ls-files --others --exclude-standard > migration/backups/untracked-files.txt
   tar -czf migration/backups/untracked.tar.gz -T migration/backups/untracked-files.txt
   ```
3. Record baseline behavior with the commands in [`07-checklists-and-verification.md`](./07-checklists-and-verification.md) §1–2. Store outputs in `migration/baseline/` (do not commit secrets/tokens).
4. Confirm you can start both apps from their own directories (`cd backend && npm run dev`, `cd frontend && npm run dev`).

---

## 1. Backend toolchain

### Install

```bash
cd backend
npm i -D typescript tsx @types/node @types/express @types/cors \
  @types/cookie-parser @types/compression @types/jsonwebtoken \
  @types/bcryptjs @types/lodash @types/node-cache @types/express-fileupload
```

These packages exist only so module resolution succeeds during compilation. Per the golden rules in [`README.md`](./README.md), **do not use their types in annotations** — `req`/`res` are `any`, Mongoose models are `any`, and third-party objects are cast to `any` at the boundary. If a module's missing types cause friction, a one-line `declare module 'x';` shim in `src/types/globals.d.ts` is preferable to importing library types.

### `backend/tsconfig.json`

```jsonc
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "CommonJS",
    "moduleResolution": "Node",
    "lib": ["ES2022"],
    "baseUrl": ".",
    "paths": {
      "@/*": ["src/*"],
      "@shared/*": ["../shared/types/*"]
    },
    "rootDir": "src",
    "outDir": "dist",
    "allowJs": true,
    "checkJs": false,
    "strict": false,
    "esModuleInterop": true,
    "allowSyntheticDefaultImports": true,
    "resolveJsonModule": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "noEmitOnError": false,
    "sourceMap": true
  },
  "include": [
    "src/**/*.ts",
    "src/**/*.js",
    "../shared/types/**/*.d.ts"
  ],
  "exclude": ["node_modules", "dist", "src/public"]
}
```

Why `allowJs: true` + `checkJs: false`: TypeScript will copy `.js` inputs to `dist/` and only report errors in `.ts` files. This lets the mixed tree build while files are converted one at a time.

Why declaration files from `shared/types` are safe with `rootDir: "src"`: `.d.ts` files emit nothing and are exempt from TS6059.

### `backend/tsconfig.build.json`

```jsonc
{
  "extends": "./tsconfig.json",
  "compilerOptions": { "sourceMap": false },
  "include": ["src/**/*.ts", "src/**/*.js", "../shared/types/**/*.d.ts"],
  "exclude": ["node_modules", "dist", "src/public", "src/**/*.test.ts", "test-chrome.js"]
}
```

Add `dist/` to `backend/.gitignore` (it currently ignores only `node_modules/`, `*.zip`, `.DS_Store`, `.idea`, `notes.md`, `.env.local`, `*.pdf`). Without this, compiled output can pollute migration commits and reverts.

### `backend/package.json` scripts

```jsonc
{
  "dev": "tsx watch src/server.js",   // switch to src/server.ts in B5 when the file is renamed
  "build": "tsc -p tsconfig.build.json && node scripts/copy-assets.mjs",
  "start": "node dist/server.js",
  "typecheck": "tsc --noEmit",
  "test": "node --test test/**/*.test.js"
}
```

Keep `setup`, `reset`, `production`; leave `upgrade` broken until a separate fix. Do not change `_moduleAliases` yet — B1 replaces it.

`dev` currently uses `nodemon src/server.js --ignore public/`. With `tsx watch`, add an ignore for `public/` if the runner supports it in the installed version; otherwise accept extra restarts on generated PDF writes and revisit in B1.

### `backend/scripts/copy-assets.mjs`

Copy after `tsc` so `__dirname`-relative lookups keep working in `dist/`:

- `src/setup/defaultSettings/*.json` → `dist/setup/defaultSettings/`
- `src/setup/setupConfig.json` → `dist/setup/`
- `src/pdf/*.pug` → `dist/pdf/`
- `src/locale/translation/*.js` → `dist/locale/translation/` (until B2 converts them)
- `src/public/**` → `dist/public/` (generated files; consider excluding PDFs from git)

Use `fs.cp` with `recursive: true`, and fail the build if a source asset directory is missing.

### `backend/src/types/` skeleton

Create empty-but-valid declaration files (types filled in B2):

```text
backend/src/types/express.d.ts        # Request augmentation (admin, token, file/files)
backend/src/types/common.ts           # ApiEnvelope, Pagination, EntityDescriptor, ControllerMethods
backend/src/types/globals.d.ts        # shims for html-pdf / untyped modules if needed
```

`express.d.ts` should augment `Express.Request` using the fields actually read in `middlewares/serverData.js`, `createAuthMiddleware/isValidAuthToken.js`, and the upload middlewares. Do not guess fields that are not used.

### Characterization test harness (backend)

There is no test suite today. Add `backend/test/` with `node:test` (built into Node 20 — no new dependency) covering **pure** behavior that must not change:

| Test file | What it locks down |
| --- | --- |
| `test/settings-format.test.js` | `settings/useMoney.js` output for representative settings; `useDate.js` default format |
| `test/helpers.test.js` | `helpers.calculate` on representative invoice item arrays |
| `test/model-registry.test.js` | list of expected model names from `models/utils/index.js` (including current quirks) |
| `test/route-table.test.js` | expected 9×8 generated route paths from `models/utils` (works without a DB) |

`route-table.test.js` is the most important: it becomes the evidence that B1 did not change routing.

Do not add DB-dependent integration tests in Phase 0; use the curl checklist for that.

---

## 2. Frontend toolchain

### Install

```bash
cd frontend
npm i -D typescript @types/node @typescript-eslint/parser \
  @typescript-eslint/eslint-plugin @types/react-quill
```

`@types/react` and `@types/react-dom` are already present. `@types/react-quill` is only needed if `tsc` reports missing declarations for `react-quill`.

### `frontend/tsconfig.json`

```jsonc
{
  "compilerOptions": {
    "target": "ES2020",
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "jsx": "react-jsx",
    "noEmit": true,
    "isolatedModules": true,
    "esModuleInterop": true,
    "resolveJsonModule": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "allowSyntheticDefaultImports": true,
    "strict": false,
    "baseUrl": ".",
    "paths": {
      "@/*": ["src/*"],
      "@shared/*": ["../shared/types/*"]
    },
    "types": ["vite/client", "node"]
  },
  "include": ["src", "vite.config.ts", "../shared/types/**/*.d.ts"],
  "exclude": ["node_modules", "dist"]
}
```

`noEmit: true` means Vite remains the only bundler. `moduleResolution: Bundler` matches Vite 5 semantics.

### Rename and fix `vite.config.js` → `vite.config.ts`

Preserve behavior exactly:

```ts
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default ({ mode }: any) => {   // Vite-owned argument → any (golden rules)
  process.env = { ...process.env, ...loadEnv(mode, process.cwd()) };

  const proxy_url =
    process.env.VITE_DEV_REMOTE === 'remote'
      ? process.env.VITE_BACKEND_SERVER
      : 'http://localhost:8888/';

  return defineConfig({
    base: '/',                       // moved from resolve.base — correct Vite location
    plugins: [react()],
    resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
    server: {
      port: 3000,
      proxy: { '/api': { target: proxy_url, changeOrigin: true, secure: false } },
    },
  });
};
```

Moving `base` from `resolve.base` to top level is technically a fix; verify the built HTML still references assets at `/` (behavior should be unchanged because default Vite base is already `/`).

### ESLint

`frontend/.eslintrc.js` uses `module.exports` in a `"type": "module"` package. Rename it to `.eslintrc.cjs` and update `ignorePatterns` from `.eslintrc.cjs` to `.eslintrc.js`/remove it. Then add TypeScript parser/plugin:

```js
// .eslintrc.cjs (Phase 0: parser only; rule tightening comes later)
module.exports = {
  root: true,
  env: { browser: true, es2020: true },
  extends: [
    'eslint:recommended',
    'plugin:react/recommended',
    'plugin:react/jsx-runtime',
    'plugin:react-hooks/recommended',
  ],
  parser: '@typescript-eslint/parser',
  plugins: ['@typescript-eslint', 'react-refresh'],
  ignorePatterns: ['dist'],
  parserOptions: { ecmaVersion: 'latest', sourceType: 'module' },
  settings: { react: { version: '18.2' } },
  rules: {
    // Golden rules: boundary `any` is intentional — never ban it.
    '@typescript-eslint/no-explicit-any': 'off',
    'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    'react/prop-types': 0,
  },
};
```

Update script:

```jsonc
"lint": "eslint . --ext js,jsx,ts,tsx --report-unused-disable-directives --max-warnings 0"
```

Because `--max-warnings 0` is already set and `react-refresh/only-export-components` is a warning, expect existing warnings to surface once TSX is included. Fix them per file during F4/F5, not by disabling the rule globally.

### Characterization tests (frontend)

Add `frontend/test/` using `node:test` (or Vitest if preferred) for pure utilities:

| Test file | What it locks down |
| --- | --- |
| `test/calculate.test.js` | `utils/calculate.js` numeric output |
| `test/currencyList.test.js` | list shape and representative entries |
| `test/statusTagColor.test.js` | status → color mapping |
| `test/request-config.test.js` | `serverApiConfig.js` constants for dev/prod env combinations |

Do not test React components in Phase 0; rendering infrastructure adds noise without protecting the risky paths.

### `index.html`

Leave pointing at `/src/main.jsx` until F5 converts the entry. Do not change it in Phase 0.

---

## 3. Shared folder skeleton

Create `shared/types/` with a `README.md` and placeholder declaration files so both tsconfigs resolve `@shared/*` from day one. See [`03-shared-types-plan.md`](./03-shared-types-plan.md) for the full contract inventory.

At minimum Phase 0 creates:

```text
shared/types/README.md
shared/types/index.d.ts
shared/types/api.d.ts
shared/types/entities.d.ts
shared/types/enums.d.ts
shared/types/settings.d.ts
```

Empty `index.d.ts` can re-export the others once they have content; an empty declaration file is valid TS.

---

## 4. CI wiring

Modify `.github/workflows/ci.yml`:

```yaml
# backend job, after npm ci
- name: Typecheck backend
  working-directory: ./backend
  run: npm run typecheck
- name: Build backend
  working-directory: ./backend
  run: npm run build
- name: Test backend
  working-directory: ./backend
  run: npm test

# frontend job, after npm ci
- name: Typecheck frontend
  working-directory: ./frontend
  run: npm run typecheck
- name: Test frontend
  working-directory: ./frontend
  run: npm test
```

Keep the existing frontend lint + build steps. Ensure `npm ci` still works after lockfile updates from Phase 0 installs.

---

## 5. Phase 0 exit gate

Run all of the following:

```bash
cd backend
npm run typecheck
npm run build
npm test
npm start            # serves built app on :8888

cd ../frontend
npm run typecheck
npm run lint
npm test
npm run build
npm run dev          # serves SPA on :3000
```

Then verify:

- [ ] `POST /api/login` works with configured credentials.
- [ ] `GET /api/client/list` and `GET /api/invoice/list` return data with `pagination`.
- [ ] `/download/invoice/<file>.pdf` still generates a PDF.
- [ ] SPA login → invoice list → settings pages render, no console errors.
- [ ] `route-table.test.js` passes and its output matches the baseline recorded in step 3 of §0.
- [ ] No `.js` file under `backend/src` or `frontend/src` was renamed or edited for typing.

Only then proceed to backend B1 and frontend F1.
