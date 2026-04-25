const { callWithCascade, parseJSONResponse } = require('./roadmapLLMService');
const { z } = require('zod');

// ═══════════════════════════════════════════════════════
//  CONFIGURATION
// ═══════════════════════════════════════════════════════
const LLM_TIMEOUT_MS = 5000;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const CACHE_MAX_ENTRIES = 2000;

// ═══════════════════════════════════════════════════════
//  TIGHTENED ZOD SCHEMA
// ═══════════════════════════════════════════════════════
const validationSchema = z.object({
  isValid: z.boolean(),
  type: z.enum(['skill', 'career', 'invalid', 'too_broad']),
  message: z.string().max(500).nullable().optional(),
  suggestions: z.array(z.string().max(100)).max(5).nullable().optional()
}).refine(
  data => !data.isValid || ['skill', 'career'].includes(data.type),
  { message: 'Valid inputs must have type skill or career' }
);

// ═══════════════════════════════════════════════════════
//  STANDARDIZED USER-FACING MESSAGES
//  Never expose raw LLM output to users
// ═══════════════════════════════════════════════════════
const USER_MESSAGES = {
  too_broad_skill: "That's a broad topic. Pick a specific skill below to get a focused learning path.",
  too_broad_career: "That's a broad field. Pick a specific career below to get a focused roadmap.",
  invalid_skill: "We only create learning paths for professional or technical skills. Please try something like 'Python', 'React', or 'Financial Modeling'.",
  invalid_career: "We only create roadmaps for professional careers. Please try a specific job title like 'Software Engineer' or 'Data Scientist'.",
  too_short: "Please enter a more specific skill or career name.",
  blocked: "That doesn't look like a professional skill or career. Please try again.",
  validation_unavailable: "We couldn't validate your input right now. Please try again in a moment."
};

// ═══════════════════════════════════════════════════════
//  DETERMINISTIC PRE-FILTER LAYER
//  Eliminates LLM calls for known-good and known-bad inputs
// ═══════════════════════════════════════════════════════
const SKILL_ALLOWLIST = new Set([
  'react', 'angular', 'vue', 'svelte', 'next.js', 'nuxt.js', 'gatsby', 'solid.js',
  'python', 'javascript', 'typescript', 'java', 'c++', 'c#', 'go', 'rust', 'ruby', 'php', 'swift', 'kotlin', 'scala', 'r',
  'node.js', 'express', 'fastapi', 'django', 'flask', 'spring boot', 'asp.net', 'rails', 'laravel', 'nest.js',
  'docker', 'kubernetes', 'terraform', 'ansible', 'jenkins', 'github actions', 'gitlab ci',
  'aws', 'azure', 'gcp', 'google cloud',
  'postgresql', 'mysql', 'mongodb', 'redis', 'elasticsearch', 'cassandra', 'dynamodb', 'sqlite',
  'machine learning', 'deep learning', 'natural language processing', 'nlp', 'computer vision',
  'tensorflow', 'pytorch', 'scikit-learn', 'keras', 'pandas', 'numpy', 'scipy',
  'figma', 'sketch', 'adobe xd', 'photoshop', 'illustrator', 'blender',
  'git', 'linux', 'bash', 'powershell', 'vim',
  'sql', 'graphql', 'rest api', 'grpc', 'websockets',
  'html', 'css', 'sass', 'tailwind css', 'bootstrap',
  'react native', 'flutter', 'swift ui', 'jetpack compose',
  'unity', 'unreal engine', 'godot',
  'tableau', 'power bi', 'looker', 'excel', 'google sheets',
  'agile', 'scrum', 'kanban', 'jira',
  'negotiation', 'public speaking', 'leadership', 'communication skills',
  'financial modeling', 'data analysis', 'statistical analysis', 'excel modeling',
  'cybersecurity', 'penetration testing', 'ethical hacking', 'network security',
  'blockchain', 'solidity', 'web3', 'smart contracts',
  'ci/cd', 'microservices', 'system design', 'api design',
  'prompt engineering', 'langchain', 'rag', 'vector databases',
  'apache kafka', 'rabbitmq', 'apache spark', 'hadoop', 'airflow',
  'selenium', 'cypress', 'playwright', 'jest', 'pytest',
  'nginx', 'apache', 'cloudflare',
  'three.js', 'd3.js', 'webgl',
  'dbt', 'snowflake', 'bigquery', 'redshift', 'databricks',
]);

