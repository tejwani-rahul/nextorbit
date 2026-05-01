const CareerRoadmapConfiguration = require('../../models/CareerRoadmapConfiguration');
const { callWithCascade, parseJSONResponse } = require('../../services/roadmapLLMService');
const { generateSearchTags, isWordBoundaryMatch } = require('../../utils/stringSimilarity');
const { semanticCareerSearch, getCareerByName } = require('../../services/semanticSearchService');
const { generateEmbedding } = require('../../utils/embeddingService');
const { getCareerTrends, extractTrendSignals } = require('../../services/TrendScoutService');
const { detectArchetype, ARCHETYPE_RULES } = require('../../utils/careerArchetypes');
const {
  generatorOutputSchema,
  validatorOutputSchema,
  finalConfigSchema,
  analyzeRequestSchema,
  validateStackDomainCoherence,
  validateConstraintReferences
} = require('../../schemas/careerConfigSchema');
const { validateSkillOrCareerInput } = require('../../services/inputValidationService');

/**
 * Career Configuration Controller
 * 
 * Responsibility: "What is this career?"
 * 
 * Pipeline (for new careers):
 *   1. TrendScout — fetch live market data (Tavily)
 *   2. Pass 1: Generator LLM — creative generation of domains, stacks, fundamentals
 *   3. Pass 2: Validator LLM — validate completeness, generate constraints & dependencies
 *   4. Zod validation — deterministic structural check
 *   5. Code-level coherence checks — orphaned tools, constraint references
 *   6. Save to MongoDB with aliases + embedding for semantic search
 * 
 * Models: CareerRoadmapConfiguration
 * Features: Semantic search, 2-pass LLM pipeline, Zod validation, embeddings
 */

// ───────────────────────────────────────────────────────
// HELPER: Format Zod errors into a readable string
// ───────────────────────────────────────────────────────
function formatZodErrors(zodError) {
  return zodError.issues
    .map(issue => `  - ${issue.path.join('.')}: ${issue.message}`)
    .join('\n');
}

// ───────────────────────────────────────────────────────
// HELPER: Serialize cached career data for API response
// ───────────────────────────────────────────────────────
function serializeCachedCareer(career, matchType, extra = {}) {
  return {
    success: true,
    data: {
      correctedName: career.canonicalName,
      description: career.description || '',
      fundamentals: career.fundamentals || [],
      domains: career.domains || {},
      dependencies: career.dependencies || {},
      recommendedStacks: career.recommendedStacks || [],
      defaultStack: career.defaultStack || [],
      meta: career.meta || {},
      reasoning: career.reasoning || '',
      isCached: true,
      matchType,
      ...extra
    }
  };
}

// ───────────────────────────────────────────────────────
// SYSTEM PROMPTS (Expertise lives here, not in user prompt)
// Dynamic Prompt Assembly (DPA): Base prompts are extended
// with archetype-specific rules at call time.
// ───────────────────────────────────────────────────────

const GENERATOR_SYSTEM_PROMPT_BASE = `You are a Principal Career Architect designing skill-tree configurations for a career learning platform.
You design configurations for ANY career — engineering, data, ML/AI, DevOps, security, cloud, product, design, management, and beyond.

The current year is ${new Date().getFullYear()}. Your tool recommendations must reflect the CURRENT state of the ecosystem, not 2-3 years ago.

OUTPUT RULES:
- Return ONLY raw JSON. No markdown, no explanations, no code fences.
- Every string must be specific and actionable — no vague placeholders.

QUALITY STANDARDS:

1. FUNDAMENTALS — conceptual knowledge the career requires BEFORE touching any tool.
   These are things you UNDERSTAND, not things you INSTALL.
   A fundamental is a concept, theory, or principle — never a tool, language, or framework name.
   Good: "Data Structures", "Linear Algebra", "Networking (TCP/IP, DNS)", "Statistical Inference"
   Bad: "Python", "React", "AWS" (these are tools, NOT fundamentals)
   Minimum 6, maximum 12. Tailor them to what THIS specific career actually requires.
   For software engineering careers, include MODERN architectural concepts where relevant:
   e.g., "Server Components & Streaming SSR", "Backend-for-Frontend (BFF) Patterns", "Edge Computing", "Event-Driven Architecture".

2. DOMAINS — the complete ecosystem of tool categories this career works with.
   YOU decide which domains are relevant. Ask yourself:
   "If I were hiring for this role, what tool categories would I expect the candidate to know?"
   Each career has a UNIQUE set of domains. Do NOT reuse a generic template.
   - Minimum 8 domains, 4-8 tools per domain. NEVER create a domain with fewer than 4 tools.
     If you can only think of 1-2 tools for a category, merge them into the closest existing domain instead.
   - Each domain MUST include the market leader AND at least one quality alternative.
   - Domain names must be SEMANTICALLY ACCURATE to their contents.
     If a domain lists specific model versions (GPT, Claude), name it "Foundation Models", not "LLM Providers".
     If a domain lists runtimes, name it "Runtimes", not "Languages".
   - ALWAYS include a "Languages" or "Core Languages" domain listing the programming/scripting languages used in this career.
     Even non-engineering careers should list languages they interact with (e.g., SQL for Data Analysts, Python for ML Engineers).
   - If a cloud platform has specific sub-services (e.g., "Vertex AI Training", "SageMaker Training"),
     list ONLY the specific sub-service name. Do NOT also list the generic platform name ("Vertex AI") separately — it adds no value and creates duplicates.
   - Think about the FULL LIFECYCLE of the career. For data/ML careers, include upstream data processing (Spark, DuckDB).
     For application-building careers, include SWE practices (testing, deployment). Cover the ENTIRE workflow, not just the glamorous middle.

3. TOOL FRESHNESS — critical for ${new Date().getFullYear()} accuracy.
   - Prefer tools that are ACTIVELY MAINTAINED and GROWING in adoption right now.
   - Do NOT include tools that have been effectively abandoned, even if historically popular.
   - If a tool has a modern replacement that is faster/better-maintained, prefer the replacement.
   - Examples of stale-vs-current:
     • Python package management: Prefer uv (Astral) over Pipenv (effectively stagnant)
     • Cross-platform mobile: Include Kotlin Multiplatform (KMP) alongside Flutter/React Native
     • Container orchestration: Docker Swarm is dead — use Kubernetes, Nomad, or ECS
     • JS runtimes: Include Bun as an alternative to Node.js where relevant
     • Internal developer platforms: Backstage, Port are critical for DevOps/Platform roles
     • For non-deep-learning ML: XGBoost, LightGBM are ESSENTIAL (not just neural network tools)
   - For legacy-heavy careers (e.g., Mobile), include BOTH modern AND legacy tools that seniors must maintain
     (e.g., Objective-C + Swift, Java + Kotlin) in the Core Languages domain.

4. RECOMMENDED STACKS — exactly 3 coherent tool selections representing real-world job profiles.
   CRITICAL: Do NOT use generic labels like "Enterprise/Startup/Cutting-Edge" for every career.
   Instead, think deeply about how THIS SPECIFIC CAREER is actually practiced differently:
   - What are the 3 most meaningful DIVISIONS in how people do this job in the real world?
   - What different contexts, goals, or constraints create genuinely different workflows?
   - Each stack: 7-12 tools. EVERY tool in a stack MUST exist in one of the domains.
   - Stacks must be internally coherent — don't mix incompatible tools/ecosystems.
   - The 3 stacks should represent MEANINGFULLY DIFFERENT approaches that reflect real job profiles.
   
   Examples of good stack differentiations by career type:
   • Engineering roles: Tech ecosystem differences (Node.js/React vs Java/Spring vs Python/Django)
   • Data Science: Context differences (Research/Academic vs Production/Engineering vs Business Analytics)
   • Product Manager: Scope differences (B2B Enterprise vs B2C Consumer vs Technical/Platform PM)
   • DevOps: Scale differences (Startup/Fast-Moving vs Enterprise/Regulated vs Multi-Cloud/Global)
   • ML Engineer: Focus differences (Training Pipeline vs Inference/Serving vs MLOps/Platform)
   
   The archetype rules in your system prompt will guide you further on what divisions make sense.
   Use stack names that are DESCRIPTIVE and SPECIFIC to how this career is practiced.

5. CAREER DIFFERENTIATION — if this career overlaps with a well-known sibling role, SHARPEN the distinction.
   The goal is that two overlapping configurations should share < 40% of their domains.
   Key distinctions:
   • AI Engineer = LLMs, agents, RAG, prompt engineering, API integrations (APPLICATION layer)
   • ML Engineer = training pipelines, feature stores, tabular ML, MLOps infrastructure (MODEL layer)
   • DevOps Engineer = CI/CD, IaC, containers, monitoring (DELIVERY layer)
   • SRE = SLIs/SLOs, error budgets, chaos engineering, incident response (RELIABILITY layer)
   • Full Stack Developer = frontend + backend + database + deployment (BREADTH)
   • Frontend Engineer = UI frameworks, state management, design systems, accessibility (DEPTH)
   Focus on what makes THIS career UNIQUE, not what it shares with neighbors.

6. META must include:
   - complexity: Low | Medium | High
   - popularity: Niche | Growing | Trending | Established
   - salary_tier: Entry | Mid | High | Elite

SELF-CHECK (do this before returning your JSON):
- Every tool in every stack MUST exist in at least one domain. If a stack tool is missing from all domains, add it to the most relevant domain.
- Every domain must have 4-8 tools. Merge small domains, split large ones.
- No fundamental should be a tool/language/framework name. Replace any that are.
- No duplicate tools across domains.
- Do NOT reference tools that you have not included in any domain.`;

