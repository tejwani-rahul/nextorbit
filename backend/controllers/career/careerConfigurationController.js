const CareerRoadmapConfiguration = require('../../models/CareerRoadmapConfiguration');
const { callRoadmapLLMGroq, parseJSONResponse } = require('../../services/roadmapLLMService');
const { generateSearchTags } = require('../../utils/stringSimilarity');
const { semanticCareerSearch, getCareerByName } = require('../../services/semanticSearchService');
const { generateEmbedding } = require('../../utils/embeddingService');
const { getCareerTrends } = require('../../services/TrendScoutService');
const {
  generatorOutputSchema,
  validatorOutputSchema,
  analyzeRequestSchema,
  validateStackDomainCoherence,
  validateConstraintReferences
} = require('../../schemas/careerConfigSchema');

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
// ───────────────────────────────────────────────────────

const GENERATOR_SYSTEM_PROMPT = `You are a Principal Career Architect designing skill-tree configurations for a career learning platform.
You design configurations for ANY career — engineering, data, ML/AI, DevOps, security, cloud, product, design, management, and beyond.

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

2. DOMAINS — the complete ecosystem of tool categories this career works with.
   YOU decide which domains are relevant. Ask yourself:
   "If I were hiring for this role, what tool categories would I expect the candidate to know?"
   Each career has a UNIQUE set of domains. Do NOT reuse a generic template.
   - Minimum 8 domains, 4-8 tools per domain.
   - Each domain MUST include the market leader AND at least one quality alternative.
   - Domain names should be descriptive categories (e.g., "Container Orchestration", "Experiment Tracking"), not vague labels.
   - ALWAYS include a "Languages" or "Core Languages" domain listing the programming/scripting languages used in this career.
     Even non-engineering careers should list languages they interact with (e.g., SQL for Data Analysts, Python for ML Engineers).

3. RECOMMENDED STACKS — exactly 3 coherent tool selections representing real-world job profiles.
   Each archetype should represent a DISTINCT approach to this career that real companies use.
   YOU choose the archetype names and descriptions based on how this career is actually practiced.
   Think: "What are 3 meaningfully different ways someone does this job in the real world?"
   - Each stack: 7-12 tools. EVERY tool in a stack MUST exist in one of the domains.
   - Stacks must be internally coherent — don't mix incompatible tools/ecosystems.
   - The 3 stacks should cover different trade-offs (speed vs scale, open-source vs managed, etc.)

4. META must include:
   - complexity: Low | Medium | High
   - popularity: Niche | Growing | Trending | Established
   - salary_tier: Entry | Mid | High | Elite`;


