const stringSimilarity = require('string-similarity');
const CareerRoadmapConfiguration = require('../models/CareerRoadmapConfiguration');

/**
 * String Similarity Utilities
 * Handles fuzzy matching for career names to handle typos and variations
 */

/**
 * Normalize a career name for comparison
 * @param {string} name - Career name to normalize
 * @returns {string} Normalized name
 */
const normalize = (name) => {
  return name
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ') // Normalize multiple spaces
    .replace(/[^\w\s]/g, ''); // Remove special characters
};

/**
 * Finds the closest matching career configuration in the database
 * Uses fuzzy string matching to handle typos
 * 
 * @param {string} userInput - User's input career name (potentially misspelled)
 * @returns {Object|null} CareerRoadmapConfiguration document or null
 */
const findCareerInCache = async (userInput) => {
  const normalizedInput = normalize(userInput);

  // 1. Try Exact Match (Fastest - O(1) with index)
  const exact = await CareerRoadmapConfiguration.findOne({ 
    canonicalName: { $regex: new RegExp(`^${userInput}$`, 'i') } 
  });
  
  if (exact) {
    console.log(`✅ [Exact Match] Found: ${exact.canonicalName}`);
    // Increment usage counter
    exact.usageCount += 1;
    await exact.save();
    return exact;
  }

  // 2. Try Search Tags (Alternative names)
  const tagMatch = await CareerRoadmapConfiguration.findOne({
    searchTags: { $regex: new RegExp(`^${normalizedInput}$`, 'i') }
  });
  
  if (tagMatch) {
    console.log(`✅ [Tag Match] Found: ${tagMatch.canonicalName}`);
    tagMatch.usageCount += 1;
    await tagMatch.save();
    return tagMatch;
  }

  // 3. Fuzzy Match (Handle typos - O(n) but cached careers should be < 1000)
  const allCareers = await CareerRoadmapConfiguration.find({});
  
  if (allCareers.length === 0) {
    console.log('📭 [Cache Empty] No careers in database yet');
    return null;
  }

  // Build list of all searchable names
  const searchableNames = [];
  const careerMap = new Map();
  
  allCareers.forEach(career => {
    searchableNames.push(career.canonicalName);
    careerMap.set(career.canonicalName, career);
    
    // Also add search tags
    if (career.searchTags && career.searchTags.length > 0) {
      career.searchTags.forEach(tag => {
        searchableNames.push(tag);
        careerMap.set(tag, career);
      });
    }
  });

  // Find best match using Levenshtein distance
  const matches = stringSimilarity.findBestMatch(normalizedInput, 
    searchableNames.map(n => normalize(n))
  );
  
  const bestMatch = matches.bestMatch;
  const threshold = 0.7; // 70% similarity required

  if (bestMatch.rating >= threshold) {
    const matchedName = searchableNames[matches.bestMatchIndex];
    const career = careerMap.get(matchedName);
    
    console.log(`⚡ [Fuzzy Match] "${userInput}" -> "${career.canonicalName}" (${(bestMatch.rating * 100).toFixed(1)}% similar)`);
    
    // Use $inc to safely increment, handles undefined/null
    career.usageCount = (career.usageCount || 0) + 1;
    await career.save();
    
    return career;
  }

  console.log(`❌ [No Match] "${userInput}" - Best was ${(bestMatch.rating * 100).toFixed(1)}% similar (threshold: ${threshold * 100}%)`);
  return null;
};

/**
 * Generate search tags for a career name
 * Creates variations and common misspellings
 * 
 * @param {string} canonicalName - Correct career name
 * @returns {Array<string>} Array of search tags
 */
const generateSearchTags = (canonicalName) => {
  const tags = [];
  const normalized = normalize(canonicalName);
  
  // Add lowercase version
  tags.push(normalized);
  
  // Add without spaces (e.g., "DevOps" -> "devops")
  tags.push(normalized.replace(/\s+/g, ''));
  
  // Add common variations
  if (normalized.includes('developer')) {
    tags.push(normalized.replace('developer', 'dev'));
    tags.push(normalized.replace('developer', 'engineer'));
  }
  
  if (normalized.includes('engineer')) {
    tags.push(normalized.replace('engineer', 'dev'));
    tags.push(normalized.replace('engineer', 'developer'));
  }
  
  // Remove duplicates
  return [...new Set(tags)];
};

module.exports = {
  findCareerInCache,
  generateSearchTags,
  normalize
};
