const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');
const { routesList } = require('@/models/utils');

const { globSync } = require('glob');
const fs = require('fs');
const path = require('path');

// Discover custom controller directories relative to this file so the same
// code works from `src/` (dev) and `dist/` (built).
const controllerDirectories = globSync('*/', { cwd: __dirname, absolute: true }).map((filePath) =>
  path.basename(filePath)
);

const resolveControllerEntry = (controllerName) => {
  const directory = path.join(__dirname, controllerName);
  for (const extension of ['.ts', '.js']) {
    const entry = path.join(directory, `index${extension}`);
    if (fs.existsSync(entry)) return entry;
  }
  return directory;
};

const appControllers = () => {
  const controllers = {};
  const hasCustomControllers = [];

  controllerDirectories.forEach((controllerName) => {
    try {
      const customController = require(resolveControllerEntry(controllerName));

      if (customController) {
        hasCustomControllers.push(controllerName);
        controllers[controllerName] = customController;
      }
    } catch (err) {
      throw new Error(err.message);
    }
  });

  routesList.forEach(({ modelName, controllerName }) => {
    if (!hasCustomControllers.includes(controllerName)) {
      controllers[controllerName] = createCRUDController(modelName);
    }
  });

  return controllers;
};

module.exports = appControllers();
