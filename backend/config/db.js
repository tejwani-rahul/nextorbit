const mongoose = require('mongoose');
const Certificate = require('../models/Certificate');

const ensureCertificateIndexes = async () => {
  try {
    // Ensure collection exists before inspecting/dropping indexes.
    await Certificate.createCollection().catch(() => {});

    const indexes = await Certificate.collection.indexes();
    const legacyIndex = indexes.find(index => index.name === 'userId_1_skillId_1');

    if (legacyIndex) {
      await Certificate.collection.dropIndex('userId_1_skillId_1');
      // eslint-disable-next-line no-console
      console.log('[CERTIFICATE] Dropped legacy unique index: userId_1_skillId_1');
    }

    await Certificate.syncIndexes();
    // eslint-disable-next-line no-console
    console.log('[CERTIFICATE] Certificate indexes are in sync.');
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error(`[CERTIFICATE] Index migration warning: ${error.message}`);
  }
};

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI, {
      dbName: process.env.MONGO_DB_NAME || 'nextorbit',
    });

    // eslint-disable-next-line no-console
    console.log(`MongoDB Connected: ${conn.connection.host}`);

    await ensureCertificateIndexes();
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error(`MongoDB connection error: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;

