const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('MongoDB connected');
  } catch (error) {
    console.error('MongoDB connection error:', error);
    process.exit(1);
  }
};

const deleteDuplicateUser = async () => {
  await connectDB();
  
  const User = require('../models/User');
  
  // Delete the duplicate user created without dots
  const result = await User.deleteOne({ 
    email: 'rahultejwani456@gmail.com' 
  });
  
  console.log('Deleted duplicate user:', result);
  
  // Verify the correct user still exists
  const correctUser = await User.findOne({ 
    email: 'rahul.tejwani.456@gmail.com' 
  });
  
  console.log('Correct user exists:', correctUser ? 'Yes' : 'No');
  if (correctUser) {
    console.log('User details:', {
      id: correctUser._id,
      name: correctUser.name,
      email: correctUser.email
    });
  }
  
  await mongoose.connection.close();
  console.log('Done!');
};

deleteDuplicateUser().catch(console.error);
