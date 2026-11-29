const path = require('path');
const { globSync } = require('glob');
const mongoose = require('mongoose');

// Provide a default JWT secret for tests if not set in .env
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-key';
process.env.NODE_ENV = 'test';

// Register all Mongoose models (mirrors src/server.js) before requiring app
const modelsFiles = globSync('./src/models/**/*.js', {
  cwd: path.resolve(__dirname, '../..'),
});

for (const filePath of modelsFiles) {
  require(path.resolve(__dirname, '../..', filePath));
}

afterAll(async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
});
