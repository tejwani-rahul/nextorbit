const {
  callWithCascade,
  parseJSONResponse
} = require('../roadmapLLMService');
const RoadmapGenerationError = require('../../errors/RoadmapGenerationError');

/**
 * MultiLLMRoadmapGenerator v2
 * 
 * 3-Phase Multi-Agent Pipeline for Dynamic Roadmap Generation
 * 
 * Phase 1: ARCHITECT - Designs the curriculum skeleton (module structure per tool)
 * Phase 2: BUILDER   - Generates deep content per tool in parallel (with concurrency limit)
 * Phase 3: INTEGRATOR - Adds cross-tool integration domain if gaps detected
 * 
 * Features:
 * - Phase-specific LLM cascade (via callWithCascade — ARCHITECT / BUILDER / INTEGRATION tiers)
 * - Topological sort for dependency-aware learning order
 * - Fundamentals virtualization (treated as a synthetic tool)
 * - Concurrency-limited parallel builder (configurable workers)
 * - Retry with backoff on per-tool failures
 * - Output validation (structure + coverage checks)
 * - Optional onProgress callback for real-time streaming to client
 * - Dynamic integration hints (category-aware, not hardcoded pairings)
 */

// -------------------------------------------------------
// DEPENDENCY RESOLUTION: Topological Sort
// -------------------------------------------------------

function topologicalSortTools(tools, dependencies = {}) {
  const visited = new Set();
  const sorted = [];
  const toolSet = new Set(tools.map(t => t.toLowerCase()));

  function visit(tool) {
    const normalizedTool = tool.toLowerCase();
    if (visited.has(normalizedTool)) return;
    visited.add(normalizedTool);

    const deps = Object.entries(dependencies).find(
      ([key]) => key.toLowerCase() === normalizedTool
    )?.[1] || [];

    if (Array.isArray(deps)) {
      deps.forEach(dep => {
        if (toolSet.has(dep.toLowerCase())) {
          visit(dep);
        }
      });
    }

    sorted.push(tool);
  }

  tools.forEach(tool => visit(tool));
  return sorted;
}

// -------------------------------------------------------
// OUTPUT VALIDATION
// -------------------------------------------------------

function validateToolOutput(parsed, expectedTool, expectedCategory) {
  const errors = [];

  if (!parsed) { return { valid: false, errors: ['Null response'], data: null }; }
  if (!parsed.modules || !Array.isArray(parsed.modules)) {
    errors.push('Missing or invalid "modules" array');
  } else {
    parsed.modules.forEach((mod, i) => {
      if (!mod.moduleTitle) errors.push(`Module ${i} missing "moduleTitle"`);
      if (!Array.isArray(mod.topics) || mod.topics.length === 0) {
        errors.push(`Module ${i} ("${mod.moduleTitle || '?'}") has no topics`);
      } else {
        mod.topics.forEach((topic, j) => {
          if (!topic.topicTitle) errors.push(`Module ${i} Topic ${j} missing "topicTitle"`);
          if (!Array.isArray(topic.units) || topic.units.length === 0) {
            errors.push(`Topic "${topic.topicTitle || '?'}" has no units`);
          }
        });
      }
    });
  }

  // Backfill missing fields
  if (!parsed.tool) parsed.tool = expectedTool;
  if (!parsed.category) parsed.category = expectedCategory;

  return { valid: errors.length === 0, errors, data: parsed };
}

// -------------------------------------------------------
// TOOL NAME MATCHING
// -------------------------------------------------------

const TOOL_NAME_ALIASES = {
  'pl pgsql': ['plpgsql', 'postgres procedural language', 'postgresql procedural language'],
  't sql': ['tsql', 'transact sql', 'transact-sql', 'transactsql']
};