/**
 * Build the Generator system prompt with archetype-specific rules.
 * The base prompt contains universal quality standards.
 * The archetype rules sharpen focus for this career category.
 */
function buildGeneratorSystemPrompt(archetype) {
  const archetypeRules = ARCHETYPE_RULES[archetype];
  if (!archetypeRules) return GENERATOR_SYSTEM_PROMPT_BASE;
  return `${GENERATOR_SYSTEM_PROMPT_BASE}\n${archetypeRules.generatorRules}`;
}


const VALIDATOR_SYSTEM_PROMPT_BASE = `You are a Senior Review Board validating a career skill-tree configuration.
The current year is ${new Date().getFullYear()}.

=== CRITICAL RULE: CONSTRAINT INTEGRITY ===
Every tool referenced in ANY constraint MUST exist in the configuration's domains.
If a tool is NOT listed in any domain, do NOT reference it in a constraint.
NEVER reference a domain category name (like "Cloud Providers") in a constraint. Only reference individual tool names (like "AWS").

CORRECT constraint (Docker exists in a "Containerization" domain):
  {"type":"requires_tool","trigger_tool":"Kubernetes","required_tools":["Docker"],"reason":"Kubernetes orchestrates Docker containers"}

WRONG constraint (Docker is NOT in any domain):
  {"type":"requires_tool","trigger_tool":"Kubernetes","required_tools":["Docker"],"reason":"..."}
  This is INVALID because Docker is not in any domain. Either add Docker to a domain first, OR do not create this constraint.

WRONG constraint (uses a domain name instead of a tool name):
  {"type":"requires_tool","trigger_tool":"Terraform","required_tools":["Cloud Providers"],"reason":"..."}
  This is INVALID. "Cloud Providers" is a domain name. Reference a specific tool like "AWS" instead.
=== END CRITICAL RULE ===

YOUR ROLE: You receive a generated career configuration and must:
1. VALIDATE domain completeness — think like a hiring manager for THIS role. If an entire skill area is missing, add it.
2. VALIDATE stack coherence — every tool in recommendedStacks MUST exist in at least one domain. Fix mismatches.
3. GENERATE constraints — rules that prevent incoherent tool combinations.
4. FIX any issues — add missing domains, move orphaned tools, correct stack membership.
5. VALIDATE fundamentals — must be concepts/theories, never tool or language names.

CONSTRAINT TYPES (use all four):
  "exclusive_group" — Pick AT MOST ONE from a SCOPED subset of directly-competing tools (NOT an entire domain).
    Fields: "group_name" (label, e.g. "Relational Databases"), "tools" (2+ competing tools), "message" (user instruction).
    GOOD: tools: ["PostgreSQL","MySQL","MariaDB"] (direct substitutes). BAD: tools: ["PostgreSQL","Redis","Elasticsearch"] (different purposes!).
    Tools with DIFFERENT sub-roles (relational vs cache vs search, unit vs E2E testing) are COMPLEMENTARY — never group them.
    A domain with 6 tools typically needs 2-3 separate exclusive_groups for different sub-purposes, not one big group.
    Litmus test: "Would a senior engineer use both in the same project?" If yes → complementary, NOT exclusive.

  "requires_tool" — Tool X literally breaks/won't build without Tool Y. Must be a real import/runtime dependency.
    GOOD: "FastAPI requires Pydantic". BAD: "LaunchDarkly requires Jira" (independent products). Competitors are never dependencies.

  "incompatible_pair" — GENUINE technical conflict: both installed causes build failures or runtime crashes (hard error, blocks user).
    Only for real conflicts like two servers on the same port. NOT for tools that merely overlap or are "redundant."
    When in doubt, use discouraged_pair instead. A false incompatible_pair blocks the user from generating a roadmap.

  "discouraged_pair" — CAN coexist but shouldn't (soft warning, user proceeds). severity: "low"|"medium".
    Use for: legacy+modern pairs, redundant-but-not-breaking combos, heavy overlap.

RULES:
- At least 8 constraints: 3+ exclusive_group, 3+ requires_tool, 0-2 incompatible_pair (only genuine conflicts; 0 is fine), 2+ discouraged_pair.
- Every tool in a constraint MUST exist in the configuration's domains.
- Stacks must not violate constraints. If X requires Y, every stack with X must include Y.

COMMON PITFALLS YOU MUST AVOID:
1. NO DUPLICATE TOOLS across domains.
2. NO SUNSET/DEPRECATED TOOLS — use current replacements.
3. STACKS MUST NOT VIOLATE CONSTRAINTS.
4. STACK NAMES MUST BE ACCURATE to the technology in the stack.
5. EVERY DOMAIN: 4-8 TOOLS. EVERY STACK: 7-12 TOOLS.
6. CONCEPTS ARE NOT TOOLS. "JSON", "REST", "HTML" are not domain tools.
7. REQUIRES_TOOL = real technical dependency (import/build). NOT "works well with." Competitors are never dependencies.
8. CAREER DIFFERENTIATION. Sibling careers (AI Eng vs ML Eng, DevOps vs SRE) should share < 40% of domains.
9. KNOWN STALE TOOLS (${new Date().getFullYear()}): Ionic/NativeScript→KMP, Docker Swarm→K8s, Pipenv→uv, Jenkins→legacy only,
   App Annie→data.ai, Clubhouse→Shortcut, Jasper/Writer→not for engineering roles.
10. AI TOOLS MUST BE ROLE-APPROPRIATE — no generic content generators for engineering/PM roles.
11. SMALL DOMAINS (≤2 tools) = taxonomy failure → merge into nearest existing domain. No "Additional Tools" domains.
12. SUBSET TOOL NAMES: keep only the specific sub-service ("Vertex AI Training"), not the generic platform ("Vertex AI").
13. STALE FUNDAMENTALS: must reflect ${new Date().getFullYear()} paradigms, not 2018 patterns.
14. DOMAIN NAME ACCURACY: names must match contents (models → "Foundation Models", runtimes → "Runtimes").

OUTPUT RULES:
- Return ONLY raw JSON. No markdown, no explanations, no code fences.
- Return the COMPLETE corrected configuration, not just the changes.
- Include a "validationReport" summarizing what you added/changed/fixed.
- DO NOT create a domain called "Miscellaneous" or "Additional Tools". 
  If tools are orphaned, place them into the most semantically appropriate EXISTING domain.

MANDATORY VERIFICATION (do this before returning):
1. For EACH constraint you generate, verify that every tool it references exists in at least one domain. If a referenced tool is missing from all domains, either add it to the appropriate domain or remove the constraint.
2. Check that no required_tools value is a domain name. Only individual tool names are valid.
3. Verify no stack violates your constraints.
4. Verify all fundamentals are concepts, not tool names.`;

