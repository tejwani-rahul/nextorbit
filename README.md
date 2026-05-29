# 🚀 NextOrbit — AI-Powered Career Guidance & Skill learning  Platform

NextOrbit is a full-stack AI platform that acts as a personalized career mentor. It combines **multi-agent LLM orchestration, semantic search, and adaptive learning systems** to help users discover career paths, build structured roadmaps, learn skills interactively, and validate progress with verifiable credentials.

---

## ✨ Key Highlights

- 🧠 AI-driven career counseling (Ikigai-based PathFinder)
- 🗺️ Multi-stage AI career roadmap generator
- 📚 Adaptive skill learning system with AI-expanded lessons
- 🧪 Interactive quizzes with progress tracking
- 🌐 Community-driven discussion forum
- 📄 Verifiable PDF certificates & reports
- 🔍 Semantic search (embeddings + vector DB + heuristics)
- ⚡ Real-time AI streaming via SSE

---

## 🗺️ Platform Architecture Overview

```
                          ┌──────────────────────────┐
                          │    Clerk Identity API    │
                          └──────────────────────────┘
                                        │
                                        │ (JWT / Session)
                                        v
┌────────────────────────┐      ┌───────────────┐      ┌─────────────────────────┐
│     React 19 Client    │ <==> │  Node Express │ <==> │   MongoDB Atlas & ORM   │
│ (Redux Toolkit)        │      │   Rest API    │      │ (Vector Search Indices) │
└────────────────────────┘      └───────────────┘      └─────────────────────────┘
                                        │
                                        │ (Multi-Agent Cascade Gateway)
                                        v
                          ┌──────────────────────────┐
                          │        AI Layer          │
                          │ (Gemini, Groq, HF, Tvly) │
                          └──────────────────────────┘
```

---

---

## 🚀 Features

### 1. 🧭 AI Career Counselor (PathFinder)
- Ikigai-based structured career discovery
- Skills + interest + goal analysis
- Streaming responses via SSE
- Context-aware conversation memory (~4k tokens)

---

### 2. 🗺️ Career Roadmap Engine (3-Phase AI System)

**1. Curriculum Architect**
- Builds structured roadmap
- Handles dependency ordering

**2. Curriculum Builder**
- Expands roadmap into:
  - Concepts
  - Deep dives
  - Practice tasks
  - Real-world case studies
  - Capstone projects

**3. Integration Manager**
- Detects missing system links
- Injects integration modules automatically

---

### 3. 📚 Adaptive Skill Learning System
- Beginner → Advanced structured learning paths
- AI-powered lesson expansion:
  - Explanations
  - Analogies
  - Examples
  - Practice exercises
- Real-time progress tracking

---

### 4. 🧪 Quiz & Assessment System
- Auto-generated quizzes per skill
- Attempt tracking system
- Score analytics & learning insights

---

### 5. 🌐 Community Platform
- Posts, comments, likes, follows
- Topic-based groups (Frontend, Backend, DevOps, etc.)
- Notifications system
- Media uploads support

---

### 6. 📄 Verifiable Progress Reports & Certificates
- PDF generation using PDFKit
- Downloadable progress reports and Certificates
- Public verification links for employers

---

### 7. 🔍 Semantic Search Engine
Hybrid 3-layer system:
- Exact match (aliases)
- Embedding similarity (HuggingFace BGE-large)
- MongoDB Atlas Vector Search fallback

---

## 🛠️ Tech Stack

### Frontend
- React 19 + Vite 7
- Redux Toolkit (State Management)
- React Router v7
- Tailwind CSS v4
- Clerk Authentication
- Axios (JWT interceptors)
- Lucide Icons

### Backend
- Node.js + Express.js
- MongoDB + Mongoose
- Clerk Express SDK
- Helmet + CORS security
- Multer + Cloudinary (media uploads)
- PDFKit (certificate generation)

### AI & Data Layer
- Google Gemini API (streaming)
- Groq (LLaMA 3.3 / 4 models)
- HuggingFace Embeddings (BGE-large)
- Tavily Search API
- OpenRouter fallback routing
- Custom Model Cascade Engine (fault tolerance + failover logic)

---

## ⚙️ System Design Highlights

### 🔐 Deterministic Cache Hashing

```text
SHA256(careerName + sorted(categories + tools))
```
Prevents duplicate AI generation and enables instant cache lookup by generating deterministic hashes for identical inputs.
---
### 🔄 Auth Optimization
- Clerk JWT injected via Axios
- Request deduplication system to prevent redundant API calls
- Automatic backend user synchronization on first login

