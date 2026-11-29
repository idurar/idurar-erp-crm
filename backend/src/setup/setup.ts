require('dotenv').config({ path: '.env' });
require('dotenv').config({ path: '.env.local' });

const mongoose = require('mongoose');
const { install, SetupError } = require('./installer');

const errorFor = (error: any) => {
  if (!error) return 'Unknown error.';
  if (error.name === 'MongoServerSelectionError') {
    return 'Cannot connect to MongoDB. Make sure MongoDB is running and your DATABASE url in backend/.env is correct.';
  }
  if (error.message && error.message.includes('ECONNREFUSED')) {
    return 'Connection refused. Make sure MongoDB is running and reachable at the configured DATABASE url.';
  }
  if (error.message && error.message.includes('Invalid DATABASE')) {
    return 'Invalid DATABASE url. Use mongodb:// or mongodb+srv://.';
  }
  return error.message || 'Unexpected error.';
};

async function setupApp() {
  if (!process.env.DATABASE) {
    console.error(
      '🚫 DATABASE is not set. Add it to backend/.env or the server environment, then run npm run setup again.',
    );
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
    console.error('🚫 Setup failed:', error instanceof SetupError ? error.message : errorFor(error));
    process.exit(1);
  }
}

setupApp();

export {};
