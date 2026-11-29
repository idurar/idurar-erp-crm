const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');
const { routesList } = require('@/models/utils');

const { globSync } = require('glob');
const fs = require('fs');
const path = require('path');

// Discover custom controller directories relative to this file so the same
// code works from `src/` (dev) and `dist/` (built).
const controllerDirectories = globSync('*/', { cwd: __dirname, absolute: true }).map((filePath: any) =>
  path.basename(filePath)
);

const resolveControllerEntry = (controllerName: any) => {
  const directory = path.join(__dirname, controllerName);
  for (const extension of ['.ts', '.js']) {
    const entry = path.join(directory, `index${extension}`);
    if (fs.existsSync(entry)) return entry;
  }
  return directory;
};

const appControllers = () => {
  const controllers: Record<string, any> = {};
  const hasCustomControllers: string[] = [];

  controllerDirectories.forEach((controllerName: any) => {
    try {
      const customController = require(resolveControllerEntry(controllerName));

      if (customController) {
        hasCustomControllers.push(controllerName);
        controllers[controllerName] = customController;
      }
    } catch (err: any) {
      throw new Error(err.message);
    }
  });

  routesList.forEach(({ modelName, controllerName }: any) => {
    if (!hasCustomControllers.includes(controllerName)) {
      controllers[controllerName] = createCRUDController(modelName);
    }
  });

  return controllers;
};

module.exports = appControllers();

export {};
