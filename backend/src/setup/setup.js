require('dotenv').config({ path: '.env' });
require('dotenv').config({ path: '.env.local' });

const mongoose = require('mongoose');
const { install, SetupError } = require('./installer');

async function setupApp() {
  if (!process.env.DATABASE) {
    console.error('🚫 DATABASE is not set. Add it to backend/.env or the environment.');
    process.exit(1);
  }
  try {
    await mongoose.connect(process.env.DATABASE, { serverSelectionTimeoutMS: 10000 });
    await install({
      name: 'IDURAR',
      surname: 'Admin',
      email: process.env.SETUP_ADMIN_EMAIL || 'admin@admin.com',
      password: process.env.SETUP_ADMIN_PASSWORD || 'admin123',
    });
    console.log('🥳 Setup completed : Success!');
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('🚫', error instanceof SetupError ? error.message : error);
    process.exit(1);
  }
}

setupApp();