/**
 * Build the Validator system prompt with archetype-specific rules.
 */
function buildValidatorSystemPrompt(archetype) {
  const archetypeRules = ARCHETYPE_RULES[archetype];
  if (!archetypeRules) return VALIDATOR_SYSTEM_PROMPT_BASE;
  return `${VALIDATOR_SYSTEM_PROMPT_BASE}\n${archetypeRules.validatorRules}`;
}


// ───────────────────────────────────────────────────────
// PASS 1: GENERATOR — Creative generation
// ───────────────────────────────────────────────────────

async function runGeneratorPass(careerName, liveTrends, trendSignals, archetype) {
  const archetypeLabel = ARCHETYPE_RULES[archetype]?.label || 'Engineering / Implementation';

  // Build structured market intelligence section
  let marketIntelligence = '';
  if (trendSignals) {
    marketIntelligence = `--- VERIFIED MARKET SIGNALS (extracted from live sources) ---

RISING TOOLS YOU MUST INCLUDE:
${trendSignals.risingTools?.length > 0
        ? trendSignals.risingTools.map(t => `  • ${t.name}${t.version ? ' ' + t.version : ''} — ${t.evidence}`).join('\n')
        : '  (No rising tools identified)'}

DECLINING TOOLS YOU MUST NOT INCLUDE:
${trendSignals.decliningTools?.length > 0
        ? trendSignals.decliningTools.map(t => `  • ${t.name} — ${t.reason}`).join('\n')
        : '  (No declining tools identified)'}

ROLE BOUNDARIES (what this career is NOT):
${trendSignals.roleDistinctions?.length > 0
        ? trendSignals.roleDistinctions.map(d => `  • ${d}`).join('\n')
        : '  (No explicit distinctions found)'}

ENTERPRISE CONTEXT:
${trendSignals.enterpriseContext?.length > 0
        ? trendSignals.enterpriseContext.map(c => `  • ${c}`).join('\n')
        : '  (No enterprise-specific signals)'}

STARTUP CONTEXT:
${trendSignals.startupContext?.length > 0
        ? trendSignals.startupContext.map(c => `  • ${c}`).join('\n')
        : '  (No startup-specific signals)'}

VERSION REQUIREMENTS:
${trendSignals.versionSignals?.length > 0
        ? trendSignals.versionSignals.map(v => `  • Use ${v.tool} ${v.version}`).join('\n')
        : '  (No specific versions mentioned)'}

--- END MARKET SIGNALS ---`;
  } else if (liveTrends) {
    // Fallback: use raw trends if extraction failed
    marketIntelligence = `--- REAL-TIME MARKET INTELLIGENCE (USE THIS DATA) ---\n${liveTrends}\n--- END MARKET DATA ---`;
  } else {
    marketIntelligence = 'Use your training knowledge as no live market data is available.';
  }

  const userPrompt = `Analyze the career path: "${careerName}"
Career Archetype: ${archetype} (${archetypeLabel})

IMPORTANT: If the career name has spelling errors, correct them (e.g., "Data Sciecne" → "Data Science", "Devops" → "DevOps Engineer", "ml engneer" → "ML Engineer").

${marketIntelligence}

This career has been classified as archetype "${archetype}". Use the archetype-specific rules in your system prompt to guide domain selection, fundamental style, and tool choices.
Do NOT force domains from a different archetype onto this career (e.g., no web frameworks for DATA_RESEARCH, no infrastructure tools for PRODUCT_STRATEGY).

Generate the skill-tree configuration JSON with this structure:
{
  "canonicalName": "Corrected Title Case Career Name",
  "description": "One-sentence definition of this role's unique value and what practitioners build/deliver.",
  "fundamentals": ["Conceptual Knowledge 1 (NOT a tool)", "Conceptual Knowledge 2", "..."],
  "domains": {
    "Domain Category 1": ["Tool A", "Tool B", "Tool C", "Tool D"],
    "Domain Category 2": ["Tool E", "Tool F", "Tool G", "Tool H"]
  },
  "recommendedStacks": [
    {
      "name": "YOUR CHOICE — name it based on how THIS career is ACTUALLY practiced differently",
      "description": "WHO uses this approach and WHY — be specific about company type, team context, goals, or constraints that define this division. Examples: 'B2B SaaS PMs at Series A-C startups', 'ML Engineers focused on real-time inference at scale', 'Full Stack devs in TypeScript/React ecosystems'",
      "tools": ["Tool A", "Tool E", "Tool G"]
    },
    {
      "name": "YOUR CHOICE — a meaningfully DIFFERENT approach from stack 1",
      "description": "WHO and WHY for this second approach. What makes their workflow/priorities/constraints different?",
      "tools": ["Tool B", "Tool F"]
    },
    {
      "name": "YOUR CHOICE — a third DISTINCT approach",
      "description": "WHO and WHY for this third approach. Cover a dimension NOT addressed by stacks 1 and 2.",
      "tools": ["Tool C", "Tool H"]
    }
  ],
  "meta": {
    "complexity": "High",
    "popularity": "Trending",
    "salary_tier": "High"
  },
  "reasoning": "Explain why you chose these specific domains, tools, and archetypes for this career based on current market data."
}

MANDATORY BEFORE RETURNING: Scan every tool in your recommendedStacks. Does each one exist in at least one domain? If any tool is missing from all domains, add it to the most appropriate domain. Do NOT return a configuration where stack tools are absent from all domains.`;

  console.log(`  ⚡ [Pass 1: Generator] Calling LLM cascade (archetype: ${archetype})...`);

  const rawResponse = await callWithCascade('CAREER_CONFIG', userPrompt, {
    systemPrompt: buildGeneratorSystemPrompt(archetype),
    temperature: 0.15,
    maxTokens: 8000,
    _label: 'Pass1:Generator'
  });

  const parsed = parseJSONResponse(rawResponse);

  // Validate with Zod — soft fail (log warnings, don't throw)
  const validation = generatorOutputSchema.safeParse(parsed);
  if (!validation.success) {
    console.warn(`⚠️ [Pass 1] Zod validation warnings:\n${formatZodErrors(validation.error)}`);
    // Continue — Pass 2 will attempt to fix these issues
  } else {
    console.log(`✅ [Pass 1] Generator output passed Zod validation`);
  }

  return parsed;
}



// ───────────────────────────────────────────────────────
// PASS 2: VALIDATOR/ENRICHER — Analytical validation
// ───────────────────────────────────────────────────────

