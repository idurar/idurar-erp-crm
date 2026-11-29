// Runtime `@` alias bootstrap. tsconfig `paths` are compile-time only, so the
// emitted CommonJS requires still need module-alias pointing at the directory
// this file lives in: `src/` in dev, `dist/` in the built app.
const moduleAlias = require('module-alias');

moduleAlias.addAlias('@', __dirname);

export {};