const VALIDATOR_SYSTEM_PROMPT = `You are a Senior Review Board validating a career skill-tree configuration.

YOUR ROLE: You receive a generated career configuration and must:
1. VALIDATE domain completeness — think like a hiring manager for THIS role. If an entire skill area is missing, add it.
2. VALIDATE stack coherence — every tool in recommendedStacks MUST exist in at least one domain. Fix mismatches.
3. GENERATE constraints — rules that prevent incoherent tool combinations.
4. GENERATE dependencies — which tools/frameworks require which prerequisites.
5. FIX any issues — add missing domains, move orphaned tools, correct stack membership.
6. VALIDATE fundamentals — must be concepts/theories, never tool or language names.

CONSTRAINT TYPES:
  "exclusive_group" — User should pick only one primary tool from this domain.
  "requires_tool" — Tool X requires Tool Y to be useful (list ALL prerequisites, not just the obvious one).
  "incompatible_pair" — Tools that technically conflict (must have a specific technical reason).

RULES:
- At least 8 constraints proportional to the career's tool complexity.
- Every tool/domain referenced in a constraint MUST exist in the configuration.

COMMON PITFALLS YOU MUST AVOID:
1. NO DUPLICATE TOOLS across domains. If "DeepSpeed" is in Domain A, it must NOT also appear in Domain B.
2. NO SUNSET/DEPRECATED TOOLS. If a tool has been discontinued (e.g., Google Optimize, Clubhouse → Shortcut, App Annie → data.ai), use its replacement.
3. STACKS MUST NOT VIOLATE CONSTRAINTS. If you declare Tool A <-> Tool B incompatible, no stack can contain both. If you declare Tool X requires Tool Y, every stack containing X must also contain Y.
4. STACK NAMES MUST BE ACCURATE. Don't name a stack after a technology that isn't in the stack or the domains.
5. EVERY DOMAIN MUST HAVE 4-8 TOOLS. If any domain has < 4, add relevant tools.
6. EVERY STACK MUST HAVE 7-12 TOOLS. If any stack has < 7, add tools coherent with the stack's theme.
7. CONCEPTS ARE NOT TOOLS. "JSON", "REST", "asyncio" (stdlib module), "HTML" are not tools in the same sense as "Django" or "Kubernetes". Domain tools should be software/services a practitioner evaluates and chooses.
8. REQUIRES_TOOL means REAL TECHNICAL DEPENDENCY. "FastAPI requires Pydantic" is correct — it literally imports it. "LaunchDarkly requires Jira" is WRONG — they're independent products. Ask: "Does Tool X literally break without Tool Y?" If not, it's NOT a requires_tool.
9. COMPETITORS ARE NOT DEPENDENCIES. If Tool A is an alternative to Tool B, they are NOT dependencies. PostHog does NOT require Mixpanel. Hex does NOT require Mode. They are COMPETITORS.

OUTPUT RULES:
- Return ONLY raw JSON. No markdown, no explanations, no code fences.
- Return the COMPLETE corrected configuration, not just the changes.
- Include a "validationReport" summarizing what you added/changed/fixed.`;


// ───────────────────────────────────────────────────────
// PASS 1: GENERATOR — Creative generation
// ───────────────────────────────────────────────────────

