# AgriBrain OS — Agentic AI Operating System for Precision Agriculture

> **"The Brain Behind The Barn"** — A full-stack AgTech operations platform combining real-time sub-50ms columnar telemetry analytics (**DuckDB**), transactional fleet & field management (**PostgreSQL + Prisma**), multi-step agentic workflows (**LangGraph**), and an internal AI evaluation & observability suite (**MongoDB**).

🌐 **Live Production Demo:** [https://agribrain-os-jaeyoung.duckdns.org](https://agribrain-os-jaeyoung.duckdns.org)

---

## 1. Overview

Modern agricultural operations generate two fundamentally different workloads:

1. **High-volume agronomic telemetry (OLAP):** Hundreds of thousands of soil moisture, nitrogen, spray volume, and canopy vigor (NDVI) sensor readings across fields and zones.
2. **Mission-critical operational state (OLTP):** Field assignments, machinery availability, and work orders where mistakes result in wasted inputs or damaged crops.

**AgriBrain OS** bridges these workloads across two unified interfaces:

- **Farm Ops & Agent Copilot (Customer Product):** Lets farm operators inspect 30-day field trends, run a multi-step **LangGraph** planning agent over live telemetry, and review AI-generated work orders in a **Human-in-the-Loop** approval queue before dispatching equipment.
- **Internal AI Platform (Developer & ML Ops Tooling):** Enables engineers to benchmark prompt policies (`v1-concise` vs. `v2-agronomist-strict`) against ground-truth field anomalies and audit step-by-step agent execution traces, tool latencies, and schema validation rates.

---

## 2. Screen shots

<img width="1498" height="1027" alt="Screenshot 2026-12-29 at 9 27 57 PM" src="https://github.com/user-attachments/assets/d11799ac-ad00-434d-bef0-f8e6e783703a" />

---

## 3. System Architecture

```text
                        ┌──────────────────────────────────────────────┐
                        │        GitHub Actions CI/CD (master)         │
                        │   SSH Deploy ─▶ Docker Compose Build ─▶ Prune │
                        └──────────────────────┬───────────────────────┘
                                               │ HTTPS (443) / Let's Encrypt
                                               ▼
┌───────────────────┐          ┌───────────────────────────────┐
│  React + TS SPA   │◀────────▶│   Nginx Reverse Proxy (:443)  │
│ (Tailwind/Query)  │          │  Serves static UI + /api/*    │
└───────────────────┘          └───────────────┬───────────────┘
                                               │ Internal Docker Network
                                               ▼
                               ┌───────────────────────────────┐
                               │   Fastify + TypeScript (:4000)│
                               │   Zod Validation + REST APIs  │
                               └───┬───────────┬───────────┬───┘
                                   │           │           │
         ┌─────────────────────────┘           │           └─────────────────────────┐
         ▼                                     ▼                                     ▼
┌──────────────────────┐            ┌──────────────────────┐            ┌──────────────────────┐
│   DuckDB (In-Memory) │            │   LangGraph Agent    │            │  PostgreSQL 16 (OLTP)│
│  100,000-row CSV     │◀──Tool 1───│  4-Node StateGraph   │───Tool 2──▶│  Prisma ORM v6       │
│  OLAP Aggregations   │            │  Zod Structured Out  │            │  Farms/Fields/Tasks  │
└──────────────────────┘            └──────────┬───────────┘            └──────────────────────┘
                                               │
                                               │ Node 4: Audit & Eval Logs
                                               ▼
                                    ┌──────────────────────┐
                                    │   MongoDB 7 (NoSQL)  │
                                    │  agent_traces        │
                                    │  prompt_evals        │
                                    └──────────────────────┘
```

---

## 4. Key Engineering Highlights

### 1) Polyglot Persistence (OLTP + In-Memory OLAP + NoSQL)

- **DuckDB (`@duckdb/node-api`):** Loads 100,000 rows of field sensor & spray telemetry (`field_telemetry.csv`) into an in-memory columnar engine at startup, executing multi-field anomaly scans and 30-day daily bucket aggregations in **~5–25 ms** without burdening the transactional database.
- **PostgreSQL + Prisma ORM:** Enforces relational integrity across `Farm`, `Field`, `Equipment`, and `WorkTask` records, using atomic database transactions (`prisma.$transaction`) when an operator approves a task and transitions equipment status from `AVAILABLE` to `IN_USE`.
- **MongoDB:** Stores schema-flexible `agent_traces` and `prompt_evals` documents so new node telemetry, latency breakdowns, and evaluation metrics can evolve without rigid SQL migrations.

### 2) Controlling LLM Non-Determinism & Human-in-the-Loop Guardrails

- **4-Node LangGraph `StateGraph`:**
  1. `analyze_telemetry` — Queries DuckDB for fields breaching agronomic thresholds (soil moisture `< 20%`, nitrogen `> 65 ppm`, or NDVI `< 0.58`).
  2. `check_farm_ops` — Inspects PostgreSQL for active/pending tasks (preventing duplicate recommendations) and currently available machinery.
  3. `synthesize_plan` — Generates structured action plans validated against strict **Zod** schemas (`withStructuredOutput`), featuring a built-in **deterministic heuristic fallback** so the full pipeline runs reliably even when `OPENAI_API_KEY` is omitted.
  4. `persist_and_trace` — Writes proposals exclusively as `PENDING_APPROVAL` and logs full trace metadata to MongoDB.
- **Human-in-the-Loop Safety Gate:** AI recommendations never auto-dispatch machinery. Operators inspect the exact agronomic evidence and click **Approve & Schedule** or **Reject**.

### 3) Internal AI Platform (Prompt Evaluation & Observability)

- **Dry-Run Prompt A/B Benchmark:** Evaluates `v1-concise` against `v2-agronomist-strict` on seeded ground-truth anomalies (`FLD-02` drought stress and `FLD-04` nitrogen excess/weed pressure) without mutating production work orders—measuring **Anomaly Recall (%)**, **Fleet Match Rate (%)**, **Zod Schema Validity**, and **End-to-End Latency**.
- **Execution Trace Inspector:** Captures per-node execution duration and tool invocations in MongoDB for debugging non-deterministic agent runs.

### 4) Production Linux VM Packaging & Zero-Downtime CI/CD

- **Multi-Stage Docker Builds:** Uses `node:20-bookworm-slim` (glibc) for native DuckDB and Prisma binary compatibility and `nginx:1.27-alpine` as a single HTTPS ingress reverse proxy.
- **Automated Deployment:** Pushing to `master` triggers a **GitHub Actions** SSH workflow that syncs code on **AWS EC2 (Ubuntu 24.04)**, rebuilds containers via Docker Compose, and prunes dangling images.

---

## 5. Tech Stack

| Layer              | Technologies                                                                                |
| :----------------- | :------------------------------------------------------------------------------------------ |
| **Frontend**       | React 19, TypeScript, Vite, Tailwind CSS v4, TanStack Query, Axios, Lucide Icons            |
| **Backend**        | Node.js 20, TypeScript, Fastify, Prisma ORM v6, Zod                                         |
| **AI & Agents**    | LangGraph (`@langchain/langgraph`), LangChain (`@langchain/core`, `@langchain/openai`)      |
| **Databases**      | PostgreSQL 16 (OLTP), DuckDB (In-Memory OLAP), MongoDB 7 (NoSQL)                            |
| **Infrastructure** | Docker, Docker Compose, Nginx, AWS EC2 (`ca-west-1`), Let's Encrypt Certbot, GitHub Actions |

---

## 6. Project Structure

```text
agribrain-os/
├── .github/workflows/
│   └── deploy.yml                   # GitHub Actions CI/CD pipeline to AWS EC2
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma            # PostgreSQL domain models & enums
│   │   └── seed.ts                  # Idempotent seed (Prairie Horizon Ag, 5 fields, 3 units)
│   ├── scripts/
│   │   └── generate-telemetry.ts    # Generates 100,000 sensor & spray rows with anomalies
│   ├── src/
│   │   ├── plugins/
│   │   │   ├── duckdb.ts            # In-memory DuckDB table loader & query timer
│   │   │   ├── mongo.ts             # MongoDB connection & trace indexes
│   │   │   └── prisma.ts            # Fastify Prisma lifecycle plugin
│   │   ├── routes/
│   │   │   ├── agent.ts             # /agent/plan, /agent/traces, /agent/eval
│   │   │   ├── analytics.ts         # /analytics/overview & /fields/:code/timeseries
│   │   │   ├── health.ts            # /health readiness probe
│   │   │   └── operations.ts        # /ops/overview & /ops/tasks/:id/decision
│   │   ├── services/
│   │   │   └── agri-agent.ts        # 4-node LangGraph StateGraph & deterministic fallback
│   │   └── server.ts                # Fastify application entrypoint
│   └── Dockerfile                   # Multi-stage Debian Slim image for DuckDB/Prisma
├── frontend/
│   ├── src/
│   │   ├── api/agribrainApi.ts      # Typed Axios client
│   │   ├── components/
│   │   │   ├── AiPlatformView.tsx   # Internal AI Platform (Eval harness & trace viewer)
│   │   │   ├── FarmOperationsView.tsx # Main dashboard, Copilot & approval queue
│   │   │   └── FieldTrendChart.tsx  # Custom responsive SVG 30-day trend chart
│   │   ├── types/agribrain.ts       # End-to-end TypeScript domain interfaces
│   │   └── App.tsx                  # Top navigation & product switcher
│   ├── nginx.conf                   # HTTPS termination & /api/* reverse proxy
│   └── Dockerfile                   # Multi-stage Vite build + Nginx runtime
├── docker-compose.yml               # Local development databases (Postgres + MongoDB)
└── docker-compose.prod.yml          # Full-stack production orchestration
```

---

## 7. API Reference

| Method  | Endpoint                                    | Description                                                             |
| :------ | :------------------------------------------ | :---------------------------------------------------------------------- |
| `GET`   | `/api/v1/health`                            | Verifies PostgreSQL connectivity and DuckDB CSV readiness               |
| `GET`   | `/api/v1/analytics/overview`                | Scans 100k DuckDB rows to aggregate field metrics & detect anomalies    |
| `GET`   | `/api/v1/analytics/fields/:code/timeseries` | Returns 30-day daily moisture, nitrogen, and NDVI averages for a field  |
| `GET`   | `/api/v1/ops/overview`                      | Fetches farm metadata, fields, equipment fleet, and work tasks          |
| `PATCH` | `/api/v1/ops/tasks/:id/decision`            | Approves (`SCHEDULED`) or rejects (`REJECTED`) an AI task proposal      |
| `POST`  | `/api/v1/agent/plan`                        | Executes the 4-node LangGraph agent and queues `PENDING_APPROVAL` tasks |
| `GET`   | `/api/v1/agent/traces`                      | Lists recent agent execution traces stored in MongoDB                   |
| `POST`  | `/api/v1/agent/eval`                        | Runs an A/B prompt benchmark (`v1-concise` vs. `v2-agronomist-strict`)  |
| `GET`   | `/api/v1/agent/evals`                       | Retrieves historical prompt evaluation benchmark reports                |

---

## 8. Local Development Setup

### Prerequisites

- **Node.js** 20+
- **Docker** & **Docker Compose**

### 1. Start Local Databases (PostgreSQL & MongoDB)

```bash
git clone [https://github.com/](https://github.com/)<YOUR_GITHUB_USERNAME>/agribrain-os.git
cd agribrain-os
docker compose up -d
```

### 2. Configure & Start Backend (`:4000`)

```bash
cd backend
npm install

# Configure environment variables
cat << 'EOF' > .env
PORT=4000
FRONTEND_URL=http://localhost:5173
DATABASE_URL="postgresql://agribrain:agribrain_dev@localhost:5432/agribrain?schema=public"
MONGODB_URI="mongodb://localhost:27018/agribrain_logs"
OPENAI_API_KEY=""
EOF

# Run Prisma migrations, seed farm data, and generate 100,000 telemetry rows
npx prisma migrate dev --name init
npm run db:seed
npm run gen:telemetry

# Start Fastify dev server
npm run dev
```

_(Note: Leaving `OPENAI_API_KEY` empty automatically activates the deterministic agronomic fallback engine with identical Zod-validated outputs.)_

### 3. Configure & Start Frontend (`:5173`)

```bash
cd ../frontend
npm install

cat << 'EOF' > .env
VITE_API_URL=http://localhost:4000/api/v1
EOF

npm run dev
```

Open **[http://localhost:5173](http://localhost:5173)** in your browser.

---

## 9. Production Deployment (AWS EC2 + Docker + HTTPS)

1. Provision an **Ubuntu 24.04 EC2 instance** (`ca-west-1` Calgary) with ports `22`, `80`, and `443` open in the Security Group, and configure a 2 GB swap file.
2. Issue a free SSL certificate via **Let's Encrypt Certbot**:
   ```bash
   sudo certbot certonly --standalone -d agribrain-os-jaeyoung.duckdns.org
   ```
3. Create `.env.prod` on the server and launch the full production stack:
   ```bash
   docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build
   ```
4. Configure GitHub Repository Secrets (`EC2_HOST`, `EC2_USER`, `EC2_SSH_KEY`) to enable automated deployments via `.github/workflows/deploy.yml` on every push to `master`.
