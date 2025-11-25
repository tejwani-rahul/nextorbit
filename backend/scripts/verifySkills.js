const mongoose = require('mongoose');
require('dotenv').config();

const verifySkills = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected to MongoDB');
    
    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();
    
    console.log('\nAvailable collections:');
    collections.forEach(col => {
      console.log(`  - ${col.name}`);
    });
    
    const Skill = require('../models/Skill');
    const count = await Skill.countDocuments();
    console.log(`\nSkills collection document count: ${count}`);
    
    if (count > 0) {
      const skills = await Skill.find({}, 'name slug').limit(5);
      console.log('\nSkills in database:');
      skills.forEach(skill => {
        console.log(`  - ${skill.name} (${skill.slug})`);
      });
    }
    
    process.exit(0);
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
};

verifySkills();