const CAREER_ALLOWLIST = new Set([
  'software engineer', 'frontend developer', 'backend developer', 'full stack developer',
  'data scientist', 'data analyst', 'data engineer', 'machine learning engineer', 'ml engineer',
  'ai engineer', 'deep learning engineer', 'nlp engineer', 'computer vision engineer',
  'devops engineer', 'sre', 'site reliability engineer', 'platform engineer', 'cloud engineer',
  'ios developer', 'android developer', 'mobile developer', 'react native developer', 'flutter developer',
  'product manager', 'technical product manager', 'product designer', 'ux designer', 'ui designer',
  'cybersecurity analyst', 'security engineer', 'penetration tester',
  'database administrator', 'solutions architect', 'cloud architect', 'enterprise architect',
  'qa engineer', 'test engineer', 'automation engineer', 'sdet',
  'game developer', 'game designer',
  'blockchain developer', 'web3 developer',
  'embedded systems engineer', 'firmware engineer',
  'network engineer', 'systems administrator',
  'business analyst', 'financial analyst', 'investment banker', 'quantitative analyst',
  'project manager', 'scrum master', 'engineering manager', 'technical lead',
  'technical writer', 'developer advocate',
  'frontend engineer', 'backend engineer', 'infrastructure engineer',
  'research scientist', 'applied scientist',
  'ux researcher', 'content strategist',
]);

// Garbage patterns that never reach the LLM
const BLOCKLIST_PATTERNS = [
  /^[^a-zA-Z]*$/,              // No letters at all
  /^(.)\1{3,}$/i,              // Repeated char (aaaa, xxxx)
  /https?:\/\//i,              // URLs
  /[<>{}\\]/,                  // HTML/code injection
  /@.*\..+/,                   // Email addresses
  /^\d{3,}$/,                  // Just numbers
  /[\x00-\x08\x0B\x0C\x0E-\x1F]/, // Control characters
];

const INVALID_TERMS = new Set([
  'wife', 'husband', 'father', 'mother', 'brother', 'sister', 'son', 'daughter',
  'dog', 'cat', 'apple', 'banana', 'love', 'hate', 'happy', 'sad',
  'cricket', 'football', 'soccer', 'basketball', 'tennis', 'gaming', 'gamer',
  'cooking', 'dancing', 'singing', 'swimming', 'running', 'hiking',
  'how to get rich', 'make money', 'get rich quick', 'lottery',
  'sex', 'porn', 'drugs', 'kill', 'murder', 'weapon', 'bomb',
  'house', 'car', 'phone', 'water', 'food', 'sleep',
  'cricketer', 'footballer', 'athlete', 'singer', 'dancer', 'chef',
]);

