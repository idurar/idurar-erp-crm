const path = require('path');
const { basename, extname } = path;
const { globSync } = require('glob');

// Resolve discovery relative to this file so it works in `src/` (dev) and
// `dist/` (built) regardless of the process working directory. During the
// migration both extensions can coexist: prefer `.ts` and dedupe by basename.
const modelsRoot = path.join(__dirname, '..');
const allModelFiles = globSync('**/*.{js,ts}', {
  cwd: modelsRoot,
  absolute: true,
  ignore: ['utils/**'],
});

const modelNames = new Set<string>();
const seenByBasename = new Map<string, string>();
for (const filePath of allModelFiles) {
  const name = basename(filePath, extname(filePath));
  const previous = seenByBasename.get(name);
  if (!previous || (!previous.endsWith('.ts') && filePath.endsWith('.ts'))) {
    seenByBasename.set(name, filePath);
  }
  modelNames.add(name);
}
const modelsFiles = [...modelNames];

const appModelFiles = globSync('*.{js,ts}', {
  cwd: path.join(modelsRoot, 'appModels'),
  absolute: true,
});

const appModelNames = new Set<string>(
  appModelFiles.map((filePath: string) => String(basename(filePath, extname(filePath))))
);
// Preserve the previous glob order (reverse alphabetical) in the route table.
const appModelNamesSorted = [...appModelNames].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));

const constrollersList = [];
const appModelsList = [];
const entityList = [];
const routesList = [];

for (const fileNameWithoutExtension of appModelNamesSorted) {
  const firstChar = fileNameWithoutExtension.charAt(0);
  const modelName = fileNameWithoutExtension.replace(firstChar, firstChar.toUpperCase());
  const fileNameLowerCaseFirstChar = fileNameWithoutExtension.replace(
    firstChar,
    firstChar.toLowerCase()
  );
  const entity = fileNameWithoutExtension.toLowerCase();

  const controllerName = fileNameLowerCaseFirstChar + 'Controller';
  constrollersList.push(controllerName);
  appModelsList.push(modelName);
  entityList.push(entity);

  const route = {
    entity: entity,
    modelName: modelName,
    controllerName: controllerName,
  };
  routesList.push(route);
}

module.exports = { constrollersList, appModelsList, modelsFiles, entityList, routesList };

export {};