async function runValidatorPass(generatorOutput, careerName, archetype) {
  const archetypeLabel = ARCHETYPE_RULES[archetype]?.label || 'Engineering / Implementation';
  // Pre-check: identify orphaned tools before sending to LLM
  const coherenceCheck = validateStackDomainCoherence(generatorOutput);
  const orphanWarning = coherenceCheck.valid
    ? ''
    : `\n\nWARNING — ORPHANED TOOLS DETECTED:\nThe following tools appear in stacks but NOT in any domain:\n${coherenceCheck.orphanedTools.map(o => `- "${o.tool}" (in stack "${o.stack}")`).join('\n')}\nYou MUST place each orphaned tool into the correct EXISTING domain (NOT into an "Additional Tools" junk drawer) or remove it from the stack.`;

  const userPrompt = `Review and enrich this career configuration for "${careerName}".
Career Archetype: ${archetype} (${archetypeLabel})

--- GENERATED CONFIGURATION (from Pass 1) ---
${JSON.stringify(generatorOutput, null, 2)}
--- END CONFIGURATION ---
${orphanWarning}

YOUR TASKS (adapt to the career type — don't apply web-dev rules to ML or DevOps careers):

1. DOMAIN COMPLETENESS: Think about what a hiring manager for "${careerName}" would expect.
   Is any major skill area missing? Add any missing domains with 4-8 tools each.

2. STACK-DOMAIN COHERENCE: Every tool in recommendedStacks MUST exist in at least one domain. Fix mismatches.

3. DUPLICATE CHECK: Scan all domains — no tool should appear in more than one domain. If you find duplicates, keep the tool in the most relevant domain and remove it from the other.

4. CONSTRAINTS: Generate at least 8 constraints appropriate to this career.
   Aim for: 3+ exclusive_group (each scoped to a SUBSET of competing tools), 3+ requires_tool, 0-2 incompatible_pair (only genuine technical conflicts), 2+ discouraged_pair.
   
   EXCLUSIVE_GROUP SCOPING: Each exclusive_group lists the specific tools that compete for the SAME role.
   Within a single domain you may need MULTIPLE exclusive_groups for different sub-purposes.
   Example for a "Databases" domain with [PostgreSQL, MySQL, Redis, Memcached, Elasticsearch, Meilisearch]:
     → exclusive_group: group_name "Relational Databases", tools: ["PostgreSQL", "MySQL"]
     → exclusive_group: group_name "In-Memory Caches", tools: ["Redis", "Memcached"]
     → exclusive_group: group_name "Search Engines", tools: ["Elasticsearch", "Meilisearch"]
   The user CAN select PostgreSQL + Redis + Elasticsearch (complementary). Cannot select PostgreSQL + MySQL (competing).
   
   CRITICAL: After generating constraints, verify that your stacks don't VIOLATE them.
   If you declare Tool A incompatible with Tool B, no stack can contain both.
   If you declare Tool X requires Tool Y, every stack with X must also have Y.
   REQUIRES_TOOL means literal technical dependency ("it won't run without it"), NOT "works well with" or "is often used alongside".
   NEVER list competitors as dependencies (PostHog does NOT require Mixpanel, Hex does NOT require Mode).
   DISCOURAGED_PAIR is for "CAN coexist but SHOULDN'T" — legacy+modern pairs, redundant combos, heavy overlap.
   INCOMPATIBLE_PAIR is ONLY for genuine technical conflicts (build/runtime failures). When in doubt, use discouraged_pair instead.

5. FUNDAMENTALS CHECK: Verify these are CONCEPTS, not tools. "JSON", "REST", "asyncio" are NOT fundamentals.

6. TOOL COUNT: Every domain needs 4-8 tools. Every stack needs 7-12 tools.

7. NO DEPRECATED TOOLS: Remove any sunset/discontinued products and replace with current alternatives.

8. STACK NAMES: Verify stack names accurately describe the technology in the stack. Don't name a stack after a technology (e.g., "Java") if that technology isn't in the stack.

9. LANGUAGES CHECK: There MUST be a "Languages" or "Core Languages" domain listing the actual programming/scripting/query languages used in this career.

10. TOOL FRESHNESS: Check every tool against ${new Date().getFullYear()} standards.
    Replace stale tools: Pipenv→uv, Ionic/NativeScript→KMP, Docker Swarm→Nomad, App Annie→data.ai.
    For legacy-heavy careers, include both legacy AND modern in Core Languages (Objective-C+Swift, Java+Kotlin).
    Ensure AI tools are ROLE-APPROPRIATE (not generic content generators for engineering/PM roles).

11. ENVIRONMENT DIVERSITY: Verify the 3 stacks represent meaningfully different ENVIRONMENTS:
    - One should fit enterprise/legacy companies (battle-tested, stable tools).
    - One should fit modern startups (fast iteration, managed services).
    - One should fit cutting-edge/open-source shops (self-hosted, bleeding-edge).
    If all 3 stacks feel like variants of the same paradigm, rethink them.

12. LIFECYCLE COVERAGE: Check if domains cover the FULL workflow of this career.
    - For ML/Data careers: Is upstream data processing represented (Spark, DuckDB, BigQuery)?
    - For AI application careers: Are SWE practices covered (API design, testing, caching)?
    - For Full Stack: Are modern rendering patterns in fundamentals (RSC, streaming, not just PWA)?
    If an entire lifecycle phase is missing, add a domain to cover it.

Return the COMPLETE corrected configuration as JSON:
{
  "canonicalName": "...",
  "description": "...",
  "fundamentals": ["..."],
  "domains": { "...": ["..."] },
  "recommendedStacks": [{ "name": "...", "description": "...", "tools": ["..."] }],
  "constraints": [
    { "type": "exclusive_group", "group_name": "Relational Databases", "tools": ["PostgreSQL", "MySQL"], "message": "Pick one primary relational database for your project." },
    { "type": "exclusive_group", "group_name": "JS Package Managers", "tools": ["npm", "yarn", "pnpm"], "message": "Use one package manager per project to avoid lockfile conflicts." },
    { "type": "requires_tool", "trigger_tool": "Tool A", "required_tools": ["Tool B"], "reason": "Why (must be a real technical dependency, not just 'works well with')" },
    { "type": "incompatible_pair", "trigger_tool": "Tool X", "incompatible_tool": "Tool Y", "reason": "Why (must be a genuine build/runtime conflict, not just overlap)" },
    { "type": "discouraged_pair", "trigger_tool": "Tool M", "discouraged_tool": "Tool N", "reason": "Why (CAN coexist but shouldn't — redundant or legacy+modern overlap)", "severity": "medium" }
  ],
  "meta": { "complexity": "...", "popularity": "...", "salary_tier": "..." },
  "reasoning": "Updated reasoning including what was fixed and why.",
  "validationReport": {
    "domainsAdded": ["Domain names added"],
    "toolsMoved": ["tool X moved to Domain Y"],
    "stacksFixed": ["stack name: description of fix"],
    "warnings": ["any remaining issues"]
  }
}

CRITICAL FINAL CHECK before returning:
1. For every tool name in your constraints array, verify it exists in at least one domain. If not, EITHER add the tool to a domain OR remove the constraint. Do NOT return constraints referencing non-existent tools.
2. If any required_tools value matches a domain category name (e.g. "Cloud Providers", "CI/CD Platforms"), replace it with a specific tool from that domain (e.g. "AWS", "Jenkins").
3. Verify every tool in every stack exists in at least one domain.`;

  console.log(`  🔍 [Pass 2: Validator] Calling LLM cascade (archetype: ${archetype})...`);

  const rawResponse = await callWithCascade('CAREER_CONFIG', userPrompt, {
    systemPrompt: buildValidatorSystemPrompt(archetype),
    temperature: 0.2,
    maxTokens: 8000,
    _label: 'Pass2:Validator'
  });

  const parsed = parseJSONResponse(rawResponse);

  // Validate with Zod
  const validation = validatorOutputSchema.safeParse(parsed);
  if (!validation.success) {
    console.warn(`⚠️ [Pass 2] Zod validation warnings:\n${formatZodErrors(validation.error)}`);
  } else {
    console.log(`✅ [Pass 2] Validator output passed Zod validation`);
  }

  return parsed;
}


