/**
 * Career Archetype Detection & Dynamic Prompt Assembly (DPA)
 * 
 * Solves the "One Prompt Fits All" problem by classifying careers into
 * archetypes and injecting archetype-specific rules into LLM prompts.
 * 
 * This is a lightweight keyword heuristic — no extra LLM call required.
 * The archetype determines:
 *   - What the Generator focuses on (tools vs concepts vs methodologies)
 *   - What the Validator enforces (versioning strictness, domain expectations)
 *   - What fundamentals look like (math vs architecture vs strategy)
 *   - What "Additional Tools" junk drawer entries should be reclassified as
 */

// ─── Archetype Enum ──────────────────────────────────

const ARCHETYPES = Object.freeze({
  ENGINEERING_IMPLEMENTATION: 'ENGINEERING_IMPLEMENTATION',
  DATA_RESEARCH: 'DATA_RESEARCH',
  PRODUCT_STRATEGY: 'PRODUCT_STRATEGY',
  INFRA_PLATFORM: 'INFRA_PLATFORM',
  SECURITY_COMPLIANCE: 'SECURITY_COMPLIANCE',
});

// ─── Detection Patterns ──────────────────────────────
// Order matters: more specific patterns first, fallback last.
// Uses word boundaries (\b) to avoid "Go" matching "Google".

const ARCHETYPE_PATTERNS = [
  {
    archetype: ARCHETYPES.SECURITY_COMPLIANCE,
    patterns: [
      /\bcybersecurity\b/i,
      /\bsecurity\s*(engineer|analyst|architect|specialist|consultant)\b/i,
      /\bpen\s*test/i,
      /\bpenetration\s*test/i,
      /\bthreat\s*(hunter|analyst|intelligence)\b/i,
      /\bsoc\s*analyst\b/i,
      /\bcompliance\s*(officer|analyst|engineer)\b/i,
      /\binfosec\b/i,
      /\bapplication\s*security\b/i,
      /\bred\s*team\b/i,
      /\bblue\s*team\b/i,
      /\bdevsecops\b/i,
      /\bforensic/i,
    ],
  },
  {
    archetype: ARCHETYPES.INFRA_PLATFORM,
    patterns: [
      /\bdevops\b/i,
      /\bsre\b/i,
      /\bsite\s*reliability\b/i,
      /\bplatform\s*engineer/i,
      /\bcloud\s*(engineer|architect|admin)/i,
      /\binfrastructure\s*(engineer|architect)/i,
      /\bsystems?\s*(admin|engineer|architect)/i,
      /\bnetwork\s*(engineer|architect|admin)/i,
      /\brelease\s*engineer/i,
      /\bbuild\s*engineer/i,
      /\bkubernetes\s*(engineer|admin)/i,
      /\baws\s*(engineer|architect|admin)/i,
      /\bazure\s*(engineer|architect|admin)/i,
      /\bgcp\s*(engineer|architect)/i,
    ],
  },
  {
    archetype: ARCHETYPES.DATA_RESEARCH,
    patterns: [
      /\bdata\s*scien/i,
      /\bml\s*(engineer|dev|developer)\b/i,
      /\bmachine\s*learn/i,
      /\bdeep\s*learn/i,
      /\bai\s*(engineer|dev|developer|researcher|scientist)\b/i,
      /\bartificial\s*intelligence/i,
      /\bnlp\s*(engineer|scientist|researcher)\b/i,
      /\bcomputer\s*vision/i,
      /\bdata\s*engineer/i,
      /\bdata\s*analyst/i,
      /\bdata\s*architect/i,
      /\bbusiness\s*intelligence/i,
      /\banalytics\s*engineer/i,
      /\bresearch\s*(engineer|scientist)\b/i,
      /\bmlops\b/i,
      /\bquant/i,
      /\bstatistician\b/i,
      /\brompt\s*engineer/i,
    ],
  },
  {
    archetype: ARCHETYPES.PRODUCT_STRATEGY,
    patterns: [
      /\bproduct\s*(manager|owner|lead|director|analyst|strategist)\b/i,
      /\bprogram\s*manager\b/i,
      /\bproject\s*manager\b/i,
      /\bscrum\s*master\b/i,
      /\bagile\s*(coach|lead)\b/i,
      /\bux\s*(researcher|strategist|writer|designer)\b/i,
      /\bui\/ux\b/i,
      /\bdesign\b.*\b(lead|manager|director)\b/i,
      /\bgrowth\s*(manager|hacker|lead)\b/i,
      /\bmarketing\s*(manager|analyst|lead)\b/i,
      /\bcontent\s*strategist\b/i,
      /\btechnical\s*writer\b/i,
      /\btechnical\s*program\s*manager\b/i,
      /\bengineering\s*manager\b/i,
      /\bcto\b/i,
      /\bvp\s*(of\s*)?(engineering|product)\b/i,
    ],
  },
  // ENGINEERING_IMPLEMENTATION is the default fallback — no patterns needed
];


