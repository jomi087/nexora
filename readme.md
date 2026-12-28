# Nexora – AI Personal Assistant

Nexora is a full-stack AI chat assistant where an LLM streams responses in real time over Server-Sent Events (SSE), calls external tools via MCP (Model Context Protocol) HTTP servers, retrieves context from public and private PDF documents using hybrid RAG (vector similarity + full-text keyword search), and maintains long-running conversations through automatic rolling summarization.

---

## Key Capabilities

- **Real-Time SSE Streaming:** Token-by-token response streaming (`POST /api/v1/chat/messages/stream`) with live tool-execution status updates (`Searching documents...`, `Running tools...`) and client/server `AbortController` cancellation.
- **Hybrid RAG over PDFs:**
  - Users (`customer` role) can upload private PDFs (resumes, project docs, certificates); admins (`admin` role) can upload public/platform-wide PDFs (e.g., Terms and Conditions).
  - Enforces a **10 MB** file size limit and PDF-only validation on both client and server.
  - Normalizes extracted PDF text and splits along natural paragraph, sentence, and word boundaries (`chunkSize = 1000`, `overlap = 150`).
  - Batch-inserts embeddings into PostgreSQL (`pgvector`) using `UNNEST` and retrieves chunks via a hybrid score combining cosine vector similarity and PostgreSQL `ts_rank_cd` full-text keyword matching.
  - Applies round-robin cross-document selection and chronological `chunkIndex` grouping so multi-document queries synthesize coherent answers without one document crowding out others.
- **MCP Tool Calling:** Connects to five Streamable HTTP MCP servers (`Weather`, `Context7`, `Jobspipe`, `DateTime`, `WebSearch`) and executes multi-round tool calls (up to 10 rounds) alongside the built-in `search_documents` tool.
- **Conversation Summarization:** Automatically summarizes older messages in batches (`SUMMARY_BATCH_SIZE = 5`) while keeping the most recent messages (`RECENT_MESSAGE_LIMIT = 10`) in active context.
- **Authentication & Role-Based Access:** JWT authentication (`signup`, `signin`, `me`) with `bcryptjs` password hashing and `RolesGuard` (`customer` / `admin`).

---

## High-Level Architecture

The repository consists of three main parts:

### 1. Client — React + Vite SPA (`client/`)

Built with:

- **React 19** + **Vite**
- **Tailwind CSS 4**
- **React Router 7** (`ProtectedRoute` / `UnprotectedRoute` guards)
- **Axios** (`client/src/services/api.js`) + native `fetch` `ReadableStream` for SSE (`client/src/services/chat.service.js`)
- **`react-markdown`** + **`remark-gfm`** for rendering assistant responses
- **`lucide-react`**, **`react-hot-toast`**, **`pdfjs-dist`**

#### Pages & Components

- `client/src/pages/AuthPage.jsx` — Sign-in / sign-up UI.
- `client/src/pages/ChatPage.jsx` — Main streaming chat interface, PDF upload (10 MB limit), document management (`UploadedDocumentsPanel`), terms viewer (`TermsDrawer`), and stream abort handling on unmount or new chat.
- `client/src/services/chat.service.js` — `getConversation`, `sendMessageStream` (SSE parser for `meta`, `status`, `delta`, `done`, `error` events), `uploadDocument`, `getDocuments`, `deleteDocument`.

---

### 2. Server — NestJS Backend (`server/`)

A modular NestJS 12 application with global prefix `/api/v1`, `ValidationPipe`, and CORS configuration.

**Entry point:** `server/src/app.module.ts` wires together:

- `ConfigModule` (loads `.env.<NODE_ENV>`, `.env`, or `server/.env`)
- `DatabaseModule` (TypeORM + PostgreSQL + `pgvector`)
- `ChatModule`
- `AuthModule`
- `McpModule`
- `DocumentModule` & `EmbeddingModule` (imported by `ChatModule`)

#### Database Entities (`server/src/infrastructure/database/entities/`)

- `User`
- `Conversation` (stores `summary` for rolling context)
- `Message`
- `Document` (nullable `userId`: `null` = public/global, non-null = private user document)
- `DocumentChunk` (stores `chunkIndex`, `content`, and `pgvector` `embedding`)

#### API Endpoints (`/api/v1`)

| Module | Method | Endpoint | Auth / Role | Purpose |
|---|---|---|---|---|
| Auth | `POST` | `/auth/signup` | Public | Register a new user |
| Auth | `POST` | `/auth/signin` | Public | Authenticate and receive JWT |
| Auth | `GET` | `/auth/me` | JWT | Fetch current user profile |
| Chat | `GET` | `/chat/:id` | JWT | Load conversation messages |
| Chat | `POST` | `/chat/messages/stream` | JWT | Stream AI reply via SSE (`meta`, `status`, `delta`, `done`, `error`) |
| Document | `GET` | `/documents` | JWT | List authenticated user's uploaded documents |
| Document | `DELETE` | `/documents/:id` | JWT | Delete a user's document (UUID validated) |
| Document | `POST` | `/documents/upload` | JWT + `customer` | Upload a private PDF (max 10 MB) |
| Document | `POST` | `/documents/admin/upload` | JWT + `admin` | Upload a public/global PDF (max 10 MB) |

#### AI Orchestration (`server/src/modules/chat/ai/openrouter.service.ts`)