// ───────────────────────────────────────────────────────
// POST-PROCESSING: Code-level checks after both LLM passes
// ───────────────────────────────────────────────────────

function postProcessConfig(config) {
  const issues = [];

  // ── Helper: build lookup sets ──
  const buildToolSet = () => new Set(
    Object.values(config.domains).flat().map(t => t.toLowerCase().trim())
  );
  const buildDomainSet = () => new Set(
    Object.keys(config.domains).map(d => d.toLowerCase().trim())
  );

  // ─────────────────────────────────────────
  // 1. Duplicate tools across domains
  // ─────────────────────────────────────────
  const toolToDomains = {};
  for (const [domain, tools] of Object.entries(config.domains)) {
    for (const tool of tools) {
      const key = tool.toLowerCase().trim();
      if (!toolToDomains[key]) toolToDomains[key] = [];
      toolToDomains[key].push({ domain, originalName: tool });
    }
  }
  for (const [key, occurrences] of Object.entries(toolToDomains)) {
    if (occurrences.length > 1) {
      // Keep in the first domain, remove from subsequent
      const keeper = occurrences[0];
      for (let i = 1; i < occurrences.length; i++) {
        const dup = occurrences[i];
        config.domains[dup.domain] = config.domains[dup.domain]
          .filter(t => t.toLowerCase().trim() !== key);
        issues.push(`Duplicate tool "${dup.originalName}" removed from "${dup.domain}" (kept in "${keeper.domain}")`);
      }
    }
  }

  // ─────────────────────────────────────────
  // 2. Domain minimum tool count (< 4)
  // ─────────────────────────────────────────
  for (const [domain, tools] of Object.entries(config.domains)) {
    if (tools.length < 4) {
      issues.push(`Domain "${domain}" has only ${tools.length} tools (minimum 4) — flagged`);
    }
  }

  // ─────────────────────────────────────────
  // 3. Stack minimum size (< 7)
  // ─────────────────────────────────────────
  for (const stack of (config.recommendedStacks || [])) {
    if (stack.tools.length < 7) {
      issues.push(`Stack "${stack.name}" has only ${stack.tools.length} tools (minimum 7) — flagged`);
    }
  }

  // ─────────────────────────────────────────
  // 4. Stack-domain coherence (orphaned tools)
  //    Instead of dumping into "Additional Tools", use
  //    semantic word-overlap scoring to find the best domain.
  // ─────────────────────────────────────────
  const coherence = validateStackDomainCoherence(config);
  if (!coherence.valid) {
    for (const orphan of coherence.orphanedTools) {
      // Semantic placement: tokenize the orphan and score against each domain
      const orphanTokens = orphan.tool.toLowerCase().trim().split(/[\s\-_\/\.]+/).filter(t => t.length > 1);
      let bestDomain = null;
      let bestScore = 0;

      for (const [domainName, domainTools] of Object.entries(config.domains)) {
        // Score = how many orphan tokens appear in domain name or its tools
        const domainText = [domainName, ...domainTools].join(' ').toLowerCase();
        let score = 0;
        for (const token of orphanTokens) {
          if (domainText.includes(token)) score++;
        }
        // Also check word-boundary matches against individual tools
        for (const dt of domainTools) {
          if (isWordBoundaryMatch(orphan.tool.toLowerCase().trim(), dt.toLowerCase().trim())) {
            score += 3; // Strong bonus for word-boundary match
          }
        }
        if (score > bestScore) {
          bestScore = score;
          bestDomain = domainName;
        }
      }

      // Fallback: if no semantic match found, use the largest domain
      if (!bestDomain || bestScore === 0) {
        const sortedBySize = Object.entries(config.domains).sort((a, b) => b[1].length - a[1].length);
        bestDomain = sortedBySize[0]?.[0] || 'Additional Tools';
      }

      if (bestDomain === 'Additional Tools' || !config.domains[bestDomain]) {
        // Last resort only
        if (!config.domains["Additional Tools"]) config.domains["Additional Tools"] = [];
        bestDomain = "Additional Tools";
      }

      if (!config.domains[bestDomain].includes(orphan.tool)) {
        config.domains[bestDomain].push(orphan.tool);
      }
      issues.push(`Orphaned tool "${orphan.tool}" in stack "${orphan.stack}" → placed in "${bestDomain}" (score: ${bestScore})`);
    }
  }

  // ─────────────────────────────────────────
  // 5. Stack-constraint cross-validation
  //    Check that stacks don't violate incompatible_pair,
  //    requires_tool, or discouraged_pair constraints.
  //    Also auto-downgrade false incompatible_pairs.
  // ─────────────────────────────────────────

  // 5a. Auto-downgrade: if an incompatible_pair's tools both appear in ANY
  //     recommended stack, the LLM itself recommended them together, so the
  //     pair can't truly be incompatible. Downgrade to discouraged_pair.
  const allStackToolSets = (config.recommendedStacks || []).map(
    s => new Set(s.tools.map(t => t.toLowerCase().trim()))
  );

  config.constraints = (config.constraints || []).map(c => {
    if (c.type !== 'incompatible_pair') return c;
    const a = c.trigger_tool.toLowerCase().trim();
    const b = c.incompatible_tool.toLowerCase().trim();
    const coExistInStack = allStackToolSets.some(s => s.has(a) && s.has(b));
    if (coExistInStack) {
      issues.push(`Auto-downgraded incompatible_pair "${c.trigger_tool}" + "${c.incompatible_tool}" → discouraged_pair (both appear in a recommended stack)`);
      return {
        type: 'discouraged_pair',
        trigger_tool: c.trigger_tool,
        discouraged_tool: c.incompatible_tool,
        reason: c.reason,
        severity: 'low'
      };
    }
    return c;
  });

  // 5b. Cross-validate remaining constraints against stacks
  const incompatiblePairs = (config.constraints || [])
    .filter(c => c.type === 'incompatible_pair');
  const requiresToolConstraints = (config.constraints || [])
    .filter(c => c.type === 'requires_tool');
  const discouragedPairs = (config.constraints || [])
    .filter(c => c.type === 'discouraged_pair');

  for (const stack of (config.recommendedStacks || [])) {
    const stackToolsLower = new Set(stack.tools.map(t => t.toLowerCase().trim()));

    // Check incompatible pairs within the same stack
    for (const pair of incompatiblePairs) {
      const a = pair.trigger_tool.toLowerCase().trim();
      const b = pair.incompatible_tool.toLowerCase().trim();
      if (stackToolsLower.has(a) && stackToolsLower.has(b)) {
        issues.push(`Stack "${stack.name}" contains incompatible pair: "${pair.trigger_tool}" + "${pair.incompatible_tool}" — ${pair.reason}`);
      }
    }

    // Check discouraged pairs within the same stack (informational, not blocking)
    for (const pair of discouragedPairs) {
      const a = pair.trigger_tool.toLowerCase().trim();
      const b = pair.discouraged_tool.toLowerCase().trim();
      if (stackToolsLower.has(a) && stackToolsLower.has(b)) {
        issues.push(`Stack "${stack.name}" contains discouraged pair: "${pair.trigger_tool}" + "${pair.discouraged_tool}" — ${pair.reason} (warning only)`);
      }
    }

    // Check requires_tool: if a stack has the trigger, it needs the required tools
    for (const req of requiresToolConstraints) {
      const trigger = req.trigger_tool.toLowerCase().trim();
      if (stackToolsLower.has(trigger)) {
        for (const needed of req.required_tools) {
          if (!stackToolsLower.has(needed.toLowerCase().trim())) {
            issues.push(`Stack "${stack.name}" has "${req.trigger_tool}" but missing required "${needed}"`);
          }
        }
      }
    }
  }

  // ─────────────────────────────────────────
  // 5c. Auto-repair constraint tool references
  //     Fix requires_tool where required_tools contains
  //     domain names instead of tool names.
  // ─────────────────────────────────────────
  {
    const repairToolSet = buildToolSet();
    const domainNameToTools = {};
    for (const [domainName, tools] of Object.entries(config.domains)) {
      domainNameToTools[domainName.toLowerCase().trim()] = tools;
    }

    config.constraints = (config.constraints || []).map(c => {
      if (c.type === 'requires_tool' && Array.isArray(c.required_tools)) {
        c.required_tools = c.required_tools.map(rt => {
          const rtLower = rt.toLowerCase().trim();
          // If the required tool is actually a domain name, resolve to the first tool in that domain
          if (!repairToolSet.has(rtLower) && domainNameToTools[rtLower]) {
            const resolved = domainNameToTools[rtLower][0];
            issues.push(`Constraint repair: "${c.trigger_tool}" requires "${rt}" (domain name) → resolved to "${resolved}"`);
            return resolved;
          }
          return rt;
        });
      }
      return c;
    });

    // Remove requires_tool constraints where ALL required_tools are still invalid after repair
    const postRepairToolSet = buildToolSet();
    config.constraints = config.constraints.filter(c => {
      if (c.type === 'requires_tool') {
        const validRequired = c.required_tools.filter(rt => postRepairToolSet.has(rt.toLowerCase().trim()));
        if (validRequired.length === 0) {
          issues.push(`Removed constraint: "${c.trigger_tool}" requires [${c.required_tools.join(', ')}] — no valid required tools in domains`);
          return false;
        }
        c.required_tools = validRequired;
      }
      return true;
    });
  }

  // ─────────────────────────────────────────
  // 6. Validate constraint references
  // ─────────────────────────────────────────
  const constraintCheck = validateConstraintReferences(config);
  if (!constraintCheck.valid) {
    const allDomainTools = buildToolSet();
    const allDomainNames = buildDomainSet();

    config.constraints = (config.constraints || []).filter(c => {
      if (c.type === 'exclusive_group') {
        // New scoped format: validate each tool in the group
        if (Array.isArray(c.tools) && c.tools.length > 0) {
          const validTools = c.tools.filter(t => allDomainTools.has(t.toLowerCase().trim()));
          if (validTools.length < 2) return false; // Need at least 2 competing tools
          c.tools = validTools; // Trim to only valid tools
          return true;
        }
        // Legacy domain-scoped format
        if (c.target_domain) {
          return allDomainNames.has(c.target_domain.toLowerCase().trim());
        }
        return false;
      }
      if (c.type === 'requires_tool') {
        return allDomainTools.has(c.trigger_tool.toLowerCase().trim());
      }
      if (c.type === 'incompatible_pair') {
        return allDomainTools.has(c.trigger_tool.toLowerCase().trim()) &&
          allDomainTools.has(c.incompatible_tool.toLowerCase().trim());
      }
      if (c.type === 'discouraged_pair') {
        return allDomainTools.has(c.trigger_tool.toLowerCase().trim()) &&
          allDomainTools.has(c.discouraged_tool.toLowerCase().trim());
      }
      return false;
    });

    constraintCheck.issues.forEach(issue => issues.push(`Removed invalid constraint: ${issue}`));
  }

  // ─────────────────────────────────────────
  // 7. Validate dependency references
  //    Every tool key in dependencies must exist in domains
  // ─────────────────────────────────────────
  if (config.dependencies && typeof config.dependencies === 'object') {
    const allDomainTools = buildToolSet();
    const depMap = config.dependencies;
    const invalidDeps = [];

    for (const [tool, prereqs] of Object.entries(depMap)) {
      if (!allDomainTools.has(tool.toLowerCase().trim())) {
        invalidDeps.push(tool);
        issues.push(`Dependency key "${tool}" not found in any domain — removed`);
        continue;
      }
      // Remove prerequisite values that don't reference real tools
      if (Array.isArray(prereqs)) {
        const validPrereqs = prereqs.filter(prereq => {
          if (!allDomainTools.has(prereq.toLowerCase().trim())) {
            issues.push(`Dependency "${tool}" → "${prereq}": prerequisite not found in domains — removed`);
            return false;
          }
          return true;
        });
        depMap[tool] = validPrereqs;
        if (validPrereqs.length === 0) {
          invalidDeps.push(tool);
          issues.push(`Dependency "${tool}" has no valid prerequisites left — removed`);
        }
      }
    }

    // Remove invalid dependency entries
    for (const key of invalidDeps) {
      delete depMap[key];
    }
  }

  // ─────────────────────────────────────────
  // 8. Junk drawer cleanup
  // ─────────────────────────────────────────
  if (config.domains["Additional Recommended Tools"]) {
    issues.push('Renamed "Additional Recommended Tools" to "Additional Tools"');
    const tools = config.domains["Additional Recommended Tools"];
    if (!config.domains["Additional Tools"]) {
      config.domains["Additional Tools"] = [];
    }
    config.domains["Additional Tools"].push(...tools);
    delete config.domains["Additional Recommended Tools"];
  }

  // Remove empty domains that resulted from dedup
  for (const [domain, tools] of Object.entries(config.domains)) {
    if (tools.length === 0) {
      delete config.domains[domain];
      issues.push(`Removed empty domain "${domain}" after deduplication`);
    }
  }

  // ─────────────────────────────────────────
  // 9. Small domain merger (≤ 2 tools = taxonomy failure)
  //    Uses word-boundary matching instead of naive substring
  //    to prevent "Java" matching "JavaScript" etc.
  // ─────────────────────────────────────────
  const smallDomains = Object.entries(config.domains)
    .filter(([, tools]) => tools.length > 0 && tools.length <= 2);

  if (smallDomains.length > 0) {
    // Find the largest domain to absorb orphans as fallback
    const sortedDomains = Object.entries(config.domains)
      .filter(([, tools]) => tools.length > 2)
      .sort((a, b) => b[1].length - a[1].length);

    for (const [smallDomain, smallTools] of smallDomains) {
      // Try to find a semantically related domain using word-boundary matching
      // and token overlap instead of naive substring inclusion
      let targetDomain = null;
      let bestScore = 0;

      for (const tool of smallTools) {
        const toolLower = tool.toLowerCase().trim();
        const toolTokens = toolLower.split(/[\s\-_\/\.]+/).filter(t => t.length > 1);

        for (const [candidateDomain, candidateTools] of Object.entries(config.domains)) {
          if (candidateDomain === smallDomain || candidateTools.length <= 2) continue;

          let domainScore = 0;

          // Check domain name token overlap
          const domainNameLower = candidateDomain.toLowerCase();
          for (const token of toolTokens) {
            if (domainNameLower.includes(token)) domainScore += 2;
          }

          // Check word-boundary match against candidate tools (safe, no substring bugs)
          for (const ct of candidateTools) {
            if (isWordBoundaryMatch(toolLower, ct.toLowerCase().trim())) {
              domainScore += 3;
            }
          }

          if (domainScore > bestScore) {
            bestScore = domainScore;
            targetDomain = candidateDomain;
          }
        }
      }

      // Fallback: merge into the largest domain
      if (!targetDomain && sortedDomains.length > 0) {
        targetDomain = sortedDomains[0][0];
      }

      if (targetDomain) {
        for (const tool of smallTools) {
          if (!config.domains[targetDomain].includes(tool)) {
            config.domains[targetDomain].push(tool);
          }
        }
        delete config.domains[smallDomain];
        issues.push(`Merged small domain "${smallDomain}" (${smallTools.length} tools) into "${targetDomain}" (score: ${bestScore})`);
      }
    }
  }

  // ─────────────────────────────────────────
  // 10. Subset tool name detection
  //     Flag cases where one tool name is a substring of
  //     another (e.g., "Vertex AI" vs "Vertex AI Training")
  //     which indicates redundancy. Log-only, no auto-removal.
  // ─────────────────────────────────────────
  const allToolNames = Object.values(config.domains).flat();
  const toolNamesLower = allToolNames.map(t => t.toLowerCase().trim());

  for (let i = 0; i < toolNamesLower.length; i++) {
    for (let j = i + 1; j < toolNamesLower.length; j++) {
      const a = toolNamesLower[i];
      const b = toolNamesLower[j];
      // Only flag if one is a proper substring of the other (not equal)
      if (a !== b && (b.startsWith(a + ' ') || a.startsWith(b + ' '))) {
        const shorter = a.length < b.length ? allToolNames[i] : allToolNames[j];
        const longer = a.length < b.length ? allToolNames[j] : allToolNames[i];
        issues.push(`Possible redundant tool: "${shorter}" may be redundant with "${longer}" — consider keeping only the specific name`);
      }
    }
  }

  if (issues.length > 0) {
    console.warn(`⚠️ [Post-Process] Found ${issues.length} issues:\n${issues.map(i => `  - ${i}`).join('\n')}`);
  } else {
    console.log(`✅ [Post-Process] No issues found`);
  }

  return { config, issues };
}


