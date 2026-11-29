require('dotenv').config({ path: '.env' });
require('dotenv').config({ path: '.env.local' });

const mongoose = require('mongoose');

async function deleteData() {
  if (!process.env.DATABASE) {
    console.error('🚫 DATABASE is not set. Add it to backend/.env or the environment.');
    process.exit(1);
  }
  try {
    await mongoose.connect(process.env.DATABASE, { serverSelectionTimeoutMS: 10000 });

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
  } catch (error) {
    console.error('🚫 Reset failed:', error.message);
    process.exit(1);
  }
}

deleteData();
