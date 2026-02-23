/**
 * String Utilities for Career Search
 * Helper functions for generating search tags, normalizing career names,
 * and safe regex construction for tool matching.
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
 * Escape special regex characters in a string.
 * Essential for safe word-boundary matching on tool names
 * that contain special chars (e.g., "C++", "C#/.NET", "D3.js").
 * 
 * @param {string} str - String to escape
 * @returns {string} Regex-safe string
 */
const escapeRegExp = (str) => {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

/**
 * Check if two tool names match using word boundaries instead of naive substring.
 * Prevents "Java" matching "JavaScript", "Go" matching "Google Analytics", etc.
 * 
 * @param {string} toolA - First tool name (lowercased)
 * @param {string} toolB - Second tool name (lowercased)
 * @returns {boolean} True if one is a word-boundary match within the other
 */
const isWordBoundaryMatch = (toolA, toolB) => {
  if (toolA === toolB) return true;
  
  // Don't attempt substring matching on very short strings (< 3 chars)
  // to prevent "Go" matching "Google", "C" matching "CSS", etc.
  const shorter = toolA.length <= toolB.length ? toolA : toolB;
  const longer = toolA.length <= toolB.length ? toolB : toolA;
  
  if (shorter.length < 3) return false;
  
  try {
    const regex = new RegExp(`\\b${escapeRegExp(shorter)}\\b`, 'i');
    return regex.test(longer);
  } catch {
    // If regex construction fails (unusual chars), fall back to exact match
    return false;
  }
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
  normalize,
  escapeRegExp,
  isWordBoundaryMatch
};
