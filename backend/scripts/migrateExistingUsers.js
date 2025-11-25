const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('MongoDB connected');
  } catch (error) {
    console.error('MongoDB connection error:', error);
    process.exit(1);
  }
};

const migrateUsers = async () => {
  await connectDB();
  
  const User = require('../models/User');
  
  console.log('Starting user migration...');
  
  // Update all existing users without isOAuthUser field
  const result = await User.updateMany(
    { isOAuthUser: { $exists: false } },
    { 
      $set: { 
        isOAuthUser: false,
        authProvider: 'local'
      }
    }
  );
  
  console.log(`Updated ${result.modifiedCount} users with default auth fields`);
  
  // Update users with clerkUserId to be OAuth users
  const oauthResult = await User.updateMany(
    { 
      clerkUserId: { $exists: true, $ne: null },
      isOAuthUser: false
    },
    { 
      $set: { 
        isOAuthUser: true,
        authProvider: 'google'
      }
    }
  );
  
  console.log(`Updated ${oauthResult.modifiedCount} OAuth users`);
  
  // List all users
  const allUsers = await User.find({});
  console.log('\nAll users in database:');
  allUsers.forEach(user => {
    console.log(`- ${user.email}: ${user.isOAuthUser ? 'OAuth' : 'Local'} (${user.authProvider})`);
  });
  
  await mongoose.connection.close();
  console.log('\nMigration complete!');
};

migrateUsers().catch(console.error);
