const { callRoadmapLLM, parseJSONResponse } = require('../roadmapLLMService');

class MultiLLMRoadmapGenerator {
  
  constructor(careerName, selectedTools) {
    this.careerName = careerName;
    this.selectedTools = selectedTools;
    // Concurrency limit: Process 5 tools in parallel to avoid rate limits while maintaining speed
    this.concurrencyLimit = 5; 
  }

  async generate() {
    console.log(`🏗️ [Multi-LLM] Starting World-Class Generation for: ${this.careerName}`);
    const startTime = Date.now();

    // ---------------------------------------------------------
    // PHASE 1: THE ARCHITECT (High-Level Strategy)
    // ---------------------------------------------------------
    // The Architect designs the "Syllabus Structure" but does not write the content.
    let blueprintStructure = await this.runArchitectPhase();

    // FILTER: Strict enforcement to prevent hallucinated tools
    const allowedTools = new Set(
      Object.values(this.selectedTools)
        .flat()
        .map(t => t.toLowerCase().trim())
    );

    blueprintStructure = blueprintStructure.filter(planItem => {
      const isAllowed = allowedTools.has(planItem.tool.toLowerCase().trim());
      if (!isAllowed) console.log(`🚫 [Filter] Architect hallucinated unrequested tool: ${planItem.tool}`);
      return isAllowed;
    });

    // ---------------------------------------------------------
    // PHASE 2: THE BUILDER (Deep Content Generation)
    // ---------------------------------------------------------
    // Optimization: We process per-TOOL, not per-category, to maximize LLM attention span.
    const fullSyllabus = await this.runBuilderPhase(blueprintStructure);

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
   * Strategy: Parallel execution with concurrency limits.
   */
  async runBuilderPhase(blueprintPlan) {
    console.log(`🔨 [Builder] Instantiating specialized agents for ${blueprintPlan.length} tools...`);

    const finalSyllabus = [];
    
    // We process individually to give maximum context window to each tool.
    // This prevents "React" concepts bleeding into "Vue" modules.
    const queue = [...blueprintPlan];
    const workers = [];

    // Simple concurrency controller
    const workerProcess = async () => {
      while (queue.length > 0) {
        const item = queue.shift();
        if (item) {
          const result = await this.processTool(item);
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
    return finalSyllabus;
  }

  /**
   * BUILDER AGENT
   * Generates deep content for a SINGLE tool.
   */
  async processTool(blueprintItem) {
    const { tool, category, proposedModules } = blueprintItem;
    console.log(`   > 🤖 [Agent: ${tool}] Generating deep content...`);

    // Minify input for token efficiency
    const modulesList = proposedModules.map((m, i) => `${i+1}. ${m}`).join('\n');

    const prompt = `
CONTEXT:
You are a **Senior ${tool} Specialist** and Technical Instructor.
You are designing the detailed syllabus for the tool: **"${tool}"** (Category: ${category}).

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
}

module.exports = MultiLLMRoadmapGenerator;