const {
  callLLMWithFallback,
  parseJSONResponse
} = require('../roadmapLLMService');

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
 * - Groq-primary / OpenRouter-fallback LLM calls (via callLLMWithFallback)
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
    this.onProgress = opts.onProgress || (() => {});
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
    const allowedTools = new Set(
      nonFundamentalTools.map(t => t.toLowerCase().trim())
    );

    blueprintStructure = blueprintStructure.map(planItem => {
      const normalizedPlanTool = planItem.tool.toLowerCase().trim();

      const matchedTool = [...allowedTools].find(userTool =>
        normalizedPlanTool === userTool ||
        normalizedPlanTool.includes(userTool) ||
        userTool.includes(normalizedPlanTool)
      );

      if (!matchedTool) {
        const isFundamental = fundamentalsList.some(
          (fundamental) => fundamental.toLowerCase().trim() === normalizedPlanTool
        );
        if (!isFundamental) {
          console.log(`\u{1F6AB} [Filter] Architect hallucinated: "${planItem.tool}"`);
        }
        return null;
      }

      // Normalize back to user's original casing
      const originalTool = [
        ...Object.values(this.selectedTools).flat(),
        ...(this.fundamentals || [])
      ].find(t => t.toLowerCase().trim() === matchedTool) || matchedTool;

      planItem.tool = originalTool;
      return planItem;
    }).filter(Boolean);

    // Check for missing tools that the Architect didn't include
    const architectTools = new Set(blueprintStructure.map(p => p.tool.toLowerCase()));
    const missingTools = nonFundamentalTools.filter(t =>
      !architectTools.has(t.toLowerCase())
    );

    if (missingTools.length > 0) {
      console.warn(`\u26A0\uFE0F [Architect] Missing ${missingTools.length} tools: ${missingTools.join(', ')}. Adding fallback entries...`);

      // If ALL tools are missing, Architect fully failed — notify the user
      if (missingTools.length === nonFundamentalTools.length) {
        this.onProgress({ phase: 'architect', message: 'Using standard curriculum structure (architect unavailable)' });
      }

      missingTools.forEach(tool => {
        const category = Object.entries(this.selectedTools).find(
          ([, tools]) => tools.includes(tool)
        )?.[0] || 'General';

        blueprintStructure.push({
          category,
          tool,
          proposedModules: this.getCategoryAwareFallbackModules(tool, category)
        });
      });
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

---

TASK: Design the structural skeleton (module names only, NO content) for each tool in the stack below.

---

USER STACK:
${toolContext}
${depContext}

---

RULES:
1. TOOL NAMING: Return the "tool" name EXACTLY as listed above. Do NOT rename, suffix, or abbreviate.
   WRONG: "Node.js (Primary)", "React.js". CORRECT: "Node.js", "React".

2. MODULE DEPTH (by tool importance):
   - Core technologies (languages, main frameworks): 6-10 modules
   - Supporting tools (ORMs, state managers, CSS frameworks): 3-5 modules
   - Utilities (linters, formatters): 2-3 modules
   
3. MODULE NAMING - be specific and actionable:
   BAD: "Introduction", "Basics", "Advanced Topics"
   GOOD: "Event Loop & Async Patterns", "Component Reconciliation & Fiber", "Query Optimization & Indexing"

4. LEARNING ORDER: Within each tool, modules should flow:
   Foundations -> Core APIs -> Patterns & Architecture -> Production & Optimization

5. COMPETING TOOLS: If the stack has alternatives (e.g., PostgreSQL + MongoDB), keep them as separate entries. Do NOT merge or skip either.

6. EVERY tool in the USER STACK must appear in your output. Missing tools will cause a system error.

---

OUTPUT FORMAT (strict JSON only — no markdown wrappers):
{
  "plan": [
    {
      "category": "Frontend",
      "tool": "React",
      "proposedModules": [
        "React Mental Model & JSX Compilation",
        "Component Patterns & Composition",
        "Hooks Deep Dive & Custom Hooks",
        "State Management Architecture",
        "Server Components & Streaming SSR",
        "Performance Profiling & Optimization",
        "Testing React Applications",
        "Production Build & Deployment"
      ]
    }
  ]
}`;

    try {
      const response = await callLLMWithFallback(prompt, {
        systemPrompt: "You are a meticulous Curriculum Architect for a tech learning platform. You hate fluff. You prioritize industry-standard skills over textbook theory. Output strict JSON only.",
        maxTokens: 4000,
        temperature: 0.15,
        groqModel: process.env.GROQ_ARCHITECT_MODEL || "llama-3.3-70b-versatile",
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
        const retryResponse = await callLLMWithFallback(prompt, {
          systemPrompt: "You are a meticulous Curriculum Architect for a tech learning platform. You hate fluff. You prioritize industry-standard skills over textbook theory. Output strict JSON only.",
          maxTokens: 4000,
          temperature: 0.15,
          groqModel: process.env.GROQ_BUILDER_MODEL || "meta-llama/llama-4-scout-17b-16e-instruct",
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

      return [];
    }
  }

  // -------------------------------------------------
  // CATEGORY-AWARE FALLBACK TEMPLATES
  // -------------------------------------------------

  getCategoryAwareFallbackModules(tool, category) {
    const cat = (category || '').toLowerCase();

    if (cat.includes('database') || cat.includes('data')) {
      return [
        `${tool} Architecture & Data Modeling`,
        `${tool} Query Language & CRUD Operations`,
        `${tool} Indexing, Performance & Query Optimization`,
        `${tool} Replication, Backups & Production Operations`
      ];
    }
    if (cat.includes('frontend') || cat.includes('ui')) {
      return [
        `${tool} Component Architecture & Rendering Model`,
        `${tool} State Management & Data Flow`,
        `${tool} Routing, Forms & API Integration`,
        `${tool} Performance Optimization & Testing`
      ];
    }
    if (cat.includes('backend') || cat.includes('server') || cat.includes('api')) {
      return [
        `${tool} Runtime Model & Core APIs`,
        `${tool} Middleware, Routing & Authentication`,
        `${tool} Database Integration & ORM Patterns`,
        `${tool} Error Handling, Logging & Production Hardening`
      ];
    }
    if (cat.includes('devops') || cat.includes('infra') || cat.includes('cloud') || cat.includes('ci')) {
      return [
        `${tool} Core Concepts & Setup`,
        `${tool} Configuration as Code & Automation`,
        `${tool} Monitoring, Observability & Alerting`,
        `${tool} Scaling, Security & Incident Response`
      ];
    }
    if (cat.includes('testing') || cat.includes('qa')) {
      return [
        `${tool} Test Strategy & Framework Setup`,
        `${tool} Unit & Integration Testing Patterns`,
        `${tool} Mocking, Fixtures & Test Data`,
        `${tool} CI Integration & Coverage Optimization`
      ];
    }
    if (cat.includes('style') || cat.includes('css')) {
      return [
        `${tool} Design System & Core Utilities`,
        `${tool} Responsive Layouts & Component Styling`,
        `${tool} Theming, Customization & Dark Mode`,
        `${tool} Performance & Production Build`
      ];
    }
    // Generic fallback
    return [
      `${tool} Foundations & Core Concepts`,
      `${tool} Practical Patterns & APIs`,
      `${tool} Advanced Techniques & Best Practices`,
      `${tool} Production Workflows & Integration`
    ];
  }

  // -------------------------------------------------
  // PHASE 2: THE BUILDER
  // -------------------------------------------------

  async runBuilderPhase(blueprintPlan) {
    console.log(`\u{1F528} [Builder] Processing ${blueprintPlan.length} tools (concurrency: ${this.concurrencyLimit})...`);

    const finalSyllabus = [];
    const queue = [...blueprintPlan];
    const workers = [];
    const failedItems = [];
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
          console.error(`   \u274C [Failed] ${item.tool} - skipped after retry`);
          failedItems.push(item.tool);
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

    if (failedItems.length > 0) {
      console.warn(`\u26A0\uFE0F [Builder] ${failedItems.length} failed: ${failedItems.join(', ')}`);
    }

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

    const prompt = `You are a **Senior ${tool} Engineer & Technical Instructor**.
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

TASK: For each module above, generate 1 Topic with 5-8 Units following Bloom's Taxonomy:
1. Concept - "Mental Model: How X works under the hood"
2. API/Syntax - "Core API: Implementing X"
3. Pattern - "Pattern: Real-world usage of X"
4. Pitfall - "Anti-Pattern: Common mistakes with X"
5. Practice - "Lab: Build a mini-feature using X"
6. Time Estimate - add estimatedHours per topic (integer hours, realistic for an intermediate learner)
7. Difficulty Tag - "beginner", "intermediate", or "advanced" based on prerequisite knowledge
8. Description - one-sentence outcome summary (what the learner CAN DO after this topic)

---

QUALITY RULES:
- NO generic titles ("What is X?", "Introduction to X"). Be SPECIFIC.
- Use ${currentYear} best practices (e.g., React Server Components, not Class components).
- Final module MUST include a "Capstone Lab" unit.
- At least ONE module must include an integration unit connecting to another tool in the stack.
- Every module from the INPUT list MUST appear in your output. Do NOT drop or merge modules.

---

OUTPUT FORMAT (strict JSON only — no markdown wrappers):
{
  "tool": "${tool}",
  "category": "${category}",
  "modules": [
    {
      "moduleTitle": "Module Name Here",
      "topics": [
        {
          "topicTitle": "Topic Name Here",
          "description": "What the learner will master in this topic",
          "difficulty": "intermediate",
          "estimatedHours": 6,
          "units": [
            { "title": "Mental Model: How X Works", "type": "concept" },
            { "title": "Core API: Implementing X", "type": "concept" },
            { "title": "Pattern: Real-World X Usage", "type": "pattern" },
            { "title": "Anti-Pattern: Common X Mistakes", "type": "pitfall" },
            { "title": "Lab: Build X Feature", "type": "practice" },
            { "title": "Capstone: Full Feature with X", "type": "capstone" }
          ]
        }
      ]
    }
  ]
}

FIELD RULES:
- "difficulty": one of "beginner", "intermediate", "advanced"
- "description": concise, outcome-focused (what the learner CAN DO after completing this topic)
- "type": one of "concept", "practice", "pattern", "pitfall", "capstone" — drives UI rendering`;

    try {
      const response = await callLLMWithFallback(prompt, {
        systemPrompt: `You are a specialized ${tool} instructor. Generate rigorous, production-ready curriculum content. Output strict JSON only.`,
        maxTokens: 5000,
        temperature: 0.25,
        groqModel: process.env.GROQ_BUILDER_MODEL || "meta-llama/llama-4-scout-17b-16e-instruct",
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

---

TASK: Design a detailed learning path for these fundamental concepts:
${conceptsList}

For EACH concept, generate a Module with 1-2 Topics, each containing 4-6 Units.
These fundamentals serve as prerequisites before the learner specializes in specific tools.

---

QUALITY RULES:
- Deep yet Accessible: Explain complex ideas without sacrificing rigor.
- Universal: Show how each concept applies across domains.
- Hands-On: Include practice/lab units.

---

OUTPUT FORMAT (strict JSON only — no markdown wrappers):
{
  "tool": "Core Fundamentals",
  "category": "Prerequisites",
  "modules": [
    {
      "moduleTitle": "Data Structures & Algorithms",
      "topics": [
        {
          "topicTitle": "Arrays, Maps & Time Complexity",
          "description": "Master fundamental array operations, hash maps, and Big-O analysis",
          "difficulty": "beginner",
          "estimatedHours": 8,
          "units": [
            { "title": "Mental Model: How Arrays Work in Memory", "type": "concept" },
            { "title": "Core Patterns: Two Pointers & Sliding Window", "type": "concept" },
            { "title": "Lab: Implement a LRU Cache", "type": "practice" }
          ]
        }
      ]
    }
  ]
}

FIELD RULES:
- "difficulty": one of "beginner", "intermediate", "advanced"
- "description": concise, outcome-focused (what the learner CAN DO after completing this topic)
- "estimatedHours": integer, realistic for an intermediate learner
- "type": one of "concept", "practice", "pattern", "pitfall" — drives UI rendering`;

    try {
      const response = await callLLMWithFallback(prompt, {
        systemPrompt: "You are a world-class instructor for computer science fundamentals. Generate rigorous, practical learning paths. Output strict JSON only.",
        maxTokens: 5000,
        temperature: 0.2,
        groqModel: process.env.GROQ_BUILDER_MODEL || "meta-llama/llama-4-scout-17b-16e-instruct",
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
- Each module should have 1 topic with 4-6 units.
- Include estimatedHours (integer hours) for each topic.

---

OUTPUT FORMAT (strict JSON only — no markdown wrappers):
{
  "needed": true,
  "reason": "Brief explanation",
  "domain": {
    "category": "Integration & Deployment",
    "tool": "System Integration",
    "modules": [
      {
        "moduleTitle": "End-to-End Request Flow",
        "topics": [
          {
            "topicTitle": "Full Stack Data Flow",
            "estimatedHours": 4,
            "units": [
              { "title": "Concept: Request Lifecycle from Browser to DB", "type": "concept" },
              { "title": "Lab: Build a Complete Feature End-to-End", "type": "practice" }
            ]
          }
        ]
      }
    ]
  }
}`;

    try {
      const response = await callLLMWithFallback(prompt, {
        systemPrompt: "You are a systems architect. Identify missing integration points. Output strict JSON only.",
        maxTokens: 3000,
        temperature: 0.15,
        groqModel: process.env.GROQ_INTEGRATION_MODEL || "llama-3.3-70b-versatile",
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
      console.error(`\u26A0\uFE0F [Integration] Failed:`, error.message);
      return null;
    }
  }
}

module.exports = MultiLLMRoadmapGenerator;
