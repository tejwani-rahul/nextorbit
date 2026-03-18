const { z } = require('zod');

/**
 * Career Configuration Zod Schemas
 * 
 * Two schemas for the 2-pass LLM pipeline:
 * 1. generatorOutputSchema — validates Pass 1 (creative generation)
 * 2. validatorOutputSchema — validates Pass 2 (validation + enrichment)
 * 3. finalConfigSchema — validates the merged result before DB save
 * 
 * These replace the ad-hoc `if (!analysis.canonicalName)` checks
 * with deterministic, detailed error messages.
 */

// ─── Shared Primitives ───────────────────────────────

const nonEmptyString = z.string().min(1, 'Must be a non-empty string');

const toolListSchema = z.array(nonEmptyString).min(1, 'Must contain at least 1 tool');

// ─── Pass 1: Generator Output ────────────────────────
// What the "Career Architect" LLM returns

const generatorOutputSchema = z.object({
  canonicalName: nonEmptyString,
  description: z.string().min(10, 'Description must be at least 10 characters'),
  
  fundamentals: z.array(nonEmptyString)
    .min(6, 'Must have at least 6 fundamentals')
    .max(12, 'Too many fundamentals (max 12) — keep it focused'),

  domains: z.record(
    nonEmptyString,       // domain name
    z.array(nonEmptyString).min(4, 'Each domain must have at least 4 tools')
  ).refine(
    (d) => Object.keys(d).length >= 8,
    { message: 'Must have at least 8 domains' }
  ).refine(
    (d) => Object.keys(d).length <= 20,
    { message: 'Too many domains (max 20) — merge related ones' }
  ),

  recommendedStacks: z.array(z.object({
    name: nonEmptyString,
    description: z.string().min(10),
    tools: toolListSchema.min(7, 'Each stack must have at least 7 tools')
  })).min(3, 'Must define exactly 3 archetype stacks')
    .max(3, 'Must define exactly 3 archetype stacks'),

  meta: z.object({
    complexity: z.string().optional(),
    popularity: z.string().optional(),
    salary_tier: z.string().optional(),
  }).passthrough().optional(),

  reasoning: z.string().min(20, 'Reasoning must explain the choices made')
}).passthrough(); // Allow extra fields the LLM might add


// ─── Pass 2: Validator/Enricher Output ───────────────
// What the "Review Board" LLM returns

const constraintSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('exclusive_group'),
    // New scoped format: list the specific competing tools
    // e.g. "Relational Databases"
    group_name: nonEmptyString.optional(),
    tools: z.array(nonEmptyString)
      .min(2, 'Exclusive group must list at least 2 competing tools')
      .optional(),
    message: nonEmptyString,
    // Legacy: domain-level exclusion (old DB records)
    target_domain: z.string().optional()
  }).refine(
    (data) => {
      const hasGroup = !!data.group_name;
      const hasTools = !!data.tools;
      const hasDomain = !!data.target_domain;

      // Legacy format: domain-only exclusion.
      if (hasDomain && !hasGroup && !hasTools) {
        return true;
      }

      // New format: require both group_name and tools.
      return hasGroup && hasTools;
    },
    {
      message: 'exclusive_group must specify either target_domain (legacy) or group_name + tools (new format)'
    }
  ),
  z.object({
    type: z.literal('requires_tool'),
    trigger_tool: nonEmptyString,
    required_tools: z.array(nonEmptyString).min(1),
    reason: nonEmptyString
  }),
  z.object({
    type: z.literal('incompatible_pair'),
    trigger_tool: nonEmptyString,
    incompatible_tool: nonEmptyString,
    reason: nonEmptyString
  }),
  z.object({
    type: z.literal('discouraged_pair'),
    trigger_tool: nonEmptyString,
    discouraged_tool: nonEmptyString,
    reason: nonEmptyString,
    severity: z.enum(['low', 'medium']).default('medium')
  })
]);

const validatorOutputSchema = z.object({
  // Validated/corrected fields from Pass 1
  canonicalName: nonEmptyString,
  description: z.string().min(10),
  fundamentals: z.array(nonEmptyString).min(5),

  domains: z.record(nonEmptyString, z.array(nonEmptyString).min(4, 'Each domain must have at least 4 tools'))
    .refine((d) => Object.keys(d).length >= 8, { message: 'Must have at least 8 domains' }),

  recommendedStacks: z.array(z.object({
    name: nonEmptyString,
    description: z.string().min(10),
    tools: toolListSchema.min(7, 'Each stack needs at least 7 tools')
  })).min(3),

  // NEW: Enrichment fields only generated in Pass 2
  // All tool relationships are expressed as constraints
  // Types: exclusive_group, requires_tool, incompatible_pair, discouraged_pair
  // No separate dependencies map — constraints are the single source of truth.
  constraints: z.array(constraintSchema)
    .min(8, 'Must define at least 8 constraints'),

  meta: z.object({
    complexity: z.string(),
    popularity: z.string(),
    salary_tier: z.string(),
  }).passthrough(),

  reasoning: z.string().min(20),

  // Validation report from the enricher
  validationReport: z.object({
    domainsAdded: z.array(nonEmptyString).default([]),
    toolsMoved: z.array(z.string()).default([]),
    stacksFixed: z.array(z.string()).default([]),
    warnings: z.array(z.string()).default([])
  }).optional()
}).passthrough();


