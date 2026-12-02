module.exports = {
  root: true,
  env: { browser: true, es2020: true, node: true },
  extends: [
    'eslint:recommended',
    'plugin:react/recommended',
    'plugin:react/jsx-runtime',
    'plugin:react-hooks/recommended',
  ],
  ignorePatterns: ['dist', 'node_modules'],
  parser: '@typescript-eslint/parser',
  plugins: ['@typescript-eslint', 'react-refresh'],
  parserOptions: { ecmaVersion: 'latest', sourceType: 'module' },
  settings: { react: { version: '18.2' } },
  rules: {
    // Golden rules: boundary `any` is intentional — never ban it.
    '@typescript-eslint/no-explicit-any': 'off',
    // TypeScript resolves globals/import usage; the core rules misfire on TS syntax.
    'no-undef': 'off',
    'no-unused-vars': 'off',
    // Pre-existing unused bindings are preserved verbatim (no behavior changes during migration).
    '@typescript-eslint/no-unused-vars': 'off',
    // Pre-existing effect dependencies and Fast Refresh layout are preserved verbatim.
    'react-hooks/exhaustive-deps': 'off',
    'react-refresh/only-export-components': 'off',
    'react/no-unescaped-entities': 'off',
    'react/no-deprecated': 'off',
    'react/prop-types': 0,
  },
};
