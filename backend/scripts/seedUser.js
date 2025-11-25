require('dotenv').config();
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');

const User = require('../models/User');

const seed = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      dbName: process.env.MONGO_DB_NAME || 'nextorbit',
    });

    const email = process.env.SEED_USER_EMAIL || 'demo@nextorbit.dev';
    const password = process.env.SEED_USER_PASSWORD || 'Password123';

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.findOneAndUpdate(
      { email },
      { name: 'NextOrbit Demo', email, password: hashedPassword },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    // eslint-disable-next-line no-console
    console.log('Seed user ready:', { email: user.email, password });
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Seed failed:', error.message);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
};

seed();