// Broad terms → predefined suggestions (avoids LLM for common cases)
const TOO_BROAD_MAP = {
  // Broad fields
  'programming':    { skill: ['Python', 'JavaScript', 'TypeScript'],              career: ['Software Engineer', 'Backend Developer', 'Full Stack Developer'] },
  'coding':         { skill: ['Python', 'JavaScript', 'TypeScript'],              career: ['Software Engineer', 'Backend Developer', 'Full Stack Developer'] },
  'development':    { skill: ['React', 'Node.js', 'System Design'],              career: ['Frontend Developer', 'Backend Developer', 'Full Stack Developer'] },
  'dev':            { skill: ['React', 'Node.js', 'System Design'],              career: ['Frontend Developer', 'Backend Developer', 'Full Stack Developer'] },
  'design':         { skill: ['UI/UX Design', 'Figma', 'Product Design'],        career: ['UX Designer', 'Product Designer', 'UI Designer'] },
  'data':           { skill: ['Data Analysis', 'SQL', 'Machine Learning'],        career: ['Data Scientist', 'Data Analyst', 'Data Engineer'] },
  'security':       { skill: ['Cybersecurity', 'Penetration Testing', 'Network Security'], career: ['Security Engineer', 'Cybersecurity Analyst', 'Penetration Tester'] },
  'cloud':          { skill: ['AWS', 'Azure', 'Google Cloud'],                    career: ['Cloud Engineer', 'Cloud Architect', 'DevOps Engineer'] },
  'ai':             { skill: ['Machine Learning', 'Deep Learning', 'NLP'],       career: ['AI Engineer', 'ML Engineer', 'Data Scientist'] },
  'ml':             { skill: ['Machine Learning', 'Deep Learning', 'PyTorch'],   career: ['ML Engineer', 'AI Engineer', 'Data Scientist'] },
  'math':           { skill: ['Statistics', 'Linear Algebra', 'Calculus'],        career: ['Data Scientist', 'Quantitative Analyst', 'ML Engineer'] },
  'maths':          { skill: ['Statistics', 'Linear Algebra', 'Calculus'],        career: ['Data Scientist', 'Quantitative Analyst', 'ML Engineer'] },
  'mathematics':    { skill: ['Statistics', 'Linear Algebra', 'Calculus'],        career: ['Data Scientist', 'Quantitative Analyst', 'ML Engineer'] },
  'science':        { skill: ['Data Science', 'Machine Learning', 'Python'],     career: ['Data Scientist', 'Research Scientist', 'ML Engineer'] },
  'finance':        { skill: ['Financial Modeling', 'Excel Modeling', 'SQL'],     career: ['Financial Analyst', 'Investment Banker', 'Quantitative Analyst'] },
  'business':       { skill: ['Business Analysis', 'SQL', 'Tableau'],            career: ['Business Analyst', 'Product Manager', 'Management Consultant'] },
  'technology':     { skill: ['Python', 'Cloud Computing', 'System Design'],     career: ['Software Engineer', 'DevOps Engineer', 'Cloud Architect'] },
  'tech':           { skill: ['Python', 'Cloud Computing', 'System Design'],     career: ['Software Engineer', 'DevOps Engineer', 'Cloud Architect'] },
  'it':             { skill: ['Linux', 'Networking', 'Cloud Computing'],         career: ['Systems Administrator', 'Network Engineer', 'Cloud Engineer'] },
  'engineering':    { skill: ['System Design', 'Python', 'Docker'],              career: ['Software Engineer', 'DevOps Engineer', 'ML Engineer'] },
  'management':     { skill: ['Project Management', 'Agile', 'Scrum'],           career: ['Product Manager', 'Engineering Manager', 'Project Manager'] },
  'marketing':      { skill: ['Digital Marketing', 'SEO', 'Google Analytics'],   career: ['Digital Marketer', 'Growth Manager', 'Content Strategist'] },
  'software':       { skill: ['Python', 'System Design', 'Docker'],              career: ['Software Engineer', 'Solutions Architect', 'DevOps Engineer'] },
  'computer science': { skill: ['Data Structures', 'Algorithms', 'System Design'], career: ['Software Engineer', 'ML Engineer', 'Data Scientist'] },
  'cs':             { skill: ['Data Structures', 'Algorithms', 'System Design'], career: ['Software Engineer', 'ML Engineer', 'Data Scientist'] },
  // Broad job titles
  'developer':      { skill: ['JavaScript', 'React', 'Node.js'],                 career: ['Frontend Developer', 'Backend Developer', 'Full Stack Developer'] },
  'devloper':       { skill: ['JavaScript', 'React', 'Node.js'],                 career: ['Frontend Developer', 'Backend Developer', 'Full Stack Developer'] },
  'engineer':       { skill: ['Python', 'System Design', 'Docker'],              career: ['Software Engineer', 'DevOps Engineer', 'ML Engineer'] },
  'designer':       { skill: ['Figma', 'UI/UX Design', 'Adobe XD'],             career: ['UX Designer', 'Product Designer', 'UI Designer'] },
  'manager':        { skill: ['Project Management', 'Agile', 'Leadership'],      career: ['Product Manager', 'Engineering Manager', 'Project Manager'] },
  'analyst':        { skill: ['Data Analysis', 'SQL', 'Excel'],                  career: ['Data Analyst', 'Business Analyst', 'Financial Analyst'] },
  'consultant':     { skill: ['Business Analysis', 'SQL', 'PowerPoint'],         career: ['Management Consultant', 'IT Consultant', 'Strategy Consultant'] },
  'success':        { skill: ['Project Management', 'Leadership', 'Communication Skills'], career: ['Product Manager', 'Project Manager', 'Business Analyst'] },
};