- Uses `@openrouter/sdk` with streaming enabled (`generateReplyStream_SDK`).
- Injects conversation summary and available document names (grouped by `public` and `private` visibility) into the system prompt (`NEXORA_SYSTEM_INSTRUCTION`), enforcing strict grounding, relevance filtering, and cross-document synthesis.
- Exposes MCP tools plus `search_documents` (validated with Zod: `query`, optional `scope`: `"all" | "private" | "public"`, optional `filenames`, optional `limit` 1–15).
- Accumulates streamed tool calls, executes them via `executeToolCalls`, and loops for up to `MAX_TOOL_ROUNDS = 10`.

#### Embeddings & Document Pipeline (`server/src/modules/embedding/` & `server/src/modules/document/`)

- `GeminiEmbeddingService` (`@google/genai`) generates query and batch chunk embeddings using `GEMINI_API_KEY` and `GEMINI_MODEL`.
- `TextChunker` normalizes whitespace/line-wrapping and splits text along natural boundaries.
- `DocumentRepository` performs batch `UNNEST` inserts and hybrid vector + `ts_rank_cd` full-text queries.
- `DocumentService` filters by `MIN_SIMILARITY_THRESHOLD = 0.25` (or keyword match), balances results across documents via round-robin (`selectDiverseChunks`), and groups excerpts chronologically per document (`groupChunksByDocument`).

#### MCP Client (`server/src/modules/mcp/mcp-client.service.ts`)

On startup, connects via `StreamableHTTPClientTransport` to five MCP servers, discovers their tools, and routes AI tool calls:

- `weather` (`WEATHER_MCP_URL`)
- `context7` (`CONTEXT7_MCP_URL`)
- `jobspipe` (`JOBSPIPE_MCP_URL`, authenticated with `JOBSPIPE_API_KEY`)
- `dateTime` (`DATETIME_MCP_URL`)
- `webSearch` (`WEB_SEARCH_MCP_URL`)

---

### 3. Local MCP Servers

Custom TypeScript MCP servers designed for HTTP hosting:

- `datetime-mcp-server/` — Date and time tools (`src/tools/datetime.tool.ts`).
- `web-search-mcp-server/` — Web search tools (`src/tools/web-search.tool.ts`).

---

## Configuration

### Server (`server/.env` or `server/.env.development`)

- `PORT` — Server port (defaults to `3000`)
- `ORIGIN` — Comma-separated allowed CORS origins
- `DATABASE_URL` — PostgreSQL connection string (with `pgvector` enabled)
- `JWT_SECRET` — Secret key for signing/verifying JWTs
- `OPENROUTER_API_KEY` — OpenRouter API key
- `OPENROUTER_MODEL` — Default OpenRouter model ID (defaults to `nvidia/nemotron-3-ultra-550b-a55b:free`)
- `GEMINI_API_KEY` — Google GenAI API key for embeddings
- `GEMINI_MODEL` — Gemini embedding model name
- `WEATHER_MCP_URL`, `CONTEXT7_MCP_URL`, `JOBSPIPE_MCP_URL`, `JOBSPIPE_API_KEY`, `DATETIME_MCP_URL`, `WEB_SEARCH_MCP_URL` — MCP server endpoints and credentials

### Client (`client/.env`)

- `VITE_API_BASE_URL` — Base URL of the NestJS API (e.g., `http://localhost:3000/api/v1`)

---

## Prerequisites

- **Node.js 24 LTS** (pinned in `.nvmrc`) and **npm**
- **PostgreSQL** with the **`pgvector`** extension installed/enabled (required by `InitialSchema` migration `CREATE EXTENSION IF NOT EXISTS vector`)

---

## Running Locally

> **Windows note:** If `npm ci` fails with `EPERM: operation not permitted, unlink ...oxlint.win32-x64-msvc.node`, close any editor/language-server or `node`/`oxlint` process holding the binary (such as VS Code's Oxlint extension) and re-run `npm ci`.

### Server

```bash
cd server
npm install
npm run migration:run
npm run start:dev
```

Useful server commands:

- `npm test` / `npm run test:e2e` — Run unit and E2E tests (Vitest)
- `npm run lint` — Run Oxlint (`oxlint --type-aware src/ test/`)
- `npm run format:check` — Check Prettier formatting (`src/**/*.ts`)
- `npm run build` — Build production output (`nest build`)
- `npm run migration:run:prod` / `npm run start:prod` — Run migrations and start the production build

### Client

```bash
cd client
npm install
npm run dev
```

Useful client commands:

- `npm run lint` — Run ESLint
- `npm run format:check` — Check Prettier formatting
- `npm run build` — Build production bundle (`vite build`)

### Local MCP Servers

Both `datetime-mcp-server/` and `web-search-mcp-server/` include `.env.development` / `.env.production` configuration and can be run locally:

```bash
cd datetime-mcp-server
npm install
npm run dev        # or: npm run build && npm start
```

```bash
cd web-search-mcp-server
npm install
npm run dev        # or: npm run build && npm start
```

---

## CI/CD

GitHub Actions (`.github/workflows/ci.yml`) runs on pushes and pull requests to `main` using the Node.js version pinned in `.nvmrc` for both `client` and `server`:

1. `npm ci`
2. `npm run lint`
3. `npm run format:check`
4. `npm run build`