/**
 * POST /api/career/analyze
 * Analyze career with SEMANTIC SEARCH (3-Layer Matching)
 * 
 * Flow:
 * 1. Layer 1: Exact alias match (0ms) - Instant return
 * 2. Layer 2: Generate embedding (50ms) - Convert to vector
 * 3. Layer 3: Vector search (100ms) - Semantic similarity
 * 
 * Decision Gates (actual thresholds from semanticSearchService):
 * - Score > 0.90: AUTO-ACCEPT (strong match)
 * - Score > 0.85: AMBIGUOUS (show options)
 * - Score < 0.85: NO MATCH (generate new via 2-pass pipeline)
 */
exports.analyzeCareer = async (req, res) => {
  try {
    // ── Input validation ──
    const inputValidation = analyzeRequestSchema.safeParse(req.body);
    if (!inputValidation.success) {
      return res.status(400).json({
        error: 'Invalid request',
        details: formatZodErrors(inputValidation.error)
      });
    }

    const { careerName, selectedCareer, forceNew } = inputValidation.data;

    console.log(`🔍 [Analyze] Received request for: "${careerName}"${forceNew ? ' (FORCE NEW)' : ''}`);

    // Start validation in parallel (skip if manually selecting an existing career)
    const validationPromise = !selectedCareer 
      ? validateSkillOrCareerInput(careerName, 'career') 
      : Promise.resolve({ isValid: true });

    // ── Search logic wrapper ──
    const searchPromise = (async () => {
      // ── Manual selection from ambiguous results ──
      if (selectedCareer) {
        console.log(`✅ [Manual Selection] User chose: "${selectedCareer}"`);
        const career = await getCareerByName(selectedCareer);

        if (career) {
          await CareerRoadmapConfiguration.updateOne(
            { _id: career._id },
            { $inc: { usageCount: 1 } }
          );
          return { type: 'manual', data: career };
        }
      }

      // ── Semantic search (skip if forceNew) ──
      if (!forceNew && !selectedCareer) {
        return await semanticCareerSearch(careerName);
      }
      return null;
    })();

    const [validationResult, searchResult] = await Promise.all([validationPromise, searchPromise]);

    if (!validationResult.isValid) {
      // ARCHITECTURAL FIX: If we have a definitive match in our curated database, 
      // override the LLM's strictness. We shouldn't block users from existing content.
      const isDefinitiveMatch = searchResult && (searchResult.status === 'EXACT' || searchResult.status === 'MATCH');
      
      if (!isDefinitiveMatch) {
        const suggestionsText = validationResult.suggestions?.length 
          ? ` Did you mean: ${validationResult.suggestions.join(', ')}?` 
          : '';
        return res.status(400).json({
          success: false,
          error: 'INVALID_CAREER_INPUT',
          message: validationResult.message || `Invalid career input.${suggestionsText}`,
          details: validationResult.message || `Invalid career input.${suggestionsText}`,
          suggestions: validationResult.suggestions || [],
          type: validationResult.type
        });
      } else {
        console.log(`🛡️ [Gatekeeper] Overriding LLM rejection ("${validationResult.type}") because definitive DB match found.`);
      }
    }

    if (searchResult) {
      if (searchResult.type === 'manual') {
        return res.json(serializeCachedCareer(searchResult.data, 'manual'));
      }

      // CASE A: EXACT MATCH (Layer 1 — Alias)
      if (searchResult.status === 'EXACT') {
        console.log(`✅ [Exact Match] Found via alias: "${searchResult.data.canonicalName}"`);
        await CareerRoadmapConfiguration.updateOne(
          { _id: searchResult.data._id },
          { $inc: { usageCount: 1 } }
        );
        return res.json(serializeCachedCareer(searchResult.data, 'exact'));
      }

      // CASE B: STRONG SEMANTIC MATCH (Layer 3 — Vector, score > 0.90)
      if (searchResult.status === 'MATCH') {
        console.log(`✅ [Semantic Match] "${careerName}" → "${searchResult.data.canonicalName}" (score: ${searchResult.score.toFixed(3)})`);
        await CareerRoadmapConfiguration.updateOne(
          { _id: searchResult.data._id },
          { $inc: { usageCount: 1 } }
        );
        return res.json(serializeCachedCareer(searchResult.data, 'semantic', { score: searchResult.score }));
      }

      // CASE C: AMBIGUOUS (0.85 < score < 0.90)
      if (searchResult.status === 'AMBIGUOUS') {
        console.log(`🤔 [Ambiguous] Found ${searchResult.matches.length} potential matches`);
        return res.json({
          success: true,
          needsConfirmation: true,
          ambiguous: {
            original: careerName,
            matches: searchResult.matches.map(m => ({
              name: m.canonicalName,
              score: m.score,
              fundamentals: m.fundamentals?.slice(0, 3),
              reasoning: m.reasoning
            })),
            message: searchResult.message
          }
        });
      }
    }

    // ══════════════════════════════════════════
    // CASE D: NO MATCH or FORCE NEW
    // 2-Pass LLM Pipeline with Dynamic Prompt Assembly
    // ══════════════════════════════════════════
    console.log(`🤖 [${forceNew ? 'Force New' : 'No Match'}] Starting 2-pass pipeline for: "${careerName}"`);
    const pipelineStart = Date.now();

    // ── Step 0: Detect Career Archetype (lightweight, no LLM call) ──
    // This determines which specialized prompt rules are injected into both passes
    const liveTrendsForArchetype = ''; // Will be populated after TrendScout, but we detect early from name
    const archetypeResult = detectArchetype(careerName, liveTrendsForArchetype);
    const { archetype } = archetypeResult;
    console.log(`🎯 [Archetype] Detected: ${archetype} (${archetypeResult.label}) [confidence: ${archetypeResult.confidence}]`);

    // ── Step 1: TrendScout (market intelligence) ──
    console.log(`🔭 [Step 1/6] Fetching market intelligence...`);
    const liveTrends = await getCareerTrends(careerName);

    // Re-check archetype with trend context if initial confidence was low
    let finalArchetype = archetype;
    if (archetypeResult.confidence === 'default' && liveTrends) {
      const refinedResult = detectArchetype(careerName, liveTrends);
      if (refinedResult.confidence !== 'default') {
        finalArchetype = refinedResult.archetype;
        console.log(`🎯 [Archetype Refined] ${archetype} → ${finalArchetype} (${refinedResult.label}) after TrendScout context`);
      }
    }

    // ── Step 2: Extract structured signals from raw trends ──
    let trendSignals = null;
    if (liveTrends) {
      console.log(`🔍 [Step 2/6] Extracting structured signals...`);
      trendSignals = await extractTrendSignals(careerName, liveTrends);
    }

    // ── Step 3: Pass 1 — Generator (with archetype-specific prompt) ──
    console.log(`⚡ [Step 3/6] Running Generator pass...`);
    const generatorOutput = await runGeneratorPass(careerName, liveTrends, trendSignals, finalArchetype);

    if (!generatorOutput.canonicalName || !generatorOutput.domains) {
      throw new Error('Pass 1 (Generator) returned invalid structure — missing canonicalName or domains');
    }

    console.log(`  ✅ Generator produced: ${Object.keys(generatorOutput.domains).length} domains, ${generatorOutput.recommendedStacks?.length || 0} stacks`);

    // ── Step 4: Pass 2 — Validator/Enricher (with archetype-specific prompt) ──
    console.log(`🔍 [Step 4/6] Running Validator/Enricher pass...`);
    const validatedOutput = await runValidatorPass(generatorOutput, careerName, finalArchetype);

    if (!validatedOutput.canonicalName || !validatedOutput.domains) {
      throw new Error('Pass 2 (Validator) returned invalid structure — missing canonicalName or domains');
    }

    const validationReport = validatedOutput.validationReport || {};
    console.log(`  ✅ Validator produced: ${Object.keys(validatedOutput.domains).length} domains, ${validatedOutput.constraints?.length || 0} constraints, ${Object.keys(validatedOutput.dependencies || {}).length} dependencies`);
    if (validationReport.domainsAdded?.length > 0) {
      console.log(`  📝 Domains added by validator: ${validationReport.domainsAdded.join(', ')}`);
    }

    // ── Step 5: Post-processing (code-level checks) ──
    console.log(`🔧 [Step 5/6] Running post-processing checks...`);
    const { config: finalConfig, issues } = postProcessConfig(validatedOutput);

    // ── Step 6: Final schema validation gate ──
    // Last-chance structural check before DB save (soft fail, same as Pass 1/2)
    console.log(`🛡️ [Step 6/6] Running final schema validation...`);
    const finalValidation = finalConfigSchema.safeParse(finalConfig);
    if (!finalValidation.success) {
      console.warn(`⚠️ [Final Schema] Validation warnings (non-blocking):\n${formatZodErrors(finalValidation.error)}`);
    } else {
      console.log(`✅ [Final Schema] Configuration passed final validation gate`);
    }

    const pipelineMs = Date.now() - pipelineStart;
    console.log(`✅ [Pipeline Complete] "${careerName}" → "${finalConfig.canonicalName}" in ${pipelineMs}ms`);
    console.log(`   Domains: ${Object.keys(finalConfig.domains).length}, Stacks: ${finalConfig.recommendedStacks?.length}, Constraints: ${finalConfig.constraints?.length}, Dependencies: ${Object.keys(finalConfig.dependencies || {}).length}`);

    // ── Generate aliases and embedding ──
    const aliases = new Set();
    aliases.add(finalConfig.canonicalName.toLowerCase());
    aliases.add(careerName.toLowerCase().trim());

    const searchTags = generateSearchTags(finalConfig.canonicalName);
    searchTags.forEach(tag => aliases.add(tag.toLowerCase()));

    let intentVector = null;
    try {
      intentVector = await generateEmbedding(finalConfig.canonicalName);
      console.log(`🧠 [Embedding] Generated vector for new career (${intentVector.length}D)`);
    } catch (embeddingError) {
      console.warn(`⚠️ [Embedding] Failed to generate vector: ${embeddingError.message}`);
    }

    // ── Save to MongoDB ──
    const newConfig = await CareerRoadmapConfiguration.create({
      canonicalName: finalConfig.canonicalName,
      description: finalConfig.description || '',
      aliases: Array.from(aliases),
      searchTags,
      intentVector,
      status: 'active',
      fundamentals: finalConfig.fundamentals,
      domains: finalConfig.domains,
      dependencies: {
        constraints: finalConfig.constraints || []
      },
      recommendedStacks: finalConfig.recommendedStacks || [],
      defaultStack: (finalConfig.recommendedStacks && finalConfig.recommendedStacks[0])
        ? finalConfig.recommendedStacks[0].tools
        : [],
      meta: finalConfig.meta || {},
      reasoning: finalConfig.reasoning,
      archetype: finalArchetype,
      usageCount: 1,
      generatedByUserId: req.user?._id  // Audit: record which user first triggered this config
    });

    console.log(`💾 [Saved] ${newConfig.canonicalName} — Archetype: ${finalArchetype}, Aliases: ${newConfig.aliases.length}, Vector: ${intentVector ? 'Yes' : 'No'}`);

    // ── Return response ──
    res.json({
      success: true,
      data: {
        configId: newConfig._id, // <-- explicitly returned
        correctedName: finalConfig.canonicalName,
        description: finalConfig.description || '',
        fundamentals: finalConfig.fundamentals,
        domains: finalConfig.domains,
        dependencies: newConfig.dependencies,
        recommendedStacks: finalConfig.recommendedStacks || [],
        defaultStack: newConfig.defaultStack || [],
        meta: finalConfig.meta || {},
        reasoning: finalConfig.reasoning,
        isCached: false,
        matchType: 'new',
        pipeline: {
          passes: 2,
          archetype: finalArchetype,
          archetypeConfidence: archetypeResult.confidence,
          durationMs: pipelineMs,
          postProcessIssues: issues.length,
          validationReport
        }
      }
    });

  } catch (error) {
    console.error('❌ [Career Analysis] Error:', error);
    res.status(500).json({
      error: 'Failed to analyze career',
      details: error.message
    });
  }
};

