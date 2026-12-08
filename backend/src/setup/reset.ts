const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env.local') });

const mongoose = require('mongoose');

require('../registerAliases');
const { maskDatabaseUrl } = require('../config/database');

async function deleteData() {
  if (!process.env.DATABASE) {
    console.error('🚫 DATABASE is not set. Add it to backend/.env or the environment.');
    process.exit(1);
  }
  try {
    await mongoose.connect(String(process.env.DATABASE), { serverSelectionTimeoutMS: 10000 });

    const Admin = require('../models/coreModels/Admin');
    const AdminPassword = require('../models/coreModels/AdminPassword');
    const Setting = require('../models/coreModels/Setting');

    await Admin.deleteMany();
    await AdminPassword.deleteMany();
    await Setting.deleteMany();
    await mongoose.connection.collection('setup_lock').deleteMany({});
    console.log('👍 Admin and Settings deleted. To set up again, run\n\n\t npm run setup\n');
    await mongoose.disconnect();
    process.exit(0);
  } catch (error: unknown) {
    const err = error as { name?: string; message?: string };
    const isConnectionError =
      err?.name === 'MongoServerSelectionError' ||
      (err?.message && err.message.includes('ECONNREFUSED')) ||
      (err?.message && err.message.includes('failed to connect'));

    if (isConnectionError) {
      console.error(
        '🚫 Reset failed: cannot connect to MongoDB. Make sure MongoDB is running and your DATABASE url in backend/.env is correct.',
      );
      console.error(`   DATABASE = ${maskDatabaseUrl(process.env.DATABASE)}`);
      console.error(`   Original error: ${err?.message}`);
    } else {
      console.error('🚫 Reset failed:', err?.message);
    }
    process.exit(1);
  }
}

deleteData();

export {};
