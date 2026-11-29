const path = require('path');

// is implementation of is-path-inside npm package

module.exports.isPathInside = (childPath: string, parentPath: string) => {
  const relation = path.relative(parentPath, childPath);

  return Boolean(
    relation &&
      relation !== '..' &&
      !relation.startsWith(`..${path.sep}`) &&
      relation !== path.resolve(childPath)
  );
};

export {};