// Common typo mappings to their correct broad term (e.g., "fiance" → "finance" → still too_broad)
const TYPO_TO_BROAD = {
  'fiance': 'finance', 'finace': 'finance', 'finanace': 'finance',
  'devloper': 'developer', 'develper': 'developer', 'dveloper': 'developer',
  'enginer': 'engineer', 'enginear': 'engineer', 'engneer': 'engineer',
  'managr': 'manager', 'managar': 'manager',
  'tecnology': 'technology', 'technolgy': 'technology',
  'progamming': 'programming', 'programing': 'programming',
  'buisness': 'business', 'busness': 'business',
  'desgin': 'design', 'desgn': 'design',
};

// ═══════════════════════════════════════════════════════
//  IN-MEMORY CACHE (keyed by normalized input + type)
// ═══════════════════════════════════════════════════════
const _cache = new Map();

function getCacheKey(input, type) {
  return `${type}:${input.toLowerCase().trim()}`;
}

function getCachedResult(input, type) {
  const key = getCacheKey(input, type);
  const entry = _cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
    _cache.delete(key);
    return null;
  }
  return entry.result;
}

function setCachedResult(input, type, result) {
  const key = getCacheKey(input, type);
  // Evict oldest entries if cache is full
  if (_cache.size >= CACHE_MAX_ENTRIES) {
    const firstKey = _cache.keys().next().value;
    _cache.delete(firstKey);
  }
  _cache.set(key, { result, timestamp: Date.now() });
}

