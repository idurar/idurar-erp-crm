const { transformSync } = require('esbuild');

module.exports = {
  process(sourceText, sourcePath) {
    const { code, map } = transformSync(sourceText, {
      loader: 'ts',
      format: 'cjs',
      target: 'node20',
      sourcefile: sourcePath,
      sourcemap: 'inline',
    });
    return { code, map };
  },
};
