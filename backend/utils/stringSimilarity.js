/**
 * String Utilities for Career Search
 * Helper functions for generating search tags and normalizing career names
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
  generateSearchTags,
  normalize
};
