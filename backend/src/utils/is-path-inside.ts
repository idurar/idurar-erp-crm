const path = require('path');

// is implementation of is-path-inside npm package

module.exports.isPathInside = (childPath: any, parentPath: any) => {
  const relation = path.relative(parentPath, childPath);

  return Boolean(
    relation &&
      relation !== '..' &&
      !relation.startsWith(`..${path.sep}`) &&
      relation !== path.resolve(childPath)
  );
};

export {};