// ─── Final Config Schema (merged, before DB save) ────

const finalConfigSchema = z.object({
  canonicalName: nonEmptyString,
  description: z.string().min(10),
  fundamentals: z.array(nonEmptyString).min(6),
  domains: z.record(nonEmptyString, z.array(nonEmptyString).min(4)).refine(
    (d) => Object.keys(d).length >= 8,
    { message: 'Final config must have at least 8 domains' }
  ),
  recommendedStacks: z.array(z.object({
    name: nonEmptyString,
    description: z.string().min(10),
    tools: toolListSchema.min(7)
  })).min(3),
  constraints: z.array(constraintSchema).min(8),
  meta: z.object({
    complexity: z.string(),
    popularity: z.string(),
    salary_tier: z.string()
  }).passthrough(),
  reasoning: z.string()
});


// ─── Cross-Validation Helper ─────────────────────────
// Checks that every tool referenced in stacks exists in domains

/**
 * Validates that all tools in recommendedStacks exist in domains.
 * Returns { valid, orphanedTools } 
 */
function validateStackDomainCoherence(config) {
  const allDomainTools = new Set(
    Object.values(config.domains)
      .flat()
      .map(t => t.toLowerCase().trim())
  );

  const orphanedTools = [];

  for (const stack of config.recommendedStacks) {
    for (const tool of stack.tools) {
      if (!allDomainTools.has(tool.toLowerCase().trim())) {
        orphanedTools.push({ tool, stack: stack.name });
      }
    }
  }

  return {
    valid: orphanedTools.length === 0,
    orphanedTools
  };
}

/**
 * Validates that all tools in constraints exist in domains.
 */
function validateConstraintReferences(config) {
  const allDomainTools = new Set(
    Object.values(config.domains)
      .flat()
      .map(t => t.toLowerCase().trim())
  );

  const allDomainNames = new Set(
    Object.keys(config.domains).map(d => d.toLowerCase().trim())
  );

  const issues = [];

  for (const constraint of (config.constraints || [])) {
    if (constraint.type === 'exclusive_group') {
      // New scoped format: validate each tool in the group exists in domains
      if (Array.isArray(constraint.tools) && constraint.tools.length > 0) {
        for (const tool of constraint.tools) {
          if (!allDomainTools.has(tool.toLowerCase().trim())) {
            issues.push(`exclusive_group "${constraint.group_name}" references non-existent tool: "${tool}"`);
          }
        }
      } else if (constraint.target_domain) {
        // Legacy domain-scoped format
        if (!allDomainNames.has(constraint.target_domain.toLowerCase().trim())) {
          issues.push(`exclusive_group references non-existent domain: "${constraint.target_domain}"`);
        }
      } else {
        issues.push(`exclusive_group "${constraint.group_name || '(unnamed)'}" has neither tools[] nor target_domain`);
      }
    }
    if (constraint.type === 'requires_tool') {
      if (!allDomainTools.has(constraint.trigger_tool.toLowerCase().trim())) {
        issues.push(`requires_tool trigger "${constraint.trigger_tool}" not found in domains`);
      }
    }
    if (constraint.type === 'incompatible_pair') {
      if (!allDomainTools.has(constraint.trigger_tool.toLowerCase().trim())) {
        issues.push(`incompatible_pair trigger "${constraint.trigger_tool}" not found in domains`);
      }
      if (!allDomainTools.has(constraint.incompatible_tool.toLowerCase().trim())) {
        issues.push(`incompatible_pair target "${constraint.incompatible_tool}" not found in domains`);
      }
    }
    if (constraint.type === 'discouraged_pair') {
      if (!allDomainTools.has(constraint.trigger_tool.toLowerCase().trim())) {
        issues.push(`discouraged_pair trigger "${constraint.trigger_tool}" not found in domains`);
      }
      if (!allDomainTools.has(constraint.discouraged_tool.toLowerCase().trim())) {
        issues.push(`discouraged_pair target "${constraint.discouraged_tool}" not found in domains`);
      }
    }
  }

  return { valid: issues.length === 0, issues };
}


// ─── Request Validation ──────────────────────────────

const analyzeRequestSchema = z.object({
  careerName: z.string()
    .min(2, 'Career name must be at least 2 characters')
    .max(100, 'Career name too long')
    .transform(s => s.trim()),
  selectedCareer: z.string().optional(),
  forceNew: z.boolean().optional().default(false)
});


module.exports = {
  generatorOutputSchema,
  validatorOutputSchema,
  finalConfigSchema,
  analyzeRequestSchema,
  validateStackDomainCoherence,
  validateConstraintReferences
};
