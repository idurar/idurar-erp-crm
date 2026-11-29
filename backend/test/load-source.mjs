// Shared test bootstrap: compile-on-require for the TypeScript sources and the
// same runtime `@` alias the server uses. No database connection is needed.
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDir = resolve(fileURLToPath(new URL('..', import.meta.url)));
const require = createRequire(import.meta.url);

require('tsx/cjs');
require(resolve(backendDir, 'src/registerAliases.ts'));

export { backendDir, require };
