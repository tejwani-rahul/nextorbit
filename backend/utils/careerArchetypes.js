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
  DATA_STORAGE_ARCHITECTURE: 'DATA_STORAGE_ARCHITECTURE',
  DESIGN_UI_UX: 'DESIGN_UI_UX',
  PRODUCT_STRATEGY: 'PRODUCT_STRATEGY',
  INFRA_PLATFORM: 'INFRA_PLATFORM',
  SECURITY_COMPLIANCE: 'SECURITY_COMPLIANCE',
  CORE_CS_SYSTEMS: 'CORE_CS_SYSTEMS',
  MACRO_SYSTEMS_ARCHITECTURE: 'MACRO_SYSTEMS_ARCHITECTURE',
  QUALITY_ASSURANCE_TESTING: 'QUALITY_ASSURANCE_TESTING',
  MOBILE_DEVELOPMENT: 'MOBILE_DEVELOPMENT',
  GAME_DEVELOPMENT: 'GAME_DEVELOPMENT',
  BLOCKCHAIN_WEB3: 'BLOCKCHAIN_WEB3',
});

// ─── Detection Patterns ──────────────────────────────
// Order matters: more specific patterns first, fallback last.
// Uses word boundaries (\b) to avoid "Go" matching "Google".

const ARCHETYPE_PATTERNS = [
  {
    archetype: ARCHETYPES.MACRO_SYSTEMS_ARCHITECTURE,
    patterns: [
      /\bsoftware\s*architect\b/i,
      /\bsolutions?\s*architect\b/i,
      /\benterprise\s*architect\b/i,
      /\bsystems?\s*architect\b/i,
      /\btechnical\s*architect\b/i,
      /\bsystem\s*design\b/i,
      /\bapplication\s*architect\b/i,
    ],
  },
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
    archetype: ARCHETYPES.DATA_STORAGE_ARCHITECTURE,
    patterns: [
      /\bdatabase\s*(administrator|architect|engineer|developer)\b/i,
      /\bdba\b/i,
      /\bdata\s*architect\b/i,
      /\bdata\s*modeler\b/i,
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
    archetype: ARCHETYPES.DESIGN_UI_UX,
    patterns: [
      /\bui\/ux\b/i,
      /\bux\s*(researcher|strategist|writer|designer|engineer)\b/i,
      /\buser\s*experience\b/i,
      /\buser\s*interface\b/i,
      /\bui\s*(designer|engineer|developer)\b/i,
      /\bproduct\s*designer\b/i,
      /\binteraction\s*designer\b/i,
      /\bvisual\s*designer\b/i,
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
  {
    archetype: ARCHETYPES.CORE_CS_SYSTEMS,
    patterns: [
      /\bcompiler\s*(engineer|developer)\b/i,
      /\boperating\s*system\b/i,
      /\bembedded\s*(systems?|engineer|developer)\b/i,
      /\bfirmware\s*(engineer|developer)\b/i,
      /\bgraphics\s*(engineer|developer)\b/i,
      /\bgame\s*engine\b/i,
      /\blinux\s*kernel\b/i,
      /\bcomputer\s*scientist\b/i,
      /\balgorithm\s*(engineer|developer|researcher)\b/i,
      /\bquant(itative)?\s*developer\b/i,
    ],
  },
  {
    archetype: ARCHETYPES.MOBILE_DEVELOPMENT,
    patterns: [
      /\bmobile\s*(developer|engineer)\b/i,
      /\bios\s*(developer|engineer)\b/i,
      /\bandroid\s*(developer|engineer)\b/i,
      /\bflutter\s*(developer|engineer)\b/i,
      /\breact\s*native\b/i,
      /\bapp\s*(developer|engineer)\b/i,
    ],
  },
  {
    archetype: ARCHETYPES.GAME_DEVELOPMENT,
    patterns: [
      /\bgame\s*(developer|engineer|programmer)\b/i,
      /\bgameplay\s*(developer|engineer|programmer)\b/i,
      /\bunity\s*(developer|engineer)\b/i,
      /\bunreal\s*(developer|engineer)\b/i,
    ],
  },
  {
    archetype: ARCHETYPES.BLOCKCHAIN_WEB3,
    patterns: [
      /\bblockchain\s*(developer|engineer)\b/i,
      /\bweb3\s*(developer|engineer)\b/i,
      /\bsmart\s*contract\b/i,
      /\bcrypto\s*(developer|engineer)\b/i,
      /\bsolidity\b/i,
    ],
  },
  {
    archetype: ARCHETYPES.QUALITY_ASSURANCE_TESTING,
    patterns: [
      /\bqa\s*(engineer|analyst|tester)\b/i,
      /\bquality\s*assurance\b/i,
      /\bsdet\b/i,
      /\bsoftware\s*developer\s*in\s*test\b/i,
      /\btest\s*(engineer|automation)\b/i,
      /\bautomation\s*(engineer|tester)\b/i,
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

  [ARCHETYPES.MACRO_SYSTEMS_ARCHITECTURE]: {
    label: 'Software / Solutions Architecture',
    generatorRules: `
ARCHETYPE-SPECIFIC RULES (Software Architecture Career):
- FOCUS: Systems design, macro-level topology, cloud abstractions, integration patterns, API strategies.
- FUNDAMENTALS must be high-level design principles: "Microservices & Distributed Systems", 
  "Event-Driven Architecture", "Domain-Driven Design (DDD)", "CAP Theorem & PACELC", "Software Architecture Patterns".
- DOMAINS must include: "Cloud Architecture / Topologies", "API Gateways & Service Meshes", 
  "Message Brokers & Event Streaming", "System Modeling (UML, C4)", "Identity & Access Management".
- TOOL VERSIONING: Low priority. Architects care about standard components (e.g., "Kafka", "AWS API Gateway"), not specific patch versions.
- WARNING: Do NOT list low-level IDEs, compilers, or heavy front-end UI libraries unless strictly full-stack. Let the focus be on macro architecture.
- STACK DIFFERENTIATION: The 3 stacks should represent ARCHITECTURAL PARADIGMS divisions:
  Good: "Enterprise Legacy Modernization", "Cloud-Native & Serverless", "Event-Driven & Real-time"
  Name stacks based on the ARCHITECTURAL PARADIGM.`,

    validatorRules: `
ARCHETYPE CONTEXT (Software / Solutions Architecture):
- Fundamentals must be macro architecture patterns, NOT coding-level algorithms.
- Verify abstract cloud topology tools (API Gateways, Auth Providers, Message Brokers) are present.
- Ensure stacks focus on holistic tech decisions over specific development environments.
- Flag deep front-end (e.g. React hooks tools) if they don't serve a macro architectural purpose.`,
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

  [ARCHETYPES.DATA_STORAGE_ARCHITECTURE]: {
    label: 'Database / Data Architecture',
    generatorRules: `
ARCHETYPE-SPECIFIC RULES (Database / Data Architecture Career):
- FOCUS: Relational and NoSQL Databases, caching layers, database tuning, data modeling, migration strategies, backup and recovery.
- FUNDAMENTALS must be database & systems theory: "ACID Properties & CAP Theorem", "Database Normalization & Denormalization", 
  "Indexing & Query Execution Plans", "Distributed Consensus Protocols", "Concurrency Control & Locking".
- DOMAINS must include: "Relational Databases", "NoSQL / Document Stores", "In-Memory Caches", "Data Modeling & Architecture", 
  "Backup & Recovery Tools", "Performance Monitoring".
- TOOL VERSIONING: Critical for databases (e.g., "PostgreSQL 16", "Cassandra 4.1").
- STACK DIFFERENTIATION: The 3 stacks should represent ECOSYSTEM or WORKLOAD divisions:
  Good: "Open Source / Web Scale (PostgreSQL, Redis)", "Enterprise Workloads (Oracle, SQL Server)", "Distributed / NoSQL Focus (Cassandra, MongoDB)"
  Name stacks based on the DATABASE PARADIGM or ECOSYSTEM.`,

    validatorRules: `
ARCHETYPE CONTEXT (Database / Data Architecture):
- Fundamentals must be database concepts, NOT frontend or pure programming logic.
- Verify domains for Caching and Data Modeling exist.
- Ensure stacks include the appropriate admin, backup, and monitoring tooling for the chosen databases.
- Flag any heavy frontend or ML training tools that do not belong in a DB Administration/Architecture role.`,
  },

  [ARCHETYPES.DESIGN_UI_UX]: {
    label: 'Design / UI / UX',
    generatorRules: `
ARCHETYPE-SPECIFIC RULES (Design / UI / UX Career):
- FOCUS: Prototyping tools, vector graphics, user research platforms, accessibility standards, design systems.
- FUNDAMENTALS must be design principles and human-computer interaction theories: "Color Theory & Typography", 
  "Gestalt Principles", "Information Architecture", "User-Centered Design Methodology", "Accessibility Guidelines (WCAG)".
- DOMAINS must include: "Wireframing & Prototyping", "User Testing & Research", "Design Systems Management", 
  "Handoff & Collaboration Tools".
- TOOL VERSIONING: Rarely needed unless specifically for technical UI development (e.g. "Figma", not "Figma 2.0").
- WARNING: Do NOT list compilers, infrastructure tooling, or deep backend languages. If the role is UX Engineer or UI Developer, simple frontend tech (HTML, CSS frameworks, UI component libraries) is allowed. Otherwise, stick to design/research tools.
- STACK DIFFERENTIATION: The 3 stacks should represent FOCUS/SPECIALIZATION divisions:
  Good: "UX Research Heavy (analytics, interviews)", "Visual / UI Heavy (motion, Hi-Fi mockups)", "Design Systems & Ops (tokens, component libraries)"
  Name stacks based on the DESIGN SPECIALIZATION.`,
  
    validatorRules: `
ARCHETYPE CONTEXT (Design / UI / UX):
- Fundamentals must be design theories, user psychology, and accessibility, NOT code or engineering concepts.
- Flag any backend or infrastructure tool (Docker, Kubernetes, AWS) that leaked into this config.
- Verify user testing and prototyping domains exist.
- Ensure stacks reflect a cohesive toolchain for a specific flavor of design (Research vs Visual vs System).`,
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

  [ARCHETYPES.CORE_CS_SYSTEMS]: {
    label: 'Core CS / Systems Engineering',
    generatorRules: `
ARCHETYPE-SPECIFIC RULES (Core CS / Systems Engineering Career):
- FOCUS: Low-level programming, memory management, hardware-software interface, compiler toolchains, performance optimization, system-level design.
- FUNDAMENTALS must be deep computer science concepts: "Computer Architecture & Organization", 
  "Operating System Principles", "Memory Hierarchy & Caching", "Concurrency & Parallelism", "Advanced Data Structures & Algorithms".
- DOMAINS must include: "Systems-Level Languages", "Compilers & Build Toolchains", "Profilers & Debuggers", 
  and potentially "Embedded Simulators" or "Graphics APIs" depending on sub-specialization.
- TOOL VERSIONING: Important for compilers and language standards (e.g. C++20, Rust 2021).
- WARNING: Do NOT include web frameworks, UI tools, or enterprise CRM software. This role operates bare-metal or very close to it.
- STACK DIFFERENTIATION: The 3 stacks should represent DOMAIN or LEVEL divisions:
  Good: "Operating Systems / Kernel Focus", "Compilers / Toolchain Focus", "Embedded / IoT Focus", "High Frequency / Low Latency Focus"
  Name stacks based on the SYSTEMS SPECIALIZATION.`,
    
    validatorRules: `
ARCHETYPE CONTEXT (Core CS / Systems Engineering):
- Fundamentals must be fundamental computer science and architecture concepts, NOT web or application-level concepts.
- Verify that profilers, debuggers, and system compilers are prominently featured.
- Flag any web frontend frameworks (React, Angular) or consumer analytics tools.
- Ensure stacks provide a comprehensive low-level tooling narrative.`,
  },

  [ARCHETYPES.MOBILE_DEVELOPMENT]: {
    label: 'Mobile Development',
    generatorRules: `
ARCHETYPE-SPECIFIC RULES (Mobile Development Career):
- FOCUS: Client-side mobile apps, platform-specific UI paradigms, state management, device hardware APIs.
- FUNDAMENTALS must be mobile-specific concepts: "Mobile App Lifecycle", "Memory Management (ARC/GC)", 
  "Concurrency on Mobile", "Platform-Specific UI Guidelines (Material/HIG)", "Offline-First Architectures".
- DOMAINS must include: "Native SDKs", "Cross-Platform Frameworks", "Mobile State Management", 
  "Mobile CI/CD & Delivery", "Local Storage & Databases".
- TOOL VERSIONING: Essential for swift/kotlin, XCode, Android Studio, and SDK versions.
- STACK DIFFERENTIATION: The 3 stacks should represent PLATFORM ECOSYSTEM divisions:
  Good: "Native iOS (Swift/Apple)", "Native Android (Kotlin/Google)", "Cross-Platform (Flutter/React Native)"
  Name stacks based on the MOBILE PARADIGM.`,
    validatorRules: `
ARCHETYPE CONTEXT (Mobile Development):
- Ensure 'Core Languages' prominently feature Swift, Kotlin, Dart, or Objective-C.
- Verify mobile-specific CI/CD (Bitrise, Fastlane) is represented rather than generic cloud deployment.
- Flag heavy backend/database infrastructure tools unless mobile-specific (SQLite, Realm, Firebase).`,
  },

  [ARCHETYPES.GAME_DEVELOPMENT]: {
    label: 'Game Development',
    generatorRules: `
ARCHETYPE-SPECIFIC RULES (Game Development Career):
- FOCUS: Physics engines, 3D/2D rendering, game loops, asset pipelines, graphics programming, spatial math.
- FUNDAMENTALS must be game and graphics concepts: "Game Loop & Frame Timing", "Linear Algebra & 3D Math", 
  "Physics & Collision Detection", "Entity Component System (ECS) Architecture", "Memory Profiling & Data Locality".
- DOMAINS must include: "Game Engines", "Graphics APIs", "Asset Creation & Pipeline", 
  "Game Scripting Languages", "Audio & Physics Middleware".
- TOOL VERSIONING: Engine versions matter (e.g., Unreal Engine 5.3, Unity 2023.2).
- STACK DIFFERENTIATION: The 3 stacks should represent SCALE/PLATFORM divisions:
  Good: "AAA 3D & Console (Unreal, C++)", "Indie 2D/3D & Mobile (Unity, Godot)", "Web & Lightweight (WebGL, HTML5 Canvas)"
  Name stacks based on the SCALE OF GAME or ENGINE CHOICE.`,
    validatorRules: `
ARCHETYPE CONTEXT (Game Development):
- Verify domains cover both Engines and lower-level Graphics APIs/Pipelines.
- Flag any standard enterprise web frameworks or generic CRMs.
- Ensure audio middleware and physics calculation tools are included.`,
  },

  [ARCHETYPES.BLOCKCHAIN_WEB3]: {
    label: 'Blockchain / Web3',
    generatorRules: `
ARCHETYPE-SPECIFIC RULES (Blockchain / Web3 Career):
- FOCUS: Distributed ledgers, smart contracts, decentralized apps (dApps), consensus, cryptography.
- FUNDAMENTALS must be blockchain/crypto concepts: "Cryptography & Hashing Algorithms", 
  "Consensus Mechanisms", "Smart Contract Security & Vulnerabilities", "Decentralized Storage Protocols", "Tokenomics".
- DOMAINS must include: "Layer 1 Blockchains", "Smart Contract Languages", "Web3 Client Libraries", 
  "Wallet Providers", "Smart Contract Testing & Verification".
- TOOL VERSIONING: Strict versioning for solc, ethers.js, hardhat.
- STACK DIFFERENTIATION: The 3 stacks should represent ECOSYSTEM divisions:
  Good: "EVM Ecosystem (Ethereum, Solidity)", "High-Throughput Ecosystem (Solana, Rust)", "Enterprise Blockchain (Hyperledger, Corda)"
  Name stacks based on the LAYER 1 PLATFORM or PARADIGM.`,
    validatorRules: `
ARCHETYPE CONTEXT (Blockchain / Web3):
- Verify smart contract security and auditing tools are prioritized over standard testing frameworks.
- Ensure wallet connect libraries and decentralized storage nodes (IPFS, Arweave) are included.
- Flag heavy reliance on centralized cloud providers if peer-to-peer/decentralized alternates exist.`,
  },

  [ARCHETYPES.QUALITY_ASSURANCE_TESTING]: {
    label: 'Quality Assurance / SDET',
    generatorRules: `
ARCHETYPE-SPECIFIC RULES (Quality Assurance / SDET Career):
- FOCUS: Automated testing, test strategies, performance testing, CI/CD integrations, reporting.
- FUNDAMENTALS must be testing theory: "Testing Pyramid vs Trophy", "Behavior-Driven Development (BDD)", 
  "Test-Driven Development (TDD)", "Black-Box vs White-Box Testing", "Performance & Load Testing Principles".
- DOMAINS must include: "End-to-End (E2E) Testing", "Unit & Integration Testing", "API Testing & Mocking", 
  "Performance & Load Testing", "Test Management & Reporting".
- TOOL VERSIONING: Specify versions for massive frameworks like Cypress, Selenium, or Playwright.
- STACK DIFFERENTIATION: The 3 stacks should represent QA SPECIALIZATION divisions:
  Good: "Frontend / UI Automation Focus", "Backend / API Quality Focus", "Performance & Reliability Focus"
  Name stacks based on the TYPE OF TESTING.`,
    validatorRules: `
ARCHETYPE CONTEXT (Quality Assurance / SDET):
- Fundamentals must be testing strategies, NOT development frameworks.
- Verify that performance/load testing and report generation domains are distinctly categorized.
- Flag deep infrastructural tools (kubernetes) if they act as an environment rather than the test subject.`,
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