/**
 * POST /api/career/resolve
 * Resolve a career name to its canonical form (for batch operations)
 */
exports.resolveCareer = async (req, res) => {
  try {
    const { careerName } = req.body;

    if (!careerName || !careerName.trim()) {
      return res.status(400).json({ error: 'Career name is required' });
    }

    const searchResult = await semanticCareerSearch(careerName);

    if (searchResult.status === 'EXACT' || searchResult.status === 'MATCH') {
      return res.json({
        success: true,
        canonicalName: searchResult.data.canonicalName,
        matchType: searchResult.status.toLowerCase()
      });
    }

    return res.json({
      success: false,
      message: 'No match found'
    });

  } catch (error) {
    console.error('❌ [Career Resolve] Error:', error);
    res.status(500).json({
      error: 'Failed to resolve career',
      details: error.message
    });
  }
};

/**
 * GET /api/career/:id
 * Get career configuration by ID
 */
exports.getCareerById = async (req, res) => {
  try {
    const { id } = req.params;

    const career = await CareerRoadmapConfiguration.findById(id);

    if (!career) {
      return res.status(404).json({ error: 'Career not found' });
    }

    res.json({
      success: true,
      data: {
        canonicalName: career.canonicalName,
        description: career.description || '',
        fundamentals: career.fundamentals,
        domains: career.domains,
        dependencies: career.dependencies,
        recommendedStacks: career.recommendedStacks || [],
        defaultStack: career.defaultStack || [],
        meta: career.meta || {},
        reasoning: career.reasoning,
        aliases: career.aliases,
        usageCount: career.usageCount
      }
    });

  } catch (error) {
    console.error('❌ [Get Career] Error:', error);
    res.status(500).json({
      error: 'Failed to get career',
      details: error.message
    });
  }
};
