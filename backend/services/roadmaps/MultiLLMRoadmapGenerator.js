const { callRoadmapLLM, parseJSONResponse } = require('../roadmapLLMService');

/**
 * DEPENDENCY RESOLUTION: Topological Sort
 * Ensures tools are processed in correct learning order.
 * @param {Array} tools - List of selected tools (strings)
 * @param {Object} dependencies - Dependency map { "React": ["JavaScript"] }
 * @returns {Array} Topologically sorted tools
 */
function topologicalSortTools(tools, dependencies = {}) {
  const visited = new Set();
  const sorted = [];
  const toolSet = new Set(tools.map(t => t.toLowerCase()));

  function visit(tool) {
    const normalizedTool = tool.toLowerCase();
    if (visited.has(normalizedTool)) return;
    
    visited.add(normalizedTool);

    // Find dependencies for this tool that are ALSO in the user's selection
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

class MultiLLMRoadmapGenerator {
  
  constructor(careerName, selectedTools, dependencies = {}, fundamentals = []) {
    this.careerName = careerName;
    this.dependencies = dependencies;
    this.fundamentals = fundamentals;
    
    // Sort tools topologically to ensure correct learning order
    this.selectedTools = this.buildToolsWithDependencies(selectedTools);
    
    // Concurrency limit: Process 5 tools in parallel to avoid rate limits while maintaining speed
    this.concurrencyLimit = 5; 
  }

  /**
   * Build tools object with topological sorting applied per category
   * Also inject "Fundamentals" as a virtual tool if fundamentals are provided
   */
  buildToolsWithDependencies(selectedTools) {
    const result = {};

    // Apply topological sort to each category
    Object.entries(selectedTools).forEach(([category, tools]) => {
      if (Array.isArray(tools) && tools.length > 0) {
        result[category] = topologicalSortTools(tools, this.dependencies);
      }
    });

    // FUNDAMENTALS VIRTUALIZATION: Treat fundamentals as a virtual tool
    if (this.fundamentals && this.fundamentals.length > 0) {
      result['Prerequisites'] = this.fundamentals;
    }

    return result;
  }

  async generate() {
    console.log(`🏗️ [Multi-LLM] Starting World-Class Generation for: ${this.careerName}`);
    const startTime = Date.now();

    // ---------------------------------------------------------
    // PHASE 1: THE ARCHITECT (High-Level Strategy)
    // ---------------------------------------------------------
    // The Architect designs the "Syllabus Structure" but does not write the content.
    let blueprintStructure = await this.runArchitectPhase();

    // FILTER: Fuzzy matching to handle LLM naming variants (e.g., "Node.js (Primary)")
    const allowedTools = new Set(
      [
        ...Object.values(this.selectedTools).flat(),
        ...(this.fundamentals || []) // Include fundamentals in allowed list
      ].map(t => t.toLowerCase().trim())
    );

    blueprintStructure = blueprintStructure.map(planItem => {
      const normalizedPlanTool = planItem.tool.toLowerCase().trim();
      
      // FUZZY MATCH: Check if plan tool is an exact match OR contains a user tool OR is contained in a user tool
      const matchedTool = [...allowedTools].find(userTool => 
        normalizedPlanTool === userTool ||
        normalizedPlanTool.includes(userTool) || 
        userTool.includes(normalizedPlanTool)
      );

      if (!matchedTool) {
        console.log(`🚫 [Filter] Architect hallucinated unrequested tool: ${planItem.tool}`);
        return null; // Mark for filtering
      }

      // CRITICAL: Normalize the tool name back to what user requested
      // So the Builder Agent recognizes it correctly
      planItem.tool = matchedTool;
      return planItem;
    }).filter(item => item !== null); // Remove null entries

    // ---------------------------------------------------------
    // PHASE 2: THE BUILDER (Deep Content Generation)
    // ---------------------------------------------------------
    // Optimization: We process per-TOOL, not per-category, to maximize LLM attention span.
    const fullSyllabus = await this.runBuilderPhase(blueprintStructure);

    // ---------------------------------------------------------
    // PHASE 3: THE INTEGRATION MANAGER (Connection Points)
    // ---------------------------------------------------------
    // After individual tools are developed, scan for missing integration/deployment glue
    const integrationDomain = await this.runIntegrationPhase(fullSyllabus);
    
    if (integrationDomain) {
      // Convert the integration domain to the same format as other tools for consistency
      const integrationModule = {
        tool: integrationDomain.tool || 'System Integration',
        category: integrationDomain.category || 'Integration & Deployment',
        modules: integrationDomain.modules || []
      };
      fullSyllabus.push(integrationModule);
      console.log(`   ✅ Integrated "${integrationModule.tool}" into final syllabus`);
    }

    const duration = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`✅ [Multi-LLM] Generation Complete in ${duration}s`);

    return {
      career: this.careerName,
      syllabus: fullSyllabus
    };
  }

  /**
   * PHASE 1: THE ARCHITECT
   * Persona: Senior Staff Engineering Manager / Curriculum Director.
   * Goal: Define the "Scope" and "Flow" of learning.
   */
  async runArchitectPhase() {
    console.log(`📐 [Architect] Designing industry-grade curriculum structure...`);

    const toolContext = Object.entries(this.selectedTools)
      .map(([category, tools]) => `CATEGORY "${category}": ${tools.join(', ')}`)
      .join('\n');

    const prompt = `
Act as a **Principal Curriculum Director** for a world-class "${this.careerName}" training program.

YOUR GOAL:
Design the *structural skeleton* (Modules) for the requested technology stack. 
Do NOT generate learning units yet. Focus purely on the **Learning Path**.

CONTEXT - USER STACK:
${toolContext}

---------------------------------------------------------
STRICT RULE - TOOL NAMING:
You MUST return the "tool" name EXACTLY as it appears in the CONTEXT list above.
- CORRECT: "Node.js", "React", "Docker, etc."
- WRONG: "Node.js (Primary)", "React.js", "Docker (Optional)"
Do NOT rename, suffix, or abbreviate tool names. Use them exactly as listed.
If you rename a tool, the system will reject it and it will not be included in the curriculum.

CRITICAL STRUCTURAL INSTRUCTION:
Analyze the stack for **Competing Technologies** (e.g., Java vs Node.js, React vs Vue, PostgreSQL vs MongoDB).
If you detect competing technologies:
- DO NOT mix them in the same learning timeline
- Group them as distinct "Tracks" within your mental model
- Mark one as "Primary" and the other as "Secondary/Optional" in your reasoning, but output them as completely separate module sequences
- Use the exact tool names without suffixes when outputting the JSON

Important: Include all competing frameworks separately with their EXACT names.
Example: If user selected "Node.js" and "Spring Boot", output BOTH as:
  { "tool": "Node.js", ... }
  { "tool": "Spring Boot", ... }
NOT as "Node.js (Primary)" or "Spring Boot (Secondary)"

ARCHITECTURAL GUIDELINES (STRICT):
1. **Scope by Complexity**:
   - **Core Tech (e.g., React, Java)**: 8-12 Modules. Go deep (Internals, Patterns, Performance).
   - **Tools/Libs (e.g., Git, Redux)**: 4-6 Modules. (Setup -> Core Workflow -> Advanced).
   - **Utilities**: 2-3 Modules.

2. **Logical Flow**:
   - Start with "Foundations & Mental Models".
   - Move to "Core APIs & Syntax".
   - Move to "Architectural Patterns & Best Practices".
   - End with "Production/Deployment/Optimization".

3. **Module Naming Standards**:
   - BAD: "Introduction", "Basics", "Advanced".
   - GOOD: "Event Loop & Async Patterns", "Component Lifecycle & Reconciliation", "CI/CD Pipelines with GitHub Actions".
---------------------------------------------------------

OUTPUT FORMAT (JSON ONLY):
Returns a flat list of modules grouped by tool.

{
  "plan": [
    {
      "category": "Frontend",
      "tool": "React",
      "proposedModules": [
        "React Internals & Virtual DOM",
        "Hooks & Functional Patterns",
        "Advanced State Management Strategies",
        "Performance Tuning & Re-rendering"
      ]
    }
  ]
}
`;

    try {
      const response = await callRoadmapLLM(prompt, { 
        systemPrompt: "You are a meticulous Curriculum Architect. You hate fluff. You prioritize industry-standard skills over textbook theory. Output strict JSON.",
        model: process.env.DEFAULT_MODEL || "openrouter/free",
        maxTokens: 8000,
        temperature: 0.2
      });

      const parsed = parseJSONResponse(response);
      if (!parsed.plan) throw new Error("Architect response missing 'plan' array.");
      
      console.log(`📐 [Architect] Designed ${parsed.plan.length} tool tracks.`);
      return parsed.plan;

    } catch (error) {
      console.error("❌ [Architect] Critical Failure:", error.message);
      // Fallback: If Architect fails, return empty to prevent crash, allowing retry or partials
      return [];
    }
  }

  /**
   * PHASE 2: THE BUILDER
   * Persona: Specialized Senior Engineer (e.g., "React Expert").
   * Strategy: Parallel execution with concurrency limits + retry logic for failures.
   */
  async runBuilderPhase(blueprintPlan) {
    console.log(`🔨 [Builder] Instantiating specialized agents for ${blueprintPlan.length} tools...`);

    const finalSyllabus = [];
    
    // We process individually to give maximum context window to each tool.
    // This prevents "React" concepts bleeding into "Vue" modules.
    const queue = [...blueprintPlan];
    const workers = [];
    const failedItems = []; // Track failures for retry

    // Simple concurrency controller with retry logic
    const workerProcess = async () => {
      while (queue.length > 0) {
        const item = queue.shift();
        if (item) {
          let result = await this.processTool(item);
          
          // RETRY LOGIC: If Builder fails, retry once before giving up
          if (!result) {
            console.log(`   ⚠️ [Retry] Failed on first attempt for ${item.tool}, retrying...`);
            await new Promise(r => setTimeout(r, 1000)); // Back-off 1s
            result = await this.processTool(item);
            
            if (!result) {
              console.error(`   ❌ [Failed] ${item.tool} failed after retry, skipping...`);
              failedItems.push(item.tool);
            }
          }
          
          if (result) finalSyllabus.push(result);
        }
      }
    };

    // Start workers
    const activeWorkers = Math.min(this.concurrencyLimit, blueprintPlan.length);
    for (let i = 0; i < activeWorkers; i++) {
      workers.push(workerProcess());
    }

    await Promise.all(workers);
    
    if (failedItems.length > 0) {
      console.warn(`⚠️ [Builder] ${failedItems.length} tools failed: ${failedItems.join(', ')}`);
    }
    
    return finalSyllabus;
  }

  /**
   * BUILDER AGENT
   * Generates deep content for a SINGLE tool.
   * Handles both regular tools and the virtual "Core Fundamentals" tool.
   * 
   * NEW: Injects Full Stack Context to enable smart integration point detection
   */
  async processTool(blueprintItem) {
    const { tool, category, proposedModules } = blueprintItem;
    
    // Special handling for Fundamentals: Use a different prompt structure
    if (tool === 'Core Fundamentals' || category === 'Prerequisites') {
      return await this.processVirtualFundamentalsTool(proposedModules);
    }
    
    console.log(`   > 🤖 [Agent: ${tool}] Generating deep content with full stack awareness...`);

    // --- CONTEXT INJECTION: Build Full Stack Awareness ---
    const allTools = Object.values(this.selectedTools).flat();
    const otherTools = allTools.filter(t => t.toLowerCase() !== tool.toLowerCase());
    
    // Create integration hints based on what other tools are selected
    const integrationHints = this.generateIntegrationHints(tool, allTools);

    // Minify input for token efficiency
    const modulesList = proposedModules.map((m, i) => `${i+1}. ${m}`).join('\n');

    const prompt = `
CONTEXT:
You are a **Senior ${tool} Specialist** and Technical Instructor.
The user is learning a FULL STACK: [${allTools.join(', ')}].
You are designing the detailed syllabus for: **"${tool}"** (Category: ${category}).

----- FULL STACK INTEGRATION (CRITICAL) -----
While teaching "${tool}", you MUST create natural bridges to these other technologies:
${integrationHints}

Do NOT teach the other tools in depth, but DO include topics on INTEGRATION POINTS.
Examples:
- If Node.js in stack with PostgreSQL: Include "Connecting to PostgreSQL with Drivers/ORMs"
- If React in stack with Tailwind: Include "Styling React Components with Tailwind"
- If Docker in stack with AWS/Kubernetes: Include "Deploying Containers to Production"

INPUT MODULES (The Skeleton):
${modulesList}

---------------------------------------------------------
YOUR TASK:
Fill these modules with "World-Class" learning topics and units.

PEDAGOGICAL RULES (BLOOM'S TAXONOMY):
For each Module, generate a "Topic" containing 5-8 Units. The units must follow this sequence:
1. **Concept**: "Mental Model: How X works under the hood".
2. **Syntax/API**: "Core Syntax: Implementing X".
3. **Application**: "Pattern: Real-world usage of X".
4. **Pitfall**: "Anti-Pattern: Common mistakes with X".
5. **Practice**: "Lab: Build a mini-feature using X".

QUALITY CHECKS:
- **No Fluff**: Avoid generic titles like "What is X?". Use "The Role of X in System Design".
- **Modern Standards**: If teaching React, teach Hooks/Server Components (not Classes). If Java, teach Modern Java (17+).
- **Projects**: For the final module of any Core Tech, include a "Capstone Unit".
- **Integration**: At least ONE module should include an integration unit connecting to another tool in the stack.

JSON STRUCTURE:
The output must match the schema EXACTLY.
---------------------------------------------------------
    
OUTPUT FORMAT:
{
  "tool": "${tool}",
  "category": "${category}",
  "modules": [
    {
      "moduleTitle": "${proposedModules[0] || 'Module Name'}",
      "topics": [
        {
          "topicTitle": "${proposedModules[0] || 'Topic Name'}", 
          "units": [
            { "title": "Mental Model: Understanding the Virtual DOM", "type": "concept" },
            { "title": "Deep Dive: Reconciliation Algorithm", "type": "concept" },
            { "title": "Pattern: Optimizing List Rendering", "type": "practice" },
            { "title": "Lab: Build a High-Performance Grid", "type": "practice" }
          ]
        }
      ]
    }
  ]
}
`;

    try {
      const response = await callRoadmapLLM(prompt, {
        systemPrompt: `You are a specialized instructor for ${tool}. You provide rigorous, production-ready curriculum.`,
        model: process.env.DEFAULT_MODEL || "openrouter/fast", // Use a high-quality model (GPT-4o or Claude 3.5 Sonnet recommended)
        maxTokens: 10000,
        temperature: 0.3
      });

      const parsed = parseJSONResponse(response);
      
      // Validation: Ensure the LLM returned the tool we asked for
      if (!parsed.tool) parsed.tool = tool; 
      if (!parsed.category) parsed.category = category;
      
      return parsed;

    } catch (error) {
      console.error(`   ❌ [Agent: ${tool}] Failed to generate syllabus.`, error.message);
      return null;
    }
  }

  /**
   * Process Virtual Fundamentals Tool
   * Generates high-quality fundamental concepts using the same Builder pattern
   */
  async processVirtualFundamentalsTool(fundamentalConcepts) {
    console.log(`   > 🤖 [Fundamentals] Generating core concepts...`);

    const conceptsList = fundamentalConcepts.map((c, i) => `${i+1}. ${c}`).join('\n');

    const prompt = `
CONTEXT:
You are a **Lead Instructor for Core Concepts**.
You are designing the detailed learning path for fundamental concepts required before specialization.

INPUT CONCEPTS:
${conceptsList}

---------------------------------------------------------
YOUR TASK:
For each concept, generate 3-4 "Topics" with 4-6 "Units" each.
These fundamentals will unlock ALL specialized tools (React, Go, Kubernetes, etc.).

QUALITY STANDARDS:
- **Deep yet Accessible**: Explain complex ideas simply without sacrificing rigor.
- **Universal Application**: Show how each fundamental applies to multiple domains.
- **Lab-Based**: Include hands-on practice units.

JSON OUTPUT:
{
  "tool": "Core Fundamentals",
  "category": "Prerequisites",
  "modules": [
    {
      "moduleTitle": "Concept Name",
      "topics": [
        {
          "topicTitle": "Topic Name",
          "units": [
            { "title": "Unit 1", "type": "concept" },
            { "title": "Unit 2", "type": "practice" }
          ]
        }
      ]
    }
  ]
}
`;

    try {
      const response = await callRoadmapLLM(prompt, {
        systemPrompt: "You are a world-class instructor for computer science fundamentals. Generate rigorous, practical learning paths.",
        model: process.env.DEFAULT_MODEL || "openrouter/free",
        maxTokens: 10000,
        temperature: 0.3
      });

      const parsed = parseJSONResponse(response);
      return parsed;

    } catch (error) {
      console.error(`   ❌ [Fundamentals] Failed to generate.`, error.message);
      return null;
    }
  }

  /**
   * Helper: Generate Integration Hints
   * Creates bullet points of which tools to bridge to based on the full stack
   */
  generateIntegrationHints(currentTool, allTools) {
    const hints = [];
    const toolLower = currentTool.toLowerCase();

    // Smart pairing logic
    const pairings = {
      'node.js': ['postgres', 'mongodb', 'redis', 'react', 'typescript'],
      'react': ['tailwind', 'css', 'typescript', 'webpack', 'vite'],
      'python': ['django', 'flask', 'postgres', 'docker'],
      'docker': ['kubernetes', 'aws', 'gcp', 'azure', 'jenkins'],
      'postgres': ['node.js', 'python', 'java', 'prisma', 'sequelize'],
      'typescript': ['node.js', 'react', 'express', 'nest.js'],
      'kubernetes': ['docker', 'helm', 'aws', 'gcp'],
      'react': ['tailwind', 'next.js', 'typescript', 'jest']
    };

    const relatedTools = pairings[toolLower] || [];
    
    allTools.forEach(tool => {
      const toolNameLower = tool.toLowerCase();
      if (toolNameLower !== toolLower && relatedTools.some(t => toolNameLower.includes(t) || t.includes(toolNameLower))) {
        hints.push(`- **${tool}** in the stack: Create integration topic(s) showing how ${currentTool} connects to ${tool}.`);
      }
    });

    // If no specific pairings found, create generic integration guidance
    if (hints.length === 0) {
      const otherTools = allTools.filter(t => t.toLowerCase() !== toolLower);
      if (otherTools.length > 0) {
        hints.push(`- Other tools in stack: ${otherTools.join(', ')} - Consider where ${currentTool} integrates with these technologies.`);
      }
    }

    return hints.length > 0 ? hints.join('\n') : '- No other tools in the stack, focus on core mastery.';
  }

  /**
   * PHASE 3: THE INTEGRATION MANAGER
   * After all tools are developed individually, scan for missing "glue" topics
   * and generate an "Integration & Deployment" domain if needed.
   */
  async runIntegrationPhase(completedSyllabus) {
    console.log(`🔗 [Integration Manager] Analyzing stack for missing connection points...`);

    const allTools = Object.values(this.selectedTools).flat();
    
    // Only run integration phase if we have 3+ tools (need to integrate multiple pieces)
    if (allTools.length < 3) {
      console.log(`   ℹ️ [Integration] Stack has < 3 tools, skipping integration phase`);
      return null;
    }

    const toolsList = allTools.join(', ');

    const prompt = `
Analyze this full-stack configuration: [${toolsList}].

Your task is to identify if there is a CRITICAL "Integration" or "Deployment" topic that would be missing from individual tool mastery.

GUIDELINES:
- If the stack is a web app (Frontend + Backend + Database): Check if there's a "Full Stack Integration" topic covering end-to-end flow.
- If the stack includes DevOps/Infrastructure (Docker, K8s, CI/CD): Check if there's an "Infrastructure & Deployment Pipeline" topic.
- If the stack spans data (Python, PostgreSQL, Docker): Check if there's a "Data Pipeline & Containerization" topic.

RETURN JSON:
{
  "needed": true or false,
  "reason": "Brief explanation",
  "domain": {
    "category": "Integration & Deployment",
    "tool": "System Integration",
    "proposedName": "Full Stack Integration & Deployment",
    "modules": [
      {
        "moduleTitle": "Module name (e.g., 'End-to-End Request Flow')",
        "topics": [
          {
            "topicTitle": "Topic name",
            "units": [
              { "title": "Unit title", "type": "concept" },
              { "title": "Lab: Build integrated feature", "type": "practice" }
            ]
          }
        ]
      }
    ]
  }
}
`;

    try {
      const response = await callRoadmapLLM(prompt, {
        systemPrompt: "You are a systems architect. Identify missing integration points in full-stack architectures. Output strict JSON.",
        model: process.env.DEFAULT_MODEL || "openrouter/free",
        maxTokens: 5000,
        temperature: 0.2
      });

      const parsed = parseJSONResponse(response);
      
      if (parsed.needed && parsed.domain) {
        console.log(`✅ [Integration] Generated "${parsed.domain.proposedName}" domain`);
        return parsed.domain;
      }
      
      console.log(`   ℹ️ [Integration] No additional integration domain needed`);
      return null;

    } catch (error) {
      console.error(`⚠️ [Integration Manager] Failed to analyze.`, error.message);
      return null;
    }
  }
}

module.exports = MultiLLMRoadmapGenerator;