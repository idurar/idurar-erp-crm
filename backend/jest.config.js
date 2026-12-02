module.exports = {
  testEnvironment: 'node',
  rootDir: '.',
  testMatch: ['**/__tests__/**/*.test.js'],
  transform: {
    '^.+\\.ts$': '<rootDir>/src/__tests__/ts-transformer.js',
  },
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  setupFilesAfterEnv: ['<rootDir>/src/__tests__/setup.js'],
  clearMocks: true,
  restoreMocks: true,
  verbose: true,
};