async function runGeneratorPass(careerName, liveTrends) {
  const userPrompt = `Analyze the career path: "${careerName}"

IMPORTANT: If the career name has spelling errors, correct them (e.g., "Data Sciecne" → "Data Science", "Devops" → "DevOps Engineer", "ml engneer" → "ML Engineer").

${liveTrends ? `--- REAL-TIME MARKET INTELLIGENCE (USE THIS DATA) ---\n${liveTrends}\n--- END MARKET DATA ---` : '(No live market data available — use your training knowledge.)'}

First, identify what TYPE of career this is (e.g., software engineering, data/ML, DevOps/infra, product/design, etc.), then generate domains and stacks appropriate for THAT career type. Do NOT force web-development domains onto non-web careers.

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
      "name": "Archetype 1 Name (career-appropriate)",
      "description": "Who this stack is for and what type of work it optimizes for.",
      "tools": ["Tool A", "Tool E", "Tool G"]
    },
    {
      "name": "Archetype 2 Name",
      "description": "Who this is for.",
      "tools": ["Tool B", "Tool F"]
    },
    {
      "name": "Archetype 3 Name",
      "description": "Who this is for.",
      "tools": ["Tool C", "Tool H"]
    }
  ],
  "meta": {
    "complexity": "High",
    "popularity": "Trending",
    "salary_tier": "High"
  },
  "reasoning": "Explain why you chose these specific domains, tools, and archetypes for this career based on current market data."
}`;

  console.log(`  ⚡ [Pass 1: Generator] Calling LLM...`);
  
  const rawResponse = await callRoadmapLLMGroq(userPrompt, {
    systemPrompt: GENERATOR_SYSTEM_PROMPT,
    model: process.env.CAREER_CONFIG_MODEL || 'moonshotai/kimi-k2-instruct-0905',
    temperature: 0.4,  // Slightly creative for diverse domain generation
    maxTokens: 6000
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

async function runValidatorPass(generatorOutput, careerName) {
  // Pre-check: identify orphaned tools before sending to LLM
  const coherenceCheck = validateStackDomainCoherence(generatorOutput);
  const orphanWarning = coherenceCheck.valid 
    ? '' 
    : `\n\nWARNING — ORPHANED TOOLS DETECTED:\nThe following tools appear in stacks but NOT in any domain:\n${coherenceCheck.orphanedTools.map(o => `- "${o.tool}" (in stack "${o.stack}")`).join('\n')}\nYou MUST place each orphaned tool into the correct domain or remove it from the stack.`;

  const userPrompt = `Review and enrich this career configuration for "${careerName}".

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
   CRITICAL: After generating constraints, verify that your stacks don't VIOLATE them.
   If you declare Tool A incompatible with Tool B, no stack can contain both.
   If you declare Tool X requires Tool Y, every stack with X must also have Y.
   REQUIRES_TOOL means literal technical dependency ("it won't run without it"), NOT "works well with" or "is often used alongside".
   NEVER list competitors as dependencies (PostHog does NOT require Mixpanel, Hex does NOT require Mode).

5. FUNDAMENTALS CHECK: Verify these are CONCEPTS, not tools. "JSON", "REST", "asyncio" are NOT fundamentals.

6. TOOL COUNT: Every domain needs 4-8 tools. Every stack needs 7-12 tools.

7. NO DEPRECATED TOOLS: Remove any sunset/discontinued products and replace with current alternatives.

8. STACK NAMES: Verify stack names accurately describe the technology in the stack. Don't name a stack after a technology (e.g., "Java") if that technology isn't in the stack.

9. LANGUAGES CHECK: There MUST be a "Languages" or "Core Languages" domain listing the actual programming/scripting/query languages used in this career.

Return the COMPLETE corrected configuration as JSON:
{
  "canonicalName": "...",
  "description": "...",
  "fundamentals": ["..."],
  "domains": { "...": ["..."] },
  "recommendedStacks": [{ "name": "...", "description": "...", "tools": ["..."] }],
  "constraints": [
    { "type": "exclusive_group", "target_domain": "Domain Name", "message": "User instruction" },
    { "type": "requires_tool", "trigger_tool": "Tool A", "required_tools": ["Tool B"], "reason": "Why (must be a real technical dependency, not just 'works well with')" },
    { "type": "incompatible_pair", "trigger_tool": "Tool X", "incompatible_tool": "Tool Y", "reason": "Why" }
  ],
  "meta": { "complexity": "...", "popularity": "...", "salary_tier": "..." },
  "reasoning": "Updated reasoning including what was fixed and why.",
  "validationReport": {
    "domainsAdded": ["Domain names added"],
    "toolsMoved": ["tool X moved to Domain Y"],
    "stacksFixed": ["stack name: description of fix"],
    "warnings": ["any remaining issues"]
  }
}`;

  console.log(`  🔍 [Pass 2: Validator] Calling LLM...`);
  
  const rawResponse = await callRoadmapLLMGroq(userPrompt, {
    systemPrompt: VALIDATOR_SYSTEM_PROMPT,
    model: process.env.CAREER_CONFIG_MODEL || 'moonshotai/kimi-k2-instruct-0905',
    temperature: 0.2,  // Low temp for analytical precision
    maxTokens: 8000    // Needs more tokens — returning full config + enrichment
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
  // ─────────────────────────────────────────
  const coherence = validateStackDomainCoherence(config);
  if (!coherence.valid) {
    for (const orphan of coherence.orphanedTools) {
      issues.push(`Orphaned tool "${orphan.tool}" in stack "${orphan.stack}" — auto-placed`);
      if (!config.domains["Additional Tools"]) {
        config.domains["Additional Tools"] = [];
      }
      if (!config.domains["Additional Tools"].includes(orphan.tool)) {
        config.domains["Additional Tools"].push(orphan.tool);
      }
    }
  }

  // ─────────────────────────────────────────
  // 5. Stack-constraint cross-validation
  //    If an exclusive_group says "pick one from Domain X",
  //    a stack shouldn't contain conflicting tools that
  //    violate requires_tool or incompatible_pair constraints.
  // ─────────────────────────────────────────
  const incompatiblePairs = (config.constraints || [])
    .filter(c => c.type === 'incompatible_pair');
  const requiresToolConstraints = (config.constraints || [])
    .filter(c => c.type === 'requires_tool');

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
  // 6. Validate constraint references
  // ─────────────────────────────────────────
  const constraintCheck = validateConstraintReferences(config);
  if (!constraintCheck.valid) {
    const allDomainTools = buildToolSet();
    const allDomainNames = buildDomainSet();

    config.constraints = (config.constraints || []).filter(c => {
      if (c.type === 'exclusive_group') {
        return allDomainNames.has(c.target_domain.toLowerCase().trim());
      }
      if (c.type === 'requires_tool') {
        return allDomainTools.has(c.trigger_tool.toLowerCase().trim());
      }
      if (c.type === 'incompatible_pair') {
        return allDomainTools.has(c.trigger_tool.toLowerCase().trim()) &&
               allDomainTools.has(c.incompatible_tool.toLowerCase().trim());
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

    // ── Manual selection from ambiguous results ──
    if (selectedCareer) {
      console.log(`✅ [Manual Selection] User chose: "${selectedCareer}"`);
      const career = await getCareerByName(selectedCareer);
      
      if (career) {
        await CareerRoadmapConfiguration.updateOne(
          { _id: career._id },
          { $inc: { usageCount: 1 } }
        );
        return res.json(serializeCachedCareer(career, 'manual'));
      }
    }

    // ── Semantic search (skip if forceNew) ──
    if (!forceNew) {
      const searchResult = await semanticCareerSearch(careerName);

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
    // 2-Pass LLM Pipeline
    // ══════════════════════════════════════════
    console.log(`🤖 [${forceNew ? 'Force New' : 'No Match'}] Starting 2-pass pipeline for: "${careerName}"`);
    const pipelineStart = Date.now();

    // ── Step 1: TrendScout (market intelligence) ──
    console.log(`🔭 [Step 1/4] Fetching market intelligence...`);
    const liveTrends = await getCareerTrends(careerName);

    // ── Step 2: Pass 1 — Generator ──
    console.log(`⚡ [Step 2/4] Running Generator pass...`);
    const generatorOutput = await runGeneratorPass(careerName, liveTrends);

    if (!generatorOutput.canonicalName || !generatorOutput.domains) {
      throw new Error('Pass 1 (Generator) returned invalid structure — missing canonicalName or domains');
    }

    console.log(`  ✅ Generator produced: ${Object.keys(generatorOutput.domains).length} domains, ${generatorOutput.recommendedStacks?.length || 0} stacks`);

    // ── Step 3: Pass 2 — Validator/Enricher ──
    console.log(`🔍 [Step 3/4] Running Validator/Enricher pass...`);
    const validatedOutput = await runValidatorPass(generatorOutput, careerName);

    if (!validatedOutput.canonicalName || !validatedOutput.domains) {
      throw new Error('Pass 2 (Validator) returned invalid structure — missing canonicalName or domains');
    }

    const validationReport = validatedOutput.validationReport || {};
    console.log(`  ✅ Validator produced: ${Object.keys(validatedOutput.domains).length} domains, ${validatedOutput.constraints?.length || 0} constraints, ${Object.keys(validatedOutput.dependencies || {}).length} dependencies`);
    if (validationReport.domainsAdded?.length > 0) {
      console.log(`  📝 Domains added by validator: ${validationReport.domainsAdded.join(', ')}`);
    }

    // ── Step 4: Post-processing (code-level checks) ──
    console.log(`🔧 [Step 4/4] Running post-processing checks...`);
    const { config: finalConfig, issues } = postProcessConfig(validatedOutput);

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
      usageCount: 1
    });

    console.log(`💾 [Saved] ${newConfig.canonicalName} — Aliases: ${newConfig.aliases.length}, Vector: ${intentVector ? 'Yes' : 'No'}`);

    // ── Return response ──
    res.json({
      success: true,
      data: {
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