// ─── Archetype-Specific Prompt Rules ─────────────────

const ARCHETYPE_RULES = Object.freeze({
  [ARCHETYPES.ENGINEERING_IMPLEMENTATION]: {
    label: 'Engineering / Implementation',
    generatorRules: `
ARCHETYPE-SPECIFIC RULES (Engineering / Implementation Career):
- FOCUS: Runtimes, frameworks, libraries, infrastructure, deployment pipelines.
- FUNDAMENTALS must be architectural & design concepts: "Event Loop", "Memory Management", 
  "Component-Based Architecture", "RESTful API Design", "Database Normalization".
  Never list tools as fundamentals. Never list vague business concepts.
- DOMAINS must include: "Core Languages", a testing domain, a deployment/containerization domain.
- TOOL VERSIONING: Be specific where it matters (e.g., "React 19", "Node.js 22", "PostgreSQL 16").
  The practitioner cares about exact versions for compatibility.
- WARNING: Do NOT list generic productivity tools (Slack, Zoom, Notion) as core tech.
  These are not differentiating skills for this career type.
- STACK DIFFERENTIATION: The 3 stacks should represent TECH ECOSYSTEM divisions:
  Good: "Node.js/TypeScript Ecosystem", "Java/Spring Ecosystem", "Python/Django Ecosystem"
  Good: "Frontend-Focused (React/Next.js)", "Full Stack (Node + React)", "Backend-Heavy (Go/gRPC)"
  Bad: "Enterprise", "Startup", "Cutting-Edge" (too generic for engineering roles)
  Name stacks based on the PRIMARY TECHNOLOGY STACK, not the company type.`,

    validatorRules: `
ARCHETYPE CONTEXT (Engineering / Implementation):
- Enforce strict tool versioning — flag any tool without a year-appropriate version.
- Verify each stack is internally coherent (no mixing Node.js frameworks with Java build tools).
- Ensure testing and deployment domains exist — engineering careers MUST cover the full SDLC.
- Flag any "productivity tool" (Slack, Jira, Confluence) that leaked into technical domains.`,
  },

  [ARCHETYPES.DATA_RESEARCH]: {
    label: 'Data / Research / AI-ML',
    generatorRules: `
ARCHETYPE-SPECIFIC RULES (Data / Research / AI-ML Career):
- FOCUS: Data pipelines, model architectures, mathematical foundations, experiment tracking.
- FUNDAMENTALS must be math & theory heavy: "Linear Algebra & Matrix Operations", 
  "Probability Theory & Bayesian Thinking", "Statistical Inference & Hypothesis Testing",
  "Gradient-Based Optimization", "Feature Engineering Strategies".
  These are the intellectual prerequisites — NOT tool names.
- DOMAINS must include: "Core Languages", "Data Processing", "Model Serving/Registry", 
  and either "Vector Stores" or "Feature Stores" depending on the sub-specialization.
- TOOL VERSIONING: Be specific for framework versions (PyTorch 2.3, TensorFlow 2.16) 
  and data tools (Spark 3.5, DuckDB 0.10) — compatibility matters enormously in this space.
- For ML Engineering: Include MLOps infrastructure (Kubeflow, MLflow, Airflow).
- For AI Engineering: Include LLM frameworks (LangChain, LlamaIndex), vector stores, prompt tools.
- For Data Science: Include statistical analysis, visualization, notebook environments.
- WARNING: Do NOT include web development frameworks (React, Vue, Next.js) unless the career
  explicitly requires frontend work. Keep the focus on data and models.
- STACK DIFFERENTIATION: The 3 stacks should represent WORKFLOW/CONTEXT divisions:
  Good: "Research/Academic (experiments, papers)", "Production ML (training pipelines, serving)", "Analytics/BI (reporting, insights)"
  Good: "Deep Learning Focus", "Classical ML Focus", "MLOps/Platform Focus"
  Bad: "Enterprise", "Startup", "Cutting-Edge" (data careers differ by workflow, not company size)
  Name stacks based on the TYPE OF WORK being done, not the company type.`,

    validatorRules: `
ARCHETYPE CONTEXT (Data / Research / AI-ML):
- Fundamentals MUST be math/theory heavy. Flag any fundamental that is a tool name.
- Verify GPU/acceleration domain exists for deep learning careers.
- Verify upstream data processing is covered (not just model training).
- For ML vs AI distinction: ML = model training pipelines, feature stores, tabular ML.
  AI = LLM agents, RAG, prompt engineering, API integrations. Enforce < 40% domain overlap.
- Flag any web framework (React, Vue) that leaked into a pure data/ML config.`,
  },

  [ARCHETYPES.PRODUCT_STRATEGY]: {
    label: 'Product / Strategy / Management',
    generatorRules: `
ARCHETYPE-SPECIFIC RULES (Product / Strategy / Management Career):
- FOCUS: Decision-making frameworks, analytics platforms, experimentation tools, 
  stakeholder communication, roadmapping, user research.
- FUNDAMENTALS must be methodologies and strategic concepts: "Market Research & Competitive Analysis",
  "User-Centered Design Thinking", "Agile & Lean Methodologies", "Data-Driven Decision Making",
  "Product Lifecycle Management", "Stakeholder Communication & Influence".
  These are skills you PRACTICE, not tools you INSTALL.
- DOMAINS should include: "Product Analytics", "Experimentation & A/B Testing", 
  "Roadmapping & Project Management", "Customer Feedback & Research", "Data Visualization & BI",
  "Collaboration & Documentation".
- TOOL VERSIONING: Low priority — PM tools update continuously. Use plain names (Amplitude, Mixpanel).
  Only specify versions for technical tools (SQL, Python) if included.
- LANGUAGES: Include SQL if the PM needs data querying. Include Python only if the role 
  explicitly requires scripting (e.g., "Technical PM"). Do NOT force coding languages onto pure strategy roles.
- WARNING: Do NOT include IDEs, compilers, container orchestrators, or heavy infrastructure tools.
  A Product Manager does not need Docker, Kubernetes, or CI/CD pipelines in their skill tree.
  Focus on tools that help them DECIDE, MEASURE, and COMMUNICATE — not tools that help them BUILD.
- WARNING: Do NOT include generic AI content generators (Jasper, Writer) for PM roles.
  PM-appropriate AI tools are: prototyping (v0, Galileo), evaluation (Braintrust), analytics AI.
- STACK DIFFERENTIATION: The 3 stacks should represent SCOPE/CONTEXT divisions:
  Good: "B2B Enterprise PM (enterprise sales, compliance)", "B2C Consumer PM (growth, engagement)", "Technical PM (APIs, platforms)"
  Good: "Early-Stage PM (0→1, discovery)", "Growth PM (scale, optimization)", "Platform PM (infra, tooling)"
  Bad: "Enterprise", "Startup", "Cutting-Edge" (PM roles differ by product type and scope, not tech choices)
  Name stacks based on PRODUCT CONTEXT and SCOPE, not technology or company size.`,

    validatorRules: `
ARCHETYPE CONTEXT (Product / Strategy / Management):
- Fundamentals must be strategic methodologies, NOT technical concepts. 
  Flag "Data Structures", "HTTP Protocol", "Event Loop" — these don't belong here.
- Flag any infrastructure tool (Docker, Kubernetes, Terraform) that leaked into this config.
- Verify analytics and experimentation domains exist — PMs are measured by outcomes.
- Ensure stacks focus on decision-support tools, not engineering execution tools.
- "Core Languages" for PM should be limited to SQL and possibly Python/JavaScript for analytics.
  Do NOT list Go, Rust, Java, C++ etc.`,
  },

  [ARCHETYPES.INFRA_PLATFORM]: {
    label: 'Infrastructure / Platform / DevOps',
    generatorRules: `
ARCHETYPE-SPECIFIC RULES (Infrastructure / Platform / DevOps Career):
- FOCUS: CI/CD pipelines, Infrastructure as Code, container orchestration, monitoring,
  networking, security hardening, service mesh, secrets management.
- FUNDAMENTALS must be systems & network concepts: "CI/CD Principles", 
  "Container Orchestration & Scheduling", "Infrastructure as Code Patterns",
  "Observability (Logs, Metrics, Traces)", "Networking & DNS", 
  "Linux Systems Administration", "Distributed Systems & CAP Theorem".
- DOMAINS must include: "Container Orchestration", "IaC Provisioning", "CI/CD Platforms",
  "Observability", "Secrets Management", and "Cloud Providers".
- TOOL VERSIONING: Important for infrastructure (Kubernetes 1.29, Terraform 1.7, Docker 25).
- WARNING: Do NOT include frontend frameworks (React, Vue, Angular). 
  DevOps engineers don't build UIs. Keep focus on infrastructure and delivery.
- For DevOps vs SRE distinction: DevOps = CI/CD, IaC, containers (DELIVERY layer).
  SRE = SLIs/SLOs, error budgets, chaos engineering, incident response (RELIABILITY layer).
- STACK DIFFERENTIATION: The 3 stacks should represent SCALE/ENVIRONMENT divisions:
  Good: "Startup/Fast-Moving (managed services, speed)", "Enterprise/Regulated (compliance, governance)", "Multi-Cloud/Global-Scale (HA, disaster recovery)"
  Good: "AWS-Native", "Multi-Cloud (AWS+GCP+Azure)", "Kubernetes-Everywhere (cloud-agnostic)"
  For infra roles, company size/constraints DOES matter, so Enterprise/Startup divisions are appropriate.
  Name stacks based on SCALE REQUIREMENTS or CLOUD STRATEGY.`,

    validatorRules: `
ARCHETYPE CONTEXT (Infrastructure / Platform / DevOps):
- Verify IaC, CI/CD, and container orchestration domains exist — these are non-negotiable.
- Flag any frontend framework that leaked into this config.
- Ensure observability domain covers all 3 pillars: logs, metrics, traces.
- Verify stacks include a complete delivery pipeline (source → build → test → deploy → monitor).
- For platform engineering: verify internal developer platform tools (Backstage, Port) are considered.`,
  },

  [ARCHETYPES.SECURITY_COMPLIANCE]: {
    label: 'Security / Compliance',
    generatorRules: `
ARCHETYPE-SPECIFIC RULES (Security / Compliance Career):
- FOCUS: Threat modeling, penetration testing, vulnerability assessment, 
  compliance frameworks, incident response, security architecture.
- FUNDAMENTALS must be security theory: "Cryptography & PKI", "Network Security & Firewalls",
  "OWASP Top 10 & Web Security", "Threat Modeling Methodologies", 
  "Identity & Access Management", "Security Incident Response Lifecycle".
- DOMAINS should include: "Vulnerability Scanning", "Penetration Testing Tools", 
  "SIEM & Log Analysis", "Identity & Access Management", "Compliance Frameworks",
  "Cloud Security", "Network Security".
- TOOL VERSIONING: Important for security tools (specific CVE databases, scanner versions).
- WARNING: Do NOT include general-purpose web frameworks or databases unless security-specific
  (e.g., "SQLMap" for database security testing is fine, "PostgreSQL 16" as a general DB is not).
- STACK DIFFERENTIATION: The 3 stacks should represent SPECIALIZATION divisions:
  Good: "Offensive Security (pentesting, red team)", "Defensive Security (SOC, blue team)", "Compliance & Governance (audits, frameworks)"
  Good: "AppSec Focus", "Cloud Security Focus", "Network Security Focus"
  Bad: "Enterprise", "Startup", "Cutting-Edge" (security careers differ by specialization, not company size)
  Name stacks based on SECURITY DOMAIN specialization.`,

    validatorRules: `
ARCHETYPE CONTEXT (Security / Compliance):
- Verify security-specific domains exist (pen testing, SIEM, vulnerability scanning).
- Flag any general-purpose development framework that isn't security-specific.
- Ensure compliance frameworks (SOC 2, ISO 27001, GDPR) are represented somewhere.
- Verify stacks cover different security specializations (offensive, defensive, compliance).`,
  },
});