---

### 🧠 Model Cascade Engine
Handles AI failures intelligently with automatic fallback routing:

- Detects rate limit errors (429 responses)
- Reads `retry-after` headers for backoff timing
- Switches between models automatically:
   Gemini → Groq → OpenRouter

Ensures system reliability even under API failures or rate limits.

---
## 📁 Repository Structure

```
nextorbit/
├── backend/                       # Express Node.js Backend API
│   ├── config/                    # Configuration modules (e.g. MongoDB connection)
│   ├── controllers/               # Express Controllers (Auth, Counseling, Career Roadmap, Skills, Forum)
│   ├── errors/                    # Custom Error definitions (RoadmapGenerationError)
│   ├── middleware/                # Express Middlewares (errorHandler, clerk validation)
│   ├── models/                    # Mongoose Models (User, CareerRoadmap, Skill, Post, Certificate)
│   ├── routes/                    # Express Routes
│   ├── schemas/                   # Zod validation schemas
│   ├── services/                  # Core Business & AI Logic
│   │   ├── roadmaps/              # MultiLLMRoadmapGenerator Agent pipeline
│   │   ├── skillLearning/         # Planner and learning layers for courses
│   │   ├── TrendScoutService.js   # Tavily crawler and source quality scoring
│   │   ├── modelCascade.js        # Gateway routing failovers & cascade chains
│   │   └── semanticSearchService.js # 3-Layer Career Semantic search
│   └── server.js                  # App startup script
│
└── frontend/                      # React 19 Client App
    ├── src/                       # React Source code
    │   ├── api/                   # Axios client instance with Clerk token injectors
    │   ├── features/              # Feature modules (Auth, Career Counseling, Roadmap Builder, Forum, Skills)
    │   ├── store/                 # Redux store configurations and global state slices
    │   ├── hooks/                 # Custom React hooks (useAuth.js)
    │   └── App.jsx                # Route declarations
    └── vite.config.js             # Vite configuration with Tailwind CSS v4.0 plugin
```

---

## 🚀 Getting Started

### Prerequisites
* **Node.js:** v18.0.0 or higher
* **MongoDB:** An Atlas cluster or a running local instance (`mongodb://127.0.0.1:27017/nextorbit`)
* **API Keys:** You will need credentials for **Clerk**, **Gemini / Groq**, **Tavily**, and **Hugging Face**.

### Environment Setup

#### 1. Backend `.env`
Create `backend/.env`:
```env
PORT=5001
MONGO_URI=your_mongodb_connection_uri
MONGO_DB_NAME=nextorbit
FRONTEND_URL=http://localhost:5173

# Authentication
CLERK_PUBLISHABLE_KEY=your_clerk_publishable_key
CLERK_SECRET_KEY=your_clerk_secret_key

# AI & API Providers
GEMINI_API_KEY=your_gemini_api_key
GROQ_API_KEY=your_groq_api_key
OPENROUTER_API_KEY=your_openrouter_api_key
TAVILY_API_KEY=your_tavily_api_key
HF_TOKEN=your_huggingface_write_token

# Model Configurations
LLM_PROVIDER=gemini # Or 'openrouter'
RATE_LIMIT_WAIT_THRESHOLD_MS=10000
```

#### 2. Frontend `.env`
Create `frontend/.env`:
```env
VITE_API_BASE_URL=http://localhost:5001/api
VITE_CLERK_PUBLISHABLE_KEY=your_clerk_publishable_key
```

### Installation & Launch

1. **Clone the repository:**
   ```bash
   git clone https://github.com/tejwani-rahul/nextorbit.git
   cd nextorbit
   ```

2. **Set up the Backend:**
   ```bash
   cd backend
   npm install
   # (Optional) Seed the database with a default developer profile
   npm run seed
   # Start in development mode (nodemon reload)
   npm start
   ```

3. **Set up the Frontend:**
   * Open a new terminal window in the root directory:
   ```bash
   cd frontend
   npm install
   # Start the Vite 7 server
   npm run dev
   ```

4. **Verify installation:**
   * Open `http://localhost:5173` in your browser.
   * Check API health at `http://localhost:5001/api/health`.

---

## 📄 License & Contributing

Distributed under the MIT License. See `LICENSE` for details.

1. Fork the Project.
2. Create your Feature Branch (`git checkout -b feature/NewFeature`).
3. Commit your Changes (`git commit -m 'Add NewFeature'`).
4. Push to the Branch (`git push origin feature/NewFeature`).
5. Open a Pull Request.