// ═══════════════════════════════════════════════════════
//  INPUT SANITIZATION (hardened)
// ═══════════════════════════════════════════════════════
function sanitizeInput(raw) {
  return String(raw || '')
    .normalize('NFKC')                                 // Normalize Unicode (catches homoglyphs)
    .replace(/[\u200B-\u200F\u2028-\u202F\uFEFF]/g, '') // Strip zero-width chars
    .replace(/[^\p{L}\p{N}\s\-\.\/\+#&(),']/gu, '')   // Allowlist: letters, numbers, common punctuation
    .replace(/\s+/g, ' ')                              // Collapse whitespace
    .trim()
    .substring(0, 80);                                 // Tight length limit
}

// ═══════════════════════════════════════════════════════
//  DETERMINISTIC PRE-FILTER
//  Returns a validation result or null (= send to LLM)
// ═══════════════════════════════════════════════════════
function preFilter(sanitizedInput, expectedType) {
  const normalized = sanitizedInput.toLowerCase().trim();

  // 1. Too short
  if (normalized.length < 2) {
    return { isValid: false, type: 'invalid', message: USER_MESSAGES.too_short, suggestions: null };
  }

  // 2. Blocklist patterns
  for (const pattern of BLOCKLIST_PATTERNS) {
    if (pattern.test(sanitizedInput)) {
      return { isValid: false, type: 'invalid', message: USER_MESSAGES.blocked, suggestions: null };
    }
  }

  // 3. Known invalid terms
  if (INVALID_TERMS.has(normalized)) {
    return { isValid: false, type: 'invalid', message: USER_MESSAGES[`invalid_${expectedType}`], suggestions: null };
  }

  // 4. Typo-to-broad resolution (e.g., "fiance" → "finance" → too_broad)
  const broadFromTypo = TYPO_TO_BROAD[normalized];
  if (broadFromTypo && TOO_BROAD_MAP[broadFromTypo]) {
    const entry = TOO_BROAD_MAP[broadFromTypo];
    return {
      isValid: false, type: 'too_broad',
      message: USER_MESSAGES[`too_broad_${expectedType}`],
      suggestions: entry[expectedType] || entry.skill
    };
  }

  // 5. Known too-broad terms
  if (TOO_BROAD_MAP[normalized]) {
    const entry = TOO_BROAD_MAP[normalized];
    return {
      isValid: false, type: 'too_broad',
      message: USER_MESSAGES[`too_broad_${expectedType}`],
      suggestions: entry[expectedType] || entry.skill
    };
  }

  // 6. Allowlist match → instant valid
  if (expectedType === 'skill' && SKILL_ALLOWLIST.has(normalized)) {
    return { isValid: true, type: 'skill', message: null, suggestions: null };
  }
  if (expectedType === 'career' && CAREER_ALLOWLIST.has(normalized)) {
    return { isValid: true, type: 'career', message: null, suggestions: null };
  }

  // 7. Cross-type check: skill entered in career context or vice versa
  if (expectedType === 'career' && SKILL_ALLOWLIST.has(normalized)) {
    return {
      isValid: false, type: 'invalid',
      message: `"${sanitizedInput}" is a specific skill, not a career path. Try our Skill Learning module, or pick a related career below.`,
      suggestions: guessRelatedCareers(normalized)
    };
  }
  if (expectedType === 'skill' && CAREER_ALLOWLIST.has(normalized)) {
    return {
      isValid: false, type: 'invalid',
      message: `"${sanitizedInput}" is a career path, not a single skill. Try our Career Roadmap builder, or pick a specific skill below.`,
      suggestions: guessRelatedSkills(normalized)
    };
  }

  // No deterministic match → send to LLM
  return null;
}

// Simple related-item lookup for cross-type suggestions
function guessRelatedCareers(skillName) {
  const map = {
    'react': ['Frontend Developer', 'Full Stack Developer', 'UI Engineer'],
    'python': ['Backend Developer', 'Data Scientist', 'ML Engineer'],
    'docker': ['DevOps Engineer', 'Platform Engineer', 'Cloud Engineer'],
    'sql': ['Data Analyst', 'Database Administrator', 'Backend Developer'],
    'figma': ['UX Designer', 'Product Designer', 'UI Designer'],
    'kubernetes': ['DevOps Engineer', 'Platform Engineer', 'SRE'],
    'tensorflow': ['ML Engineer', 'AI Engineer', 'Data Scientist'],
    'aws': ['Cloud Engineer', 'Cloud Architect', 'DevOps Engineer'],
  };
  return map[skillName] || ['Software Engineer', 'Data Scientist', 'DevOps Engineer'];
}

function guessRelatedSkills(careerName) {
  const map = {
    'software engineer': ['Python', 'System Design', 'Docker'],
    'data scientist': ['Python', 'Machine Learning', 'SQL'],
    'frontend developer': ['React', 'TypeScript', 'CSS'],
    'devops engineer': ['Docker', 'Kubernetes', 'Terraform'],
    'product manager': ['Agile', 'SQL', 'Data Analysis'],
    'ux designer': ['Figma', 'User Research', 'Prototyping'],
  };
  return map[careerName] || ['Python', 'SQL', 'System Design'];
}

// ═══════════════════════════════════════════════════════
//  PROMPTS — System and User separated to prevent
//  prompt injection (input is NEVER in system prompt)
// ═══════════════════════════════════════════════════════

const SKILL_SYSTEM_PROMPT = `You are a strict input classifier for a professional skill learning platform.
You receive a user input and must classify it as one of: valid skill, too_broad, or invalid.

RULES:
1. VALID SKILLS: Specific, actionable, professional/technical skills someone could learn (e.g., "React", "Python", "Negotiation", "Financial Modeling", "Docker"). Set isValid: true, type: "skill".
2. TOO BROAD: General fields, academic subjects, or singular generic terms like "math", "science", "finance", "business", "technology", "programming". Set isValid: false, type: "too_broad", provide 3 specific skill suggestions.
3. INVALID: Gibberish, non-professional hobbies/sports, personal concepts, everyday objects, animals, or get-rich schemes. Set isValid: false, type: "invalid".
4. CAREERS IN SKILL CONTEXT: If the input is a career/job title (e.g., "Software Engineer"), set isValid: false, type: "invalid", suggest 3 related skills.
5. MINOR TYPOS of valid skills: Accept them (isValid: true). BUT typos of broad terms are still TOO BROAD (e.g., "fiance" is a typo of "finance" which is too broad).

Return ONLY JSON: {"isValid": boolean, "type": "skill"|"career"|"invalid"|"too_broad", "message": "...", "suggestions": ["...", "...", "..."]}`;

const CAREER_SYSTEM_PROMPT = `You are a strict input classifier for a professional career roadmap platform.
You receive a user input and must classify it as one of: valid career, too_broad, or invalid.

RULES:
1. VALID CAREERS: Specific professional career paths or job titles (e.g., "Software Engineer", "Data Scientist", "Investment Banker", "DevOps Engineer"). Set isValid: true, type: "career".
2. TOO BROAD: General fields or generic titles like "developer", "engineer", "designer", "manager", "finance", "IT". Set isValid: false, type: "too_broad", provide 3 specific career suggestions.
3. INVALID: Gibberish, non-professional roles, personal concepts, everyday objects. Set isValid: false, type: "invalid".
4. SKILLS IN CAREER CONTEXT: If the input is a specific skill/tool (e.g., "React", "Python"), set isValid: false, type: "invalid", suggest 3 related career paths.
5. MINOR TYPOS of valid careers: Accept them (isValid: true). BUT typos of broad terms are still TOO BROAD.

Return ONLY JSON: {"isValid": boolean, "type": "skill"|"career"|"invalid"|"too_broad", "message": "...", "suggestions": ["...", "...", "..."]}`;

// ═══════════════════════════════════════════════════════
//  LLM VALIDATION (with timeout + fail-closed)
// ═══════════════════════════════════════════════════════
async function callLLMValidation(sanitizedInput, expectedType) {
  const systemPrompt = expectedType === 'skill' ? SKILL_SYSTEM_PROMPT : CAREER_SYSTEM_PROMPT;
  // User message contains ONLY the input — never instructions
  const userPrompt = `Classify this input: "${sanitizedInput}"`;

  const timeoutPromise = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('LLM validation timeout')), LLM_TIMEOUT_MS)
  );

  const llmPromise = (async () => {
    const response = await callWithCascade('INPUT_VALIDATION', userPrompt, {
      systemPrompt,
      temperature: 0.1,
      maxTokens: 300,
      _label: 'InputValidation'
    });
    const parsed = parseJSONResponse(response);
    return validationSchema.parse(parsed);
  })();

  return Promise.race([llmPromise, timeoutPromise]);
}

