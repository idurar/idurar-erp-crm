import { cp, mkdir } from 'node:fs/promises';
import path from 'node:path';

const backendDir = path.resolve(import.meta.dirname, '..');
const distDir = path.join(backendDir, 'dist');

const assets = [
  ['src/setup/defaultSettings', 'setup/defaultSettings'],
  ['src/setup/setupConfig.json', 'setup/setupConfig.json'],
  ['src/pdf', 'pdf'],
  ['src/locale/translation', 'locale/translation'],
  ['src/public', 'public'],
];

for (const [from, to] of assets) {
  const source = path.join(backendDir, from);
  const target = path.join(distDir, to);
  try {
    await mkdir(path.dirname(target), { recursive: true });
    await cp(source, target, { recursive: true, force: true });
  } catch (error) {
    console.error(`copy-assets: cannot copy ${from} → ${to}: ${error.message}`);
    process.exitCode = 1;
  }
}