// ─── Archetype Detection Function ────────────────────

/**
 * Detect the career archetype from the career name and optional trend context.
 * Uses word-boundary regex for accurate matching (no "Java" → "JavaScript" bugs).
 * 
 * @param {string} careerName - The career name (user input or corrected)
 * @param {string} [trendContext=''] - Optional TrendScout market intelligence text
 * @returns {{ archetype: string, label: string, confidence: string }}
 */
function detectArchetype(careerName, trendContext = '') {
  const combinedText = `${careerName} ${trendContext}`.toLowerCase();

  // First pass: check career name only (higher confidence)
  for (const { archetype, patterns } of ARCHETYPE_PATTERNS) {
    for (const pattern of patterns) {
      if (pattern.test(careerName)) {
        return {
          archetype,
          label: ARCHETYPE_RULES[archetype].label,
          confidence: 'high',
        };
      }
    }
  }

  // Second pass: check combined text (career name + trends, lower confidence)
  for (const { archetype, patterns } of ARCHETYPE_PATTERNS) {
    for (const pattern of patterns) {
      if (pattern.test(combinedText)) {
        return {
          archetype,
          label: ARCHETYPE_RULES[archetype].label,
          confidence: 'medium',
        };
      }
    }
  }

  // Fallback: Engineering (most common career type on the platform)
  return {
    archetype: ARCHETYPES.ENGINEERING_IMPLEMENTATION,
    label: ARCHETYPE_RULES[ARCHETYPES.ENGINEERING_IMPLEMENTATION].label,
    confidence: 'default',
  };
}


module.exports = {
  ARCHETYPES,
  ARCHETYPE_RULES,
  detectArchetype,
};