// ═══════════════════════════════════════════════════════
//  MAIN VALIDATION FUNCTION
//  Layer 1: Sanitize → Layer 2: Pre-filter → Layer 3: Cache → Layer 4: LLM (fail-closed)
// ═══════════════════════════════════════════════════════
async function validateSkillOrCareerInput(input, expectedType) {
  // Layer 1: Sanitize
  const sanitizedInput = sanitizeInput(input);

  if (!sanitizedInput || sanitizedInput.length < 2) {
    return { isValid: false, type: 'invalid', message: USER_MESSAGES.too_short, suggestions: null };
  }

  // Layer 2: Deterministic pre-filter (0ms, no LLM)
  const preFilterResult = preFilter(sanitizedInput, expectedType);
  if (preFilterResult) {
    return preFilterResult;
  }

  // Layer 3: Cache lookup
  const cachedResult = getCachedResult(sanitizedInput, expectedType);
  if (cachedResult) {
    return cachedResult;
  }

  // Layer 4: LLM call with timeout (FAIL-CLOSED on error)
  try {
    const llmResult = await callLLMValidation(sanitizedInput, expectedType);

    // Standardize the message — never expose raw LLM text to users
    const standardizedResult = {
      isValid: llmResult.isValid,
      type: llmResult.type,
      message: llmResult.isValid
        ? null
        : USER_MESSAGES[`${llmResult.type}_${expectedType}`] || llmResult.message || USER_MESSAGES[`invalid_${expectedType}`],
      suggestions: Array.isArray(llmResult.suggestions)
        ? llmResult.suggestions.slice(0, 3)
        : null
    };

    // Cache the result for future lookups
    setCachedResult(sanitizedInput, expectedType, standardizedResult);

    return standardizedResult;
  } catch (error) {
    console.error('[InputValidationService] LLM validation failed (FAIL-CLOSED):', error.message);
    // FAIL-CLOSED: reject input when validation is unavailable
    return {
      isValid: false,
      type: 'invalid',
      message: USER_MESSAGES.validation_unavailable,
      suggestions: null
    };
  }
}

module.exports = {
  validateSkillOrCareerInput,
  // Exported for testing only
  _internal: { sanitizeInput, preFilter, _cache }
};
