# Shared type contracts

Type-only `.d.ts` declarations shared by the frontend (and any future backend TypeScript
migration). These files emit no runtime code.

Rules:

- Import from these files with `import type { ... } from '@shared/...'` only.
- No `enum`, runtime values, implementations, or framework-shaped types (React, AntD,
  Express, Mongoose, DOM) live here. Use `any` at those boundaries in the owning package.
- Literal unions mirror values present in the current backend schemas/settings snapshot.
