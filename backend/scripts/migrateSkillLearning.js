const mongoose = require('mongoose');
const Skill = require('../models/Skill');
const { generateSkillEmbeddings } = require('../services/skillSemanticSearchService');  
require('dotenv').config();

/**
 * Skill Learning Module Migration Script
 * 
 * This script helps migrate existing skills to support the new LLM-generated
 * skill learning system while maintaining backward compatibility.
 * 
 * What this script does:
 * 1. Adds new fields to existing skills (embeddings, aliases, etc.)
 * 2. Generates embeddings for semantic search
 * 3. Creates skill aliases for better discoverability
 * 4. Updates skill structure to support enhanced features
 * 5. Sets up necessary indexes for performance
 */

const migrateLegacySkills = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('🔗 Connected to MongoDB');
    
    console.log('\n🔄 Starting Skill Learning Module migration...\n');
    
    // ─── Step 1: Update Skill Documents ───────────────────
    console.log('📊 Step 1: Updating existing skill documents...');
    
    const allSkills = await Skill.find({});
    console.log(`   Found ${allSkills.length} existing skills to migrate`);
    
    let updatedCount = 0;
    
    for (const skill of allSkills) {
      let needsUpdate = false;
      
      // Add missing fields for new system
      if (!skill.aliases || skill.aliases.length === 0) {
        skill.aliases = generateSkillAliases(skill.name);
        needsUpdate = true;
      }
      
      if (!skill.searchTags || skill.searchTags.length === 0) {
        skill.searchTags = generateSearchTags(skill);
        needsUpdate = true;
      }
      
      if (!skill.status) {
        skill.status = 'active';
        needsUpdate = true;
      }
      
      if (!skill.features) {
        skill.features = {
          hasChat: true,
          hasCertificate: true,
          hasProjects: false,
          hasQuizzes: false
        };
        needsUpdate = true;
      }
      
      if (!skill.isLLMGenerated) {
        skill.isLLMGenerated = false;
        needsUpdate = true;
      }
      
      // Ensure levels array exists (for new structure)
      if (!skill.levels || skill.levels.length === 0) {
        // Convert legacy roadmap to new levels structure if possible
        if (skill.roadmap && skill.roadmap.length > 0) {
          skill.levels = skill.roadmap.map(level => ({
            level: level.name,
            title: `${level.name.charAt(0).toUpperCase() + level.name.slice(1)} Level`,
            description: `${level.name.charAt(0).toUpperCase() + level.name.slice(1)} level content for ${skill.name}`,
            prerequisites: level.name === 'beginner' ? [] : [`Previous level completion`],
            learningObjectives: [`Master ${level.name} concepts in ${skill.name}`],
            estimatedTime: { hours: 20, minutes: 0 }, // Default estimate
            topics: level.topics || [],
            modules: [] // Will be populated by future LLM generation
          }));
          needsUpdate = true;
        }
      }
      
      // Add default estimated time if missing
      if (!skill.totalEstimatedTime) {
        const totalHours = skill.levels?.reduce((sum, level) => {
          return sum + (level.estimatedTime?.hours || 20);
        }, 0) || 60; // Default 60 hours if no levels
        
        skill.totalEstimatedTime = { hours: totalHours, minutes: 0 };
        needsUpdate = true;
      }
      
      // Add key skill areas if missing
      if (!skill.keySkillAreas || skill.keySkillAreas.length === 0) {
        skill.keySkillAreas = generateKeySkillAreas(skill);
        needsUpdate = true;
      }
      
      // Add enrichment status
      if (!skill.enrichmentStatus) {
        skill.updateEnrichmentStatus();
        needsUpdate = true;
      }
      
      if (needsUpdate) {
        await skill.save();
        updatedCount++;
        console.log(`   ✅ Updated: ${skill.name}`);
      }
    }
    
    console.log(`   📈 Updated ${updatedCount} skills with new fields\n`);
    
    // ─── Step 2: Generate Embeddings ─────────────────────
    console.log('🧠 Step 2: Generating embeddings for semantic search...');
    
    try {
      await generateSkillEmbeddings();
      console.log('   ✅ Embedding generation complete\n');
    } catch (error) {
      console.warn('   ⚠️ Embedding generation failed (this is expected if embedding service is not configured)');
      console.warn(`     Error: ${error.message}\n`);
    }
    
    // ─── Step 3: Create Database Indexes ─────────────────
    console.log('📈 Step 3: Ensuring database indexes exist...');
    
    try {
      // Create text search index
      await Skill.collection.createIndex({
        name: 'text',
        description: 'text',
        category: 'text',
        keySkillAreas: 'text'
      }, { name: 'skill_text_search' });
      console.log('   ✅ Text search index created');
      
      // Create other performance indexes
      await Skill.collection.createIndex({ category: 1, trending: -1 }, { name: 'category_trending' });
      await Skill.collection.createIndex({ status: 1 }, { name: 'status' });
      await Skill.collection.createIndex({ isLLMGenerated: 1 }, { name: 'llm_generated' });
      await Skill.collection.createIndex({ aliases: 1 }, { name: 'aliases' });
      await Skill.collection.createIndex({ searchTags: 1 }, { name: 'search_tags' });
      
      console.log('   ✅ Performance indexes created');
      
      // Vector search index (conditional - requires MongoDB Atlas)
      try {
        await Skill.collection.createIndex({ intentVector: 1 }, { name: 'vector_search' });
        console.log('   ✅ Vector search index created');
      } catch (vectorError) {
        console.warn('   ⚠️ Vector search index creation skipped (requires MongoDB Atlas with vector search)');
      }
      
    } catch (indexError) {
      console.warn('   ⚠️ Some indexes could not be created:', indexError.message);
    }
    
    console.log('\n');
    
    // ─── Step 4: Validation & Summary ────────────────────
    console.log('🔍 Step 4: Running validation checks...');
    
    const migratedSkills = await Skill.find({});
    const stats = {
      total: migratedSkills.length,
      hasEmbeddings: migratedSkills.filter(s => s.intentVector && s.intentVector.length > 0).length,
      hasAliases: migratedSkills.filter(s => s.aliases && s.aliases.length > 0).length,
      hasLevels: migratedSkills.filter(s => s.levels && s.levels.length > 0).length,
      isLLMGenerated: migratedSkills.filter(s => s.isLLMGenerated).length,
      hasChartFeature: migratedSkills.filter(s => s.features?.hasChat).length
    };
    
    console.log('\n📊 Migration Summary:');
    console.log(`   Total Skills: ${stats.total}`);
    console.log(`   With Embeddings: ${stats.hasEmbeddings}`);
    console.log(`   With Aliases: ${stats.hasAliases}`);
    console.log(`   With Enhanced Levels: ${stats.hasLevels}`);
    console.log(`   LLM Generated: ${stats.isLLMGenerated}`);
    console.log(`   Chat Enabled: ${stats.hasChartFeature}`);
    
    console.log('\n🎉 Skill Learning Module migration completed successfully!\n');
    
    console.log('📝 Next Steps:');
    console.log('   1. Configure embedding service (OpenAI API key) for semantic search');
    console.log('   2. Set up YouTube API key for resource fetching');
    console.log('   3. Configure MongoDB Atlas vector search index if using advanced semantic search');
    console.log('   4. Test skill analysis endpoint: POST /api/skills/analyze');
    console.log('   5. Test skill chat endpoint: POST /api/skills/:id/chat\n');
    
  } catch (error) {
    console.error('❌ Migration failed:', error);
    throw error;
  } finally {
    await mongoose.connection.close();
    console.log('🔌 Database connection closed');
  }
};