function normalizeToolForComparison(toolName) {
  return String(toolName || '')
    .toLowerCase()
    .trim()
    .replace(/\(.*?\)/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/\+/g, ' plus ')
    .replace(/#/g, ' sharp ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function compactToolKey(normalizedName) {
  return normalizedName.replace(/\s+/g, '');
}

const TOOL_ALIAS_LOOKUP = (() => {
  const lookup = new Map();

  Object.entries(TOOL_NAME_ALIASES).forEach(([canonical, aliases]) => {
    const canonicalNormalized = normalizeToolForComparison(canonical);
    if (!canonicalNormalized) return;

    [canonical, ...aliases].forEach((variant) => {
      const normalizedVariant = normalizeToolForComparison(variant);
      if (!normalizedVariant) return;

      lookup.set(normalizedVariant, canonicalNormalized);
      lookup.set(compactToolKey(normalizedVariant), canonicalNormalized);
    });
  });

  return lookup;
})();

function getToolMatchKeys(toolName) {
  const normalized = normalizeToolForComparison(toolName);
  if (!normalized) return [];

  const compact = compactToolKey(normalized);
  const canonical = TOOL_ALIAS_LOOKUP.get(normalized) || TOOL_ALIAS_LOOKUP.get(compact);

  const keys = new Set([normalized, compact]);

  if (canonical) {
    keys.add(canonical);
    keys.add(compactToolKey(canonical));
  }

  return [...keys];
}

// -------------------------------------------------------
// MAIN CLASS
// -------------------------------------------------------

class MultiLLMRoadmapGenerator {

  /**
   * @param {string} careerName 
   * @param {Object} selectedTools - { "Frontend": ["React", "Tailwind"], "Backend": ["Node.js"] }
   * @param {Object} dependencies - { "React": ["JavaScript"], "TypeScript": ["JavaScript"] }
   * @param {Array} fundamentals - ["Data Structures", "Networking"]
   * @param {Object} opts
   * @param {Function} opts.onProgress - Optional callback: (event) => void
   *   event shape: { phase, message, current?, total?, tool? }
   */
  constructor(careerName, selectedTools, dependencies = {}, fundamentals = [], opts = {}) {
    this.careerName = careerName;
    this.dependencies = dependencies;
    this.fundamentals = fundamentals;
    this.onProgress = opts.onProgress || (() => { });
    this.trendContext = opts.trendContext || null;
    this.archetype = opts.archetype || null;

    // Sort tools topologically to ensure correct learning order
    this.selectedTools = this.buildToolsWithDependencies(selectedTools);

    // Sequential: Groq free tier has strict TPM limits (12-30K tokens/min)
    // Using separate models (architect=70b, builder=scout) gives us separate TPM budgets
    this.concurrencyLimit = 1;

    // Configurable retry delay — default 3s (was hardcoded 8s).
    // Set to a lower value in streaming scenarios where users watch progress live.
    // Set higher if hitting sustained rate limits (e.g., 6000-10000).
    this.builderRetryDelayMs =
      typeof opts.builderRetryDelayMs === 'number' && opts.builderRetryDelayMs > 0
        ? opts.builderRetryDelayMs
        : 3000;
  }

  buildToolsWithDependencies(selectedTools) {
    const result = {};

    Object.entries(selectedTools).forEach(([category, tools]) => {
      if (Array.isArray(tools) && tools.length > 0) {
        result[category] = topologicalSortTools(tools, this.dependencies);
      }
    });

    // FUNDAMENTALS VIRTUALIZATION
    if (this.fundamentals && this.fundamentals.length > 0) {
      result['Prerequisites'] = this.fundamentals;
    }

    return result;
  }

  // -------------------------------------------------
  // MAIN ORCHESTRATOR
  // -------------------------------------------------

  async generate() {
    console.log(`\u{1F3D7}\uFE0F [Multi-LLM] Starting generation for: ${this.careerName}`);
    const startTime = Date.now();

    const fundamentalsList = Array.isArray(this.fundamentals) ? this.fundamentals : [];
    const nonFundamentalTools = Object.entries(this.selectedTools)
      .filter(([category]) => category !== 'Prerequisites')
      .flatMap(([, tools]) => tools || []);

    this.onProgress({ phase: 'architect', message: 'Designing curriculum structure...' });

    // -- PHASE 1: ARCHITECT --
    let blueprintStructure = await this.runArchitectPhase();

    // FILTER: Match architect output against user's actual tool selection
    const expectedToolByKey = new Map();
    nonFundamentalTools.forEach((tool) => {
      getToolMatchKeys(tool).forEach((key) => {
        if (!expectedToolByKey.has(key)) {
          expectedToolByKey.set(key, tool);
        }
      });
    });

    const selectedToolLookup = new Map(
      [...Object.values(this.selectedTools).flat(), ...fundamentalsList].map((tool) => [
        tool.toLowerCase().trim(),
        tool
      ])
    );

    const resolveExpectedToolName = (candidateTool) => {
      const candidateKeys = getToolMatchKeys(candidateTool);
      for (const key of candidateKeys) {
        const matched = expectedToolByKey.get(key);
        if (matched) return matched;
      }

      // Last-resort fuzzy comparison (kept strict enough to avoid broad false positives)
      const normalizedCandidate = normalizeToolForComparison(candidateTool);
      const compactCandidate = compactToolKey(normalizedCandidate);

      return nonFundamentalTools.find((expectedTool) => {
        const normalizedExpected = normalizeToolForComparison(expectedTool);
        const compactExpected = compactToolKey(normalizedExpected);

        return (
          normalizedCandidate === normalizedExpected ||
          compactCandidate === compactExpected ||
          normalizedCandidate.includes(normalizedExpected) ||
          normalizedExpected.includes(normalizedCandidate) ||
          compactCandidate.includes(compactExpected) ||
          compactExpected.includes(compactCandidate)
        );
      });
    };

    blueprintStructure = blueprintStructure.map(planItem => {
      const matchedTool = resolveExpectedToolName(planItem.tool);

      if (!matchedTool) {
        const isFundamental = fundamentalsList.some(
          (fundamental) => normalizeToolForComparison(fundamental) === normalizeToolForComparison(planItem.tool)
        );
        if (!isFundamental) {
          console.log(`\u{1F6AB} [Filter] Architect hallucinated: "${planItem.tool}"`);
        }
        return null;
      }

      // Normalize back to user's original casing
      const originalTool = selectedToolLookup.get(matchedTool.toLowerCase().trim()) || matchedTool;

      if (normalizeToolForComparison(planItem.tool) !== normalizeToolForComparison(originalTool)) {
        console.log(`\u{1F527} [Filter] Normalized architect tool "${planItem.tool}" -> "${originalTool}"`);
      }

      planItem.tool = originalTool;
      return planItem;
    }).filter(Boolean);

    // Check for missing tools that the Architect didn't include
    const architectTools = new Set(blueprintStructure.map(p => p.tool.toLowerCase()));
    let missingTools = nonFundamentalTools.filter(t =>
      !architectTools.has(t.toLowerCase())
    );

    // Root-cause guard: models sometimes omit near-duplicate tools (e.g., SQL dialect pairs).
    // Run one targeted architect repair pass before hard-failing.
    if (missingTools.length > 0) {
      console.warn(`\u26A0\uFE0F [Architect] Initial plan missing ${missingTools.length} tools: ${missingTools.join(', ')}`);
      this.onProgress({
        phase: 'architect',
        message: `Recovering plans for missing tools: ${missingTools.join(', ')}`
      });

      const repairedItems = await this.runArchitectRepairPhase(missingTools);
      if (repairedItems.length > 0) {
        blueprintStructure.push(...repairedItems);
        console.log(`\u2705 [Architect-Repair] Recovered ${repairedItems.length} missing tool track(s)`);
      }

      const repairedArchitectTools = new Set(blueprintStructure.map(p => p.tool.toLowerCase()));
      missingTools = nonFundamentalTools.filter(t => !repairedArchitectTools.has(t.toLowerCase()));
    }

    if (missingTools.length > 0) {
      throw new RoadmapGenerationError(
        'MISSING_TOOLS',
        `The curriculum designer could not generate a plan for ${missingTools.length} tool(s): ${missingTools.join(', ')}. Please try again.`,
        { retryable: true, details: `Missing tools: ${missingTools.join(', ')}` }
      );
    }

    if (fundamentalsList.length > 0) {
      blueprintStructure.push({
        category: 'Prerequisites',
        tool: 'Core Fundamentals',
        proposedModules: fundamentalsList
      });
    }

    const totalTools = blueprintStructure.length;
    this.onProgress({ phase: 'builder', message: `Generating content for ${totalTools} tools...`, current: 0, total: totalTools });

    // -- PHASE 2: BUILDER --
    const fullSyllabus = await this.runBuilderPhase(blueprintStructure);

    // -- PHASE 3: INTEGRATION MANAGER --
    this.onProgress({ phase: 'integration', message: 'Analyzing cross-tool integration gaps...' });
    const integrationDomain = await this.runIntegrationPhase(fullSyllabus);

    if (integrationDomain) {
      fullSyllabus.push({
        tool: integrationDomain.tool || 'System Integration',
        category: integrationDomain.category || 'Integration & Deployment',
        modules: integrationDomain.modules || []
      });
      console.log(`   \u2705 Added integration domain`);
    }

    // -- FINAL VALIDATION --
    if (!fullSyllabus || fullSyllabus.length === 0) {
      throw new RoadmapGenerationError(
        'EMPTY_SYLLABUS',
        'The roadmap generation pipeline produced no content. Please try again.',
        { retryable: true }
      );
    }

    // -- COVERAGE REPORT --
    const coveredTools = new Set(fullSyllabus.map(s => s.tool.toLowerCase()));
    const uncoveredTools = nonFundamentalTools.filter(t => !coveredTools.has(t.toLowerCase()));
    if (uncoveredTools.length > 0) {
      console.warn(`\u{1F4CA} [Coverage] ${uncoveredTools.length} tools not in final syllabus: ${uncoveredTools.join(', ')}`);
    } else {
      console.log(`\u{1F4CA} [Coverage] 100% - all ${nonFundamentalTools.length} user tools covered`);
    }

    const duration = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`\u2705 [Multi-LLM] Generation complete in ${duration}s - ${fullSyllabus.length} domains`);

    this.onProgress({ phase: 'complete', message: `Roadmap generated in ${duration}s` });

    return {
      career: this.careerName,
      syllabus: fullSyllabus
    };
  }

  // -------------------------------------------------
  // PHASE 1: THE ARCHITECT
  // -------------------------------------------------

  async runArchitectPhase() {
    console.log(`\u{1F4D0} [Architect] Designing curriculum structure...`);

    const toolContext = Object.entries(this.selectedTools)
      .map(([category, tools]) => `CATEGORY "${category}": ${tools.join(', ')}`)
      .join('\n');

    // Build dependency context if available
    const depContext = Object.keys(this.dependencies).length > 0
      ? `\nDEPENDENCY MAP (learn prerequisites first):\n${Object.entries(this.dependencies).map(([tool, deps]) => `  ${tool} requires: ${deps.join(', ')}`).join('\n')}`
      : '';

    const prompt = `You are a **Principal Curriculum Director** designing a world-class "${this.careerName}" training program.

You must think from TWO PERSPECTIVES simultaneously:

AS A RECRUITER/HIRING MANAGER for a "${this.careerName}" role:
- What skills would you screen for on a resume?
- What topics would you ask about in a phone screen, technical interview, and system design round?
- What gaps would make you REJECT a candidate?

AS A CANDIDATE preparing to get hired as a "${this.careerName}":
- What do you need to learn from zero to confidently walk into any interview?
- What basics, patterns, pitfalls, and advanced topics must you master?
- What production experience would make you stand out from other candidates?

Your curriculum must leave ZERO gaps from either perspective.

---

TASK: Design the structural skeleton (module names only, NO content) for each tool in the stack below.

---

USER STACK:
${toolContext}
${depContext}

---

RULES:
1. TOOL NAMING: Return the "tool" name EXACTLY as listed above. Do NOT rename, suffix, or abbreviate.
   WRONG: "Node.js (Primary)", "React.js", "MongoDB 7", "JavaScript (ES2024)", "Docker 24". CORRECT: "Node.js", "React", "MongoDB", "JavaScript", "Docker".

2. MODULE DEPTH (by tool importance):
   - Core technologies (languages, main frameworks): 8-12 modules
   - Supporting tools (ORMs, state managers, CSS frameworks): 5-8 modules
   - Utilities (linters, formatters): 3-5 modules
   
3. MODULE NAMING - be specific and actionable:
   BAD: "Introduction", "Basics", "Advanced Topics"
   GOOD: "Event Loop & Async Patterns", "Component Reconciliation & Fiber", "Query Optimization & Indexing"

4. LEARNING ORDER: Within each tool, modules should flow:
   Foundations -> Core APIs -> Patterns & Architecture -> Production & Optimization

5. COMPETING TOOLS: If the stack has alternatives (e.g., PostgreSQL + MongoDB), keep them as separate entries. Do NOT merge or skip either.

6. EVERY tool in the USER STACK must appear in your output. Missing tools will cause a system error.

7. COMPLETENESS CHECKLIST — For EVERY tool, your modules MUST collectively cover ALL of these:
   a) Foundations & mental models (how it works under the hood — recruiters ask "explain how X works")
   b) Core APIs & daily-use features (the bread and butter a candidate uses every day on the job)
   c) Common patterns & best practices (what senior devs expect juniors to follow)
   d) Common pitfalls & anti-patterns (what breaks in production — interviewers love asking these)
   e) Advanced architecture & system design (how to scale, structure, and optimize with this tool)
   f) Testing & debugging strategies (how to test, profile, and troubleshoot — required in every job)
   g) Security & error handling (production-grade hardening — a must for any real role)
   h) Production deployment & real-world ops (CI/CD, monitoring, logging — what you do day 1 on the job)
   i) Interview preparation (common coding challenges, trivia, and system design questions for this tool)
   If a tool is interview-heavy (languages, databases, core frameworks), lean toward 10-12 modules.
   Do NOT leave ANY gap that a recruiter would notice or a candidate would be caught off-guard by.

---

OUTPUT FORMAT (strict JSON only — no markdown wrappers):
IMPORTANT: The content below is just an illustrative example. You MUST generate modules completely specific to EACH tool in the USER STACK!

{
  "plan": [
    {
      "category": "<Category Name>",
      "tool": "<Tool Name>",
      "proposedModules": [
        "<Highly Specific Module 1 for this tool>",
        "<Highly Specific Module 2 for this tool>",
        "<Highly Specific Module 3 for this tool>",
        "... continue for 8-12 modules if it's a core tech"
      ]
    },
    {
      "category": "<Another Category>",
      "tool": "<Another Tool>",
      "proposedModules": [
        "<Specific Module 1>",
        "<Specific Module 2>",
        "... continue based on depth rules"
      ]
    }
  ]
}`;

    try {
      const response = await callWithCascade('CAREER_ROADMAP_ARCHITECT', prompt, {
        systemPrompt: `You are a meticulous Curriculum Architect who has spent 15 years both HIRING and BEING HIRED as a ${this.careerName}. You know exactly what recruiters screen for and what candidates struggle with. You hate fluff — every module must earn its place by being something a recruiter would ask about or a candidate would need on the job. Output strict JSON only.`,
        maxTokens: 4000,
        temperature: 0.15,
        _label: 'Architect'
      });

      const parsed = parseJSONResponse(response);
      if (!parsed.plan || !Array.isArray(parsed.plan)) {
        throw new Error("Architect response missing 'plan' array.");
      }

      console.log(`\u{1F4D0} [Architect] Designed ${parsed.plan.length} tool tracks`);
      return parsed.plan;

    } catch (error) {
      console.error("\u274C [Architect] Primary failed:", error.message);

      // Retry with fallback model
      console.log("\uD83D\uDD04 [Architect] Retrying with fallback model...");
      this.onProgress({ phase: 'architect', message: 'Retrying curriculum design...' });

      try {
        const retryResponse = await callWithCascade('CAREER_ROADMAP_ARCHITECT', prompt, {
          systemPrompt: `You are a meticulous Curriculum Architect who has spent 15 years both HIRING and BEING HIRED as a ${this.careerName}. You know exactly what recruiters screen for and what candidates struggle with. You hate fluff — every module must earn its place by being something a recruiter would ask about or a candidate would need on the job. Output strict JSON only.`,
          maxTokens: 4000,
          temperature: 0.15,
          _label: 'Architect-Retry'
        });

        const retryParsed = parseJSONResponse(retryResponse);
        if (retryParsed.plan && Array.isArray(retryParsed.plan)) {
          console.log(`\uD83D\uDCD0 [Architect-Retry] Designed ${retryParsed.plan.length} tool tracks`);
          return retryParsed.plan;
        }
      } catch (retryError) {
        console.error("\u274C [Architect] Retry also failed:", retryError.message);
      }

      throw new RoadmapGenerationError(
        'ARCHITECT_FAILED',
        'Failed to design the curriculum structure. Both primary and fallback models were unavailable. Please try again.',
        { retryable: true, details: error.message }
      );
    }
  }

  // -------------------------------------------------
  // ARCHITECT REPAIR PHASE (MISSING TOOLS ONLY)
  // -------------------------------------------------

  findCategoryForTool(toolName) {
    const targetKeys = new Set(getToolMatchKeys(toolName));

    for (const [category, tools] of Object.entries(this.selectedTools)) {
      if (category === 'Prerequisites') continue;

      for (const tool of (tools || [])) {
        const keys = getToolMatchKeys(tool);
        if (keys.some((k) => targetKeys.has(k))) {
          return category;
        }
      }
    }

    return null;
  }

  async runArchitectRepairPhase(missingTools) {
    if (!Array.isArray(missingTools) || missingTools.length === 0) return [];

    const missingToolContext = missingTools
      .map((tool) => `CATEGORY "${this.findCategoryForTool(tool) || 'General'}": ${tool}`)
      .join('\n');

    const prompt = `You are a meticulous Curriculum Architect designing a career roadmap for "${this.careerName}".

Your previous output omitted some required tools. Generate plans ONLY for the missing tools below.

MISSING TOOLS (must all appear, exact names):
${missingToolContext}

RULES:
1. Return each "tool" EXACTLY as listed above.
2. Include every missing tool exactly once.
3. Do not include any tool outside the missing tools list.
4. Each tool needs 6-10 specific module titles in logical learning order.
5. Module titles must be specific and technical, not generic placeholders.

OUTPUT FORMAT (strict JSON only):
{
  "plan": [
    {
      "category": "<Category Name>",
      "tool": "<Exact Missing Tool Name>",
      "proposedModules": [
        "<Specific Module 1>",
        "<Specific Module 2>"
      ]
    }
  ]
}`;

    try {
      const response = await callWithCascade('CAREER_ROADMAP_ARCHITECT', prompt, {
        systemPrompt: `You are a strict JSON curriculum architect API. Repair coverage gaps for missing tools only. Output strict JSON only.`,
        maxTokens: Math.min(3200, 1200 + (missingTools.length * 600)),
        temperature: 0.1,
        _label: 'Architect-Repair'
      });

      const parsed = parseJSONResponse(response);
      if (!parsed.plan || !Array.isArray(parsed.plan)) {
        console.warn('\u26A0\uFE0F [Architect-Repair] Missing or invalid plan array');
        return [];
      }

      const missingByKey = new Map();
      missingTools.forEach((tool) => {
        getToolMatchKeys(tool).forEach((key) => {
          if (!missingByKey.has(key)) {
            missingByKey.set(key, tool);
          }
        });
      });

      const repaired = [];
      const seen = new Set();

      parsed.plan.forEach((item) => {
        if (!item || typeof item !== 'object') return;

        const matched = getToolMatchKeys(item.tool)
          .map((key) => missingByKey.get(key))
          .find(Boolean);

        if (!matched || seen.has(matched)) return;

        const proposedModules = Array.isArray(item.proposedModules)
          ? item.proposedModules.map((m) => String(m || '').trim()).filter(Boolean)
          : [];

        if (proposedModules.length === 0) {
          console.warn(`\u26A0\uFE0F [Architect-Repair] Skipping "${matched}" - no modules returned`);
          return;
        }

        repaired.push({
          category: this.findCategoryForTool(matched) || item.category || 'General',
          tool: matched,
          proposedModules
        });

        seen.add(matched);
      });

      return repaired;
    } catch (error) {
      console.warn(`\u26A0\uFE0F [Architect-Repair] Failed: ${error.message}`);
      return [];
    }
  }

  // getCategoryAwareFallbackModules — REMOVED (all-or-nothing: no fallback stubs)

  // -------------------------------------------------
  // PHASE 2: THE BUILDER
  // -------------------------------------------------

  async runBuilderPhase(blueprintPlan) {
    console.log(`\u{1F528} [Builder] Processing ${blueprintPlan.length} tools (concurrency: ${this.concurrencyLimit})...`);

    const finalSyllabus = [];
    const queue = [...blueprintPlan];
    const workers = [];
    let completedCount = 0;
    const totalCount = blueprintPlan.length;

    const workerProcess = async () => {
      while (queue.length > 0) {
        const item = queue.shift();
        if (!item) continue;

        let result = await this.processTool(item);

        // Retry once on failure
        if (!result) {
          console.log(`   \u26A0\uFE0F [Retry] ${item.tool} - retrying after ${this.builderRetryDelayMs / 1000}s...`);
          await new Promise(r => setTimeout(r, this.builderRetryDelayMs));
          result = await this.processTool(item);
        }

        if (result) {
          finalSyllabus.push(result);
        } else {
          // All-or-nothing: fail immediately on any tool failure
          throw new RoadmapGenerationError(
            'BUILDER_FAILED',
            `Failed to generate content for "${item.tool}" after multiple attempts. Please try again.`,
            { retryable: true, details: `Failed tool: ${item.tool}` }
          );
        }

        completedCount++;
        this.onProgress({
          phase: 'builder',
          message: `Built "${item.tool}" syllabus`,
          current: completedCount,
          total: totalCount,
          tool: item.tool
        });
      }
    };

    const activeWorkers = Math.min(this.concurrencyLimit, blueprintPlan.length);
    for (let i = 0; i < activeWorkers; i++) {
      workers.push(workerProcess());
    }

    await Promise.all(workers);

    return finalSyllabus;
  }

  // -------------------------------------------------
  // BUILDER AGENT - Single Tool
  // -------------------------------------------------

  async processTool(blueprintItem) {
    const { tool, category, proposedModules } = blueprintItem;

    // Special handling for Fundamentals
    if (tool === 'Core Fundamentals' || category === 'Prerequisites') {
      return await this.processVirtualFundamentalsTool(proposedModules);
    }

    console.log(`   > \u{1F916} [Agent: ${tool}] Generating deep content...`);

    const allTools = Object.values(this.selectedTools).flat();
    const integrationHints = this.generateIntegrationHints(tool, allTools);
    const modulesList = proposedModules.map((m, i) => `${i + 1}. ${m}`).join('\n');
    const currentYear = new Date().getFullYear();

    const prompt = `You are a **Senior ${tool} Engineer & Technical Instructor** who has:
- Conducted 100+ technical interviews hiring for "${this.careerName}" roles
- Been through the interview process yourself at top companies
- Shipped ${tool} to production serving millions of users

You must design this curriculum from TWO perspectives:

RECRUITER PERSPECTIVE: "If I'm interviewing a ${this.careerName} candidate about ${tool}, what MUST they know? What questions will I ask? What answers would impress me vs. disappoint me?"

CANDIDATE PERSPECTIVE: "If I'm preparing for a ${this.careerName} role, what ${tool} knowledge do I need to confidently answer any question? What basics can't I skip? What advanced topics will set me apart? What pitfalls will I encounter in my first month on the job?"

The learner is studying a full stack: [${allTools.join(', ')}].
You are building the detailed syllabus for **"${tool}"** (Category: ${category}).

---

INTEGRATION CONTEXT:
While teaching "${tool}", create natural bridges to these co-selected technologies:
${integrationHints}
Do NOT teach other tools in depth, but DO include integration topics (e.g., "Connecting ${tool} to [other tool]").${this.trendContext ? `

---

MARKET CONTEXT (${currentYear}):
Career Path: ${this.archetype || this.careerName}
${this.trendContext}
Prioritize trending patterns, modern APIs, and current best practices in your topic choices.${this._getArchetypeInstruction()}` : ''}

---

INPUT MODULES (preserve every module — do not skip or merge):
${modulesList}

---

TASK: For each module above, generate 2-4 Topics, each containing 5-10 Units. Do NOT compress the curriculum. The goal is COMPLETE mastery that satisfies both recruiters and candidates.

1. UNIT TYPES (Use flexibly — the number AND mix of types should VARY per topic):
- "concept"         : Theory, APIs, Mental Models, Architecture, Internals
- "deep-dive"       : Under-the-hood exploration, source code walkthrough, algorithm internals
- "practice"        : Labs, Exercises, Mini-projects, Interview-style Challenges
- "pattern"         : Best Practices, Industry Standards, Design Patterns, Real-world Usage
- "pitfall"         : Specific gotchas, anti-patterns, debugging scenarios, production incidents
- "real-world-case" : Case study, production incident analysis, post-mortem walkthrough
- "capstone"        : Large consolidating project (only at the end of a module)

CRITICAL: Each topic should have a DIFFERENT number of units (between 3 and 10) and a DIFFERENT mix of types. Do NOT repeat the same unit-type sequence across topics.

2. SPECIFICITY & FLEXIBILITY:
- Do NOT force a rigid 1-to-1 mapping of these types for every topic. A topic might need 4 'concept' units, 2 'pitfall' units, and 1 'practice' unit based on what makes logical sense.
- Make unit titles highly specific to the technology. Use the actual API names, algorithm names, config options, CLI flags — whatever is relevant.
- Avoid repeating generic prefixes like "Pattern: " or "Anti-Pattern: ". Just use the actual topic name natively.

3. DUAL-PERSPECTIVE DEPTH:
RECRUITER CHECKLIST — Each module MUST include topics a recruiter would screen for:
   - "How does X work under the hood?" → concept units covering internals
   - "What are common mistakes with X?" → pitfall units covering gotchas and anti-patterns
   - "How would you design/scale X?" → pattern units covering architecture decisions
   - "Show me you can build with X" → practice units with real coding tasks

CANDIDATE CHECKLIST — Each module MUST prepare the learner to:
   - Explain the tool confidently in interviews (concepts & mental models)
   - Write production code on day 1 (patterns & best practices)
   - Debug issues without hand-holding (pitfalls, error scenarios, troubleshooting)
   - Handle interview coding challenges (practice units with interview-style problems)
   - Discuss trade-offs and alternatives intelligently (advanced architecture topics)

4. METADATA:
- Time Estimate: add estimatedHours per topic (integer hours, realistic for an intermediate learner).
- Difficulty: "beginner", "intermediate", or "advanced".
- Description: one-sentence outcome summary (what the learner CAN DO).

---

QUALITY RULES:
- NO generic titles ("What is X?", "Introduction to X"). Be SPECIFIC.
- Use ${currentYear} best practices.
- Final module MUST include a "Capstone Lab" unit.
- At least ONE module must include an integration unit connecting to another tool in the stack.
- Every module from the INPUT list MUST appear in your output. Do NOT drop or merge modules.

BANNED PHRASES — You are STRICTLY FORBIDDEN from using these lazy patterns in unit titles:
- "Common [X] Pitfalls" → Instead name the SPECIFIC pitfall (e.g., "Accidental Property Overwriting in Merged Interfaces")
- "[X] Best Practices" → Instead name the SPECIFIC practice (e.g., "Discriminated Unions for Exhaustive Type Narrowing")
- "[X] Practice Lab" → Instead name WHAT is being built (e.g., "Lab: Building a Type-Safe API Client with Generics")
- "Understanding [X]" → Instead name what SPECIFICALLY is being understood (e.g., "Structural vs. Nominal Typing in ${tool}")
- "Introduction to [X]" → Instead start with the SPECIFIC concept (e.g., "Covariance and Contravariance in Generic Types")
- "Overview of [X]" → Banned. Always be specific.
If a unit title could apply to ANY technology by swapping the name, it is too generic. Rewrite it.

---

OUTPUT FORMAT (strict JSON only — no markdown wrappers):
IMPORTANT: Study these TWO examples carefully. Notice how they have DIFFERENT numbers of units and DIFFERENT type distributions. Your output MUST show similar variety across topics.

{
  "tool": "${tool}",
  "category": "${category}",
  "modules": [
    {
      "moduleTitle": "<Specific Module Name for ${tool}>",
      "topics": [
        {
          "topicTitle": "<Specific Topic A — e.g., a performance or internals topic>",
          "description": "<Outcome: what the learner CAN DO>",
          "difficulty": "advanced",
          "estimatedHours": 3,
          "units": [
            { "title": "<Specific internal mechanism of ${tool}>", "type": "concept" },
            { "title": "<Source-level deep dive into how ${tool} handles this>", "type": "deep-dive" },
            { "title": "<Exactly what breaks when you do Y wrong>", "type": "pitfall" },
            { "title": "<Specific named technique to avoid this>", "type": "pattern" },
            { "title": "<Lab: Build/Refactor a specific thing using this knowledge>", "type": "practice" }
          ]
        },
        {
          "topicTitle": "<Specific Topic B — e.g., a deployment or integration topic>",
          "description": "<Outcome: what the learner CAN DO>",
          "difficulty": "intermediate",
          "estimatedHours": 2,
          "units": [
            { "title": "<Key concept for this deployment scenario>", "type": "concept" },
            { "title": "<Case Study: How Company X solved this in production>", "type": "real-world-case" },
            { "title": "<Lab: Replicate this scenario end-to-end>", "type": "practice" }
          ]
        }
      ]
    }
  ]
}

(Notice: Topic A has 5 units [concept, deep-dive, pitfall, pattern, practice]. Topic B has 3 units [concept, real-world-case, practice]. YOUR topics should each have their own unique mix.)

FIELD RULES:
- "difficulty": one of "beginner", "intermediate", "advanced"
- "description": concise, outcome-focused (what the learner CAN DO after completing this topic)
- "type": one of "concept", "deep-dive", "practice", "pattern", "pitfall", "real-world-case", "capstone" — drives UI rendering`;

    try {
      const response = await callWithCascade('CAREER_ROADMAP_BUILDER', prompt, {
        systemPrompt: `You are a battle-tested ${tool} expert who has both HIRED and BEEN HIRED for ${this.careerName} roles. You know every interview question, every production gotcha, every pattern that separates juniors from seniors. Generate curriculum that leaves zero gaps from either the recruiter's or the candidate's perspective. Output strict JSON only.`,
        maxTokens: 5000,
        temperature: 0.45,
        _label: `Builder:${tool}`
      });

      const parsed = parseJSONResponse(response);
      const validation = validateToolOutput(parsed, tool, category);

      if (!validation.valid) {
        console.warn(`   \u26A0\uFE0F [Validation: ${tool}] Issues: ${validation.errors.join('; ')}`);
      }

      return validation.data;

    } catch (error) {
      console.error(`   \u274C [Agent: ${tool}] Failed:`, error.message);
      return null;
    }
  }

  // -------------------------------------------------
  // FUNDAMENTALS BUILDER
  // -------------------------------------------------

  async processVirtualFundamentalsTool(fundamentalConcepts) {
    console.log(`   > \u{1F916} [Fundamentals] Generating core concepts...`);

    const conceptsList = fundamentalConcepts.map((c, i) => `${i + 1}. ${c}`).join('\n');

    const prompt = `You are a **Lead Instructor for Core Computer Science Concepts**.
The learner's target career is: **"${this.careerName}"**.

---

TASK: Design a detailed learning path for these fundamental concepts:
${conceptsList}

For EACH concept, generate a Module with 2-4 Topics, each containing 5-10 specific Units.
These fundamentals serve as prerequisites before the learner specializes in specific tools.
They must be rigorous enough that the learner can confidently answer interview questions about these fundamentals for a "${this.careerName}" role.

---

QUALITY RULES:
- Deep yet Accessible: Explain complex ideas without sacrificing rigor.
- Universal: Show how each concept applies across domains.
- Hands-On: Include practice/lab units and interview-style challenges.
- Flexible Types: Use "concept", "deep-dive", "practice", "pattern", "pitfall", and "real-world-case" types. Each topic should have a DIFFERENT number of units (3-10) and a DIFFERENT mix of types. Do NOT repeat the same type sequence across topics.
- Specificity: Use highly descriptive and specific unit titles. Avoid generic prefixes.
- Hirability: Cover edge cases, debugging scenarios, and real-world failure modes — not just textbook definitions. Include common interview questions as practice units where relevant.

BANNED PHRASES in unit titles:
- "Common [X] Pitfalls" → Name the SPECIFIC pitfall
- "[X] Best Practices" → Name the SPECIFIC practice
- "[X] Practice Lab" → Name WHAT is being built
- "Understanding [X]" / "Introduction to [X]" / "Overview of [X]" → Always be specific
If a title could apply to ANY concept by swapping the name, it is too generic. Rewrite it.

---

OUTPUT FORMAT (strict JSON only — no markdown wrappers):
IMPORTANT: Study BOTH examples. Notice they have DIFFERENT unit counts and DIFFERENT type distributions. Your output MUST show similar variety.

{
  "tool": "Core Fundamentals",
  "category": "Prerequisites",
  "modules": [
    {
      "moduleTitle": "<Specific Fundamental Concept>",
      "topics": [
        {
          "topicTitle": "<Specific Sub-topic A — e.g., a theory-heavy topic>",
          "description": "<What the learner will master>",
          "difficulty": "beginner",
          "estimatedHours": 8,
          "units": [
            { "title": "<Specific mechanism or principle>", "type": "concept" },
            { "title": "<Under-the-hood exploration>", "type": "deep-dive" },
            { "title": "<Specific named pattern>", "type": "pattern" },
            { "title": "<Exactly what goes wrong when you do Y>", "type": "pitfall" },
            { "title": "<Lab: Build something concrete>", "type": "practice" }
          ]
        },
        {
          "topicTitle": "<Specific Sub-topic B — e.g., an applied topic>",
          "description": "<What the learner will master>",
          "difficulty": "intermediate",
          "estimatedHours": 6,
          "units": [
            { "title": "<Key concept>", "type": "concept" },
            { "title": "<Case Study: Real production scenario>", "type": "real-world-case" },
            { "title": "<Lab: Hands-on exercise>", "type": "practice" }
          ]
        }
      ]
    }
  ]
}

(Notice: Topic A has 5 units. Topic B has 3 units. YOUR topics should each have their own unique mix.)

FIELD RULES:
- "difficulty": one of "beginner", "intermediate", "advanced"
- "description": concise, outcome-focused (what the learner CAN DO after completing this topic)
- "estimatedHours": integer, realistic for an intermediate learner
- "type": one of "concept", "deep-dive", "practice", "pattern", "pitfall", "real-world-case" — drives UI rendering`;

    try {
      const response = await callWithCascade('CAREER_ROADMAP_BUILDER', prompt, {
        systemPrompt: `You are a senior CS instructor who has both interviewed candidates and coached them for ${this.careerName} roles. You know which fundamentals recruiters quiz on and which ones candidates stumble on. Generate prerequisite content that covers basics, patterns, pitfalls, and advanced edge cases — leaving no gap from either perspective. Output strict JSON only.`,
        maxTokens: 5000,
        temperature: 0.45,
        _label: 'Builder:Fundamentals'
      });

      const parsed = parseJSONResponse(response);
      const validation = validateToolOutput(parsed, 'Core Fundamentals', 'Prerequisites');

      if (!validation.valid) {
        console.warn(`   \u26A0\uFE0F [Validation: Fundamentals] Issues: ${validation.errors.join('; ')}`);
      }

      return validation.data;

    } catch (error) {
      console.error(`   \u274C [Fundamentals] Failed:`, error.message);
      return null;
    }
  }

  // -------------------------------------------------
  // ARCHETYPE-AWARE BUILDER INSTRUCTIONS
  // -------------------------------------------------

  _getArchetypeInstruction() {
    if (!this.archetype) return '';

    const instructions = {
      ENGINEERING_IMPLEMENTATION: '\nFocus: production code quality, design patterns, CI/CD integration, code review practices, and scalable architecture.',
      DATA_RESEARCH: '\nFocus: datasets, notebooks/REPL workflows, experiment tracking, statistical rigor, and reproducibility. Prefer hands-on data exploration over pure theory.',
      PRODUCT_STRATEGY: '\nFocus: user-facing features, A/B testing, analytics instrumentation, rapid prototyping, and cross-functional delivery workflows.',
      INFRA_PLATFORM: '\nFocus: Infrastructure-as-Code patterns, observability & monitoring, incident response, container orchestration, and reliability engineering.',
      SECURITY_COMPLIANCE: '\nFocus: threat modeling, secure coding patterns, vulnerability scanning, compliance frameworks, and audit trail implementation.'
    };

    return instructions[this.archetype] || '';
  }

  // -------------------------------------------------
  // DYNAMIC INTEGRATION HINTS (replaces hardcoded map)
  // -------------------------------------------------

  generateIntegrationHints(currentTool, allTools) {
    const hints = [];
    const toolLower = currentTool.toLowerCase();

    // Category-aware pairing: tools in the same stack are natural integration points
    const toolCategories = {};
    Object.entries(this.selectedTools).forEach(([category, tools]) => {
      tools.forEach(t => { toolCategories[t.toLowerCase()] = category; });
    });

    const currentCategory = toolCategories[toolLower] || '';

    allTools.forEach(tool => {
      const otherLower = tool.toLowerCase();
      if (otherLower === toolLower) return;

      const otherCategory = toolCategories[otherLower] || '';

      // Cross-category integrations are always relevant
      if (otherCategory !== currentCategory && otherCategory !== 'Prerequisites') {
        hints.push(`- **${tool}** (${otherCategory}): Show how ${currentTool} connects to ${tool} in a real project.`);
      }
    });

    // If same-category tools exist (e.g., React + Next.js both in Frontend), hint at complementary usage
    allTools.forEach(tool => {
      const otherLower = tool.toLowerCase();
      if (otherLower === toolLower) return;
      const otherCategory = toolCategories[otherLower] || '';
      if (otherCategory === currentCategory && currentCategory !== 'Prerequisites') {
        hints.push(`- **${tool}** (same category): Show how ${currentTool} and ${tool} complement each other.`);
      }
    });

    if (hints.length === 0) {
      return '- Focus on core mastery - limited integration points with other tools.';
    }

    const maxHints = 6;
    if (hints.length > maxHints) {
      console.warn(
        `[Integration Hints] Generated ${hints.length} hints for "${currentTool}" but truncating to ${maxHints} to control prompt size.`
      );
      const visibleHints = hints.slice(0, maxHints).join('\n');
      const truncationNote = '\n- _Additional integration opportunities exist; focus on these high-impact integrations first._';
      return visibleHints + truncationNote;
    }

    return hints.join('\n');
  }

  // -------------------------------------------------
  // PHASE 3: INTEGRATION MANAGER
  // -------------------------------------------------

  async runIntegrationPhase(completedSyllabus) {
    console.log(`\u{1F517} [Integration Manager] Scanning for cross-tool gaps...`);

    const allTools = Object.entries(this.selectedTools)
      .filter(([category]) => category !== 'Prerequisites')
      .flatMap(([, tools]) => tools);

    if (allTools.length < 3) {
      console.log(`   \u2139\uFE0F [Integration] < 3 tools, skipping`);
      return null;
    }

    // Summarize what's already covered to avoid duplication
    const existingTopics = completedSyllabus
      .map(s => `${s.tool}: ${(s.modules || []).map(m => m.moduleTitle).join(', ')}`)
      .join('\n');

    const prompt = `Analyze this full-stack for a "${this.careerName}" role: [${allTools.join(', ')}].

---

EXISTING COVERAGE (already generated per-tool):
${existingTopics}

---

TASK: Determine if a CRITICAL cross-tool integration domain is MISSING.

---

CHECK FOR:
- End-to-end request flow (Frontend -> API -> Database -> Response)
- Deployment pipeline (Build -> Container -> CI/CD -> Cloud)
- Data flow (Ingestion -> Processing -> Storage -> Serving)

---

RULES:
- If the per-tool modules already cover integration well (check EXISTING COVERAGE), return {"needed": false}.
- Only generate content that is NOT already covered.
- Each module should have 2-4 topics with 5-10 units per topic.
- Use a flexible mix of "concept", "practice", "pattern", and "pitfall" unit types based on the content needs.
- Provide highly specific, technical unit titles without generic prefixes.
- Include estimatedHours (integer hours) for each topic.

---

OUTPUT FORMAT (strict JSON only — no markdown wrappers):
IMPORTANT: The content below is structural. Generate titles that reflect integrating the ACTUAL components of this specific stack!

{
  "needed": true,
  "reason": "Brief explanation",
  "domain": {
    "category": "Integration & Deployment",
    "tool": "System Integration",
    "modules": [
      {
        "moduleTitle": "<Integration Module Name (e.g., End-to-End Request Flow)>",
        "topics": [
          {
            "topicTitle": "<Specific Topic connecting multiple tools>",
            "estimatedHours": 8,
            "units": [
              { "title": "<Concept connecting Tool A and Tool B>", "type": "concept" },
              { "title": "<Common Integration Pitfall>", "type": "pitfall" },
              { "title": "<Lab applying multiple tools together>", "type": "practice" }
            ]
          }
        ]
      }
    ]
  }
}`;

    try {
      const response = await callWithCascade('CAREER_ROADMAP_INTEGRATION', prompt, {
        systemPrompt: "You are a systems architect. Identify missing integration points. Output strict JSON only.",
        maxTokens: 3000,
        temperature: 0.15,
        _label: 'Integration'
      });

      const parsed = parseJSONResponse(response);

      if (parsed.needed && parsed.domain) {
        console.log(`\u2705 [Integration] Added cross-tool integration domain`);
        return parsed.domain;
      }

      console.log(`   \u2139\uFE0F [Integration] Not needed - existing coverage is sufficient`);
      return null;

    } catch (error) {
      console.error(`\u274C [Integration] Failed:`, error.message);
      throw new RoadmapGenerationError(
        'INTEGRATION_FAILED',
        'There was a problem during the cross-tool integration analysis phase. Please try again.',
        { retryable: true, details: error.message }
      );
    }
  }
}

module.exports = MultiLLMRoadmapGenerator;
