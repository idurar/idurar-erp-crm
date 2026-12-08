const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');
const { routesList } = require('@/models/utils');

const { globSync } = require('glob');
const fs = require('fs');
const path = require('path');

const hasIndexEntry = (dir: string) => {
  const directory = path.join(__dirname, dir);
  for (const extension of ['.ts', '.js']) {
    if (fs.existsSync(path.join(directory, `index${extension}`))) {
      return true;
    }
  }
  return false;
};

// Discover custom controller directories relative to this file so the same
// code works from `src/` (dev) and `dist/` (built). Only directories that
// actually export an index entry are treated as custom controllers.
const controllerDirectories = globSync('*/', { cwd: __dirname, absolute: true })
  .map((filePath: string) => path.basename(filePath))
  .filter((dir: string) => dir.endsWith('Controller') && hasIndexEntry(dir));

const resolveControllerEntry = (controllerName: string) => {
  const directory = path.join(__dirname, controllerName);
  for (const extension of ['.ts', '.js']) {
    const entry = path.join(directory, `index${extension}`);
    if (fs.existsSync(entry)) return entry;
  }
  return null;
};

const appControllers = () => {
  const controllers: Record<string, unknown> = {};
  const hasCustomControllers: string[] = [];

  controllerDirectories.forEach((controllerName: string) => {
    const entry = resolveControllerEntry(controllerName);
    if (!entry) {
      return;
    }
    try {
      const customController = require(entry);

      if (customController) {
        hasCustomControllers.push(controllerName);
        controllers[controllerName] = customController;
      }
    } catch (err: unknown) {
      const errMessage = err as { message?: string };
      // Surface the error but keep booting: a broken custom controller must
      // not take down the whole API.
      console.error(`[appControllers] Failed to load ${controllerName}:`, errMessage?.message ?? err);
    }
  });

  routesList.forEach(({ modelName, controllerName }: { modelName: string; controllerName: string }) => {
    if (!hasCustomControllers.includes(controllerName)) {
      controllers[controllerName] = createCRUDController(modelName);
    }
  });

  return controllers;
};

module.exports = appControllers();

export {};