// ─── Helper Functions ─────────────────────────────────

function generateSkillAliases(skillName) {
  const normalized = skillName.toLowerCase().trim();
  const aliases = [normalized];
  
  // Add programming/development variants
  const words = normalized.split(/\s+/);
  if (!words.some(w => ['programming', 'development', 'dev'].includes(w))) {
    aliases.push(`${normalized} programming`);
    aliases.push(`${normalized} development`);
  }
  
  // Add learn/master variants
  aliases.push(`learn ${normalized}`);
  
  // Add common abbreviations
  const techMappings = {
    'javascript': ['js', 'ecmascript'],
    'typescript': ['ts'],
    'python': ['py'],
    'machine learning': ['ml', 'artificial intelligence', 'ai'],
    'web development': ['web dev', 'frontend', 'backend']
  };
  
  Object.entries(techMappings).forEach(([key, values]) => {
    if (normalized.includes(key)) {
      aliases.push(...values);
    }
  });
  
  return [...new Set(aliases)];
}

function generateSearchTags(skill) {
  const tags = [
    skill.category.toLowerCase(),
    skill.name.toLowerCase()
  ];
  
  // Add level tags
  tags.push('beginner', 'intermediate', 'advanced');
  
  // Add technology tags based on name
  const techKeywords = [
    'programming', 'coding', 'development', 'web', 'mobile',
    'data', 'machine learning', 'ai', 'database', 'cloud'
  ];
  
  techKeywords.forEach(keyword => {
    if (skill.name.toLowerCase().includes(keyword) || 
        skill.description.toLowerCase().includes(keyword)) {
      tags.push(keyword);
    }
  });
  
  return [...new Set(tags)];
}

function generateKeySkillAreas(skill) {
  const areas = [];
  
  // Extract from skill name and description
  const text = `${skill.name} ${skill.description}`.toLowerCase();
  
  const possibleAreas = {
    'Frontend Development': ['frontend', 'react', 'vue', 'angular', 'html', 'css', 'javascript'],
    'Backend Development': ['backend', 'server', 'api', 'node', 'express', 'django', 'flask'],
    'Data Science': ['data', 'analytics', 'visualization', 'statistics'],
    'Machine Learning': ['machine learning', 'ml', 'ai', 'neural networks', 'deep learning'],
    'Mobile Development': ['mobile', 'ios', 'android', 'react native', 'flutter'],
    'Database': ['database', 'sql', 'mongodb', 'postgresql'],
    'DevOps': ['devops', 'docker', 'kubernetes', 'deployment', 'ci/cd'],
    'Programming Fundamentals': ['programming', 'coding', 'algorithms', 'data structures']
  };
  
  Object.entries(possibleAreas).forEach(([area, keywords]) => {
    if (keywords.some(keyword => text.includes(keyword))) {
      areas.push(area);
    }
  });
  
  return areas.length > 0 ? areas : ['Programming'];
}

// Run migration if called directly
if (require.main === module) {
  migrateLegacySkills()
    .then(() => process.exit(0))
    .catch(error => {
      console.error('Migration failed:', error);
      process.exit(1);
    });
}

module.exports = {
  migrateLegacySkills,
  generateSkillAliases,
  generateSearchTags,
  generateKeySkillAreas
};