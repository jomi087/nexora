# Nexora — Technical Knowledge Base & Architecture Notes

> **Source of Truth:** This document is derived directly from the repository source code (`server/`, `client/`, `datetime-mcp-server/`, `web-search-mcp-server/`, and `.github/workflows/ci.yml`).

---

## 1. Project Overview

**Nexora** is a full-stack AI Personal Assistant built with a **React 19 + Vite 8** frontend, a **NestJS 12 (TypeScript)** backend, **PostgreSQL + `pgvector`** for persistence and hybrid RAG retrieval, **OpenRouter SDK** for streaming LLM inference and tool calling, **Google Gemini (`@google/genai`)** for embeddings, and **Model Context Protocol (MCP)** over Streamable HTTP for extensible tool execution.

### Problems It Solves
1. **Grounded Document Q&A with Access Control:** Allows authenticated users (`customer`) to upload private PDFs (resumes, project docs, certificates) and `admin` users to upload global/public PDFs (e.g., Terms & Conditions), retrieving relevant context via hybrid semantic + keyword search while enforcing strict user-level isolation.
2. **Real-Time Multi-Round Tool Execution:** Streams LLM tokens over Server-Sent Events (SSE) while transparently executing up to 10 rounds of built-in RAG (`search_documents`) and external/custom MCP tools, reporting live tool status (`Searching documents...`, `Running tools...`) to the UI.
3. **Bounded Context Windows:** Prevents unbounded token growth in long-running chats via transactional rolling summarization (`RECENT_MESSAGE_LIMIT = 10`, `SUMMARY_BATCH_SIZE = 5`).

### Core Capabilities (Verified in Code)
- **JWT Authentication & RBAC:** Signup, signin, session hydration (`/auth/me`), `bcryptjs` password hashing, and role-gated endpoints (`customer` vs `admin`).
- **SSE Streaming Chat:** Token-by-token streaming (`POST /api/v1/chat/messages/stream`) with client/server `AbortController` cancellation.
- **Hybrid RAG Pipeline:** PDF text extraction (`pdf-parse`), boundary-aware chunking (`1000` chars, `150` overlap), Gemini embeddings, `UNNEST` batch inserts, cosine similarity + `ts_rank_cd` full-text scoring, round-robin document diversity, and chronological excerpt grouping.
- **MCP Tool Ecosystem:** Connects to 5 Streamable HTTP MCP servers (`weather`, `context7`, `jobspipe`, `dateTime`, `webSearch`) alongside the built-in `search_documents` tool.
- **In-App PDF Viewer:** Client-side `TermsDrawer` powered by `pdfjs-dist` with HiDPI canvas rendering and zoom controls.

---

## 2. System Architecture and Data Flow

### High-Level Component Architecture

```mermaid
flowchart LR
  User["Browser (React 19 + Vite 8)"] -->|REST / Axios + Bearer JWT| API["NestJS 12 API (/api/v1)"]
  User -->|POST /chat/messages/stream (fetch + ReadableStream SSE)| API
  API -->|TypeORM + Raw SQL (UNNEST / pgvector)| DB[("PostgreSQL + pgvector")]
  API -->|Chat & Summarization (@openrouter/sdk)| OR["OpenRouter LLM API"]
  API -->|Embeddings (@google/genai)| GEM["Gemini Embedding API"]
  API -->|StreamableHTTPClientTransport| MCP_EXT["External MCPs (weather, context7, jobspipe)"]
  API -->|StreamableHTTPClientTransport| MCP_DT["datetime-mcp-server (:3001)"]
  API -->|StreamableHTTPClientTransport| MCP_WS["web-search-mcp-server (:3002)"]
  MCP_WS -->|HTTPS POST + x-subscription-token| BRAVE["Brave Search API"]
```

### Frontend Architecture (`client/src/`)
- **Entry (`client/src/main.jsx`):** Wraps `<App />` in `<AuthProvider>` (`client/src/context/AuthContext.jsx`) and mounts `<Toaster position="top-right" />` (`react-hot-toast`).
- **Routing (`client/src/App.jsx`):** Uses `createBrowserRouter` with route guards:
  - `UnprotectedRoute` (`requireAuth={false}`, `redirectTo="/"`) -> `/auth` (`AuthPage`).
  - `ProtectedRoute` (`requireAuth`, `redirectTo="/auth"`) -> `/` (`ChatPage`).
  - Wildcard `*` -> `<Navigate to="/" replace />`.
- **Auth State (`client/src/context/AuthContext.jsx`):**
  - Stores JWT in `localStorage` under `'token'`.
  - On mount, if a token exists, calls `GET /api/v1/auth/me` via `api` (`client/src/services/api.js`); on failure, clears `user` and removes `'token'`.
- **HTTP & Streaming Clients:**
  - `client/src/services/api.js`: Axios instance configured with `VITE_API_BASE_URL` and a request interceptor that injects `Authorization: Bearer <token>` from `localStorage`.
  - `client/src/services/auth.service.js`: `signup`, `signin`, `getMe`.
  - `client/src/services/chat.service.js`: Uses Axios for `getConversation`, `uploadDocument`, `getDocuments`, `deleteDocument`, and native `fetch` + `ReadableStream` for `sendMessageStream`.

### Backend Architecture (`server/src/`)
- **Bootstrap (`server/src/main.ts`):**
  - Preloads `.env.<NODE_ENV>`, `server/.env.<NODE_ENV>`, `.env`, `server/.env` via `dotenv` before creating the Nest app.
  - Enables CORS (`server/src/config/cors.config.ts`) with comma-separated `ORIGIN` and methods `GET, POST, PUT, PATCH, DELETE`.
  - Registers global `ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: false })`.
  - Sets global route prefix `api/v1` and listens on `PORT || 3000`.
- **Modules (`server/src/app.module.ts`):**
  - `ConfigModule.forRoot({ isGlobal: true, ... })`
  - `DatabaseModule` (`TypeOrmModule.forRootAsync` with `DATABASE_URL`, `autoLoadEntities: true`, `synchronize: false`)
  - `AuthModule` (`auth.controller.ts`, `auth.service.ts`, `JwtAuthGuard`, `RolesGuard`)
  - `DocumentModule` (`document.controller.ts`, `document.service.ts`, `document.repository.ts`, `TextChunker`, `PdfExtractor`)
  - `EmbeddingModule` (`gemini-embedding.service.ts`)
  - `McpModule` (`mcp-client.service.ts`)
  - `ChatModule` (`chat.controller.ts`, `chat.service.ts`, `openrouter.service.ts`)

### Key Request Flows

#### A. Chat Streaming Request (`POST /api/v1/chat/messages/stream`)
1. `JwtAuthGuard` verifies the `Bearer` JWT and attaches `req.user = { sub, email, role }`.
2. `ChatController.sendMessageStream` generates a UUID `conversationId` if omitted, wires `req.on('close', ...)` to an `AbortController`, sets SSE headers, flushes headers, and emits `event: meta` with `{ conversationId }`.
3. `ChatService.generateReplyStream` runs in parallel (`Promise.all`):
   - `getConversationHistory`: verifies conversation ownership (or creates it), persists the user message, and runs rolling summarization if `olderMessages.length >= 5`.
   - `documentService.getAvailableDocumentNames(user.sub)`: fetches up to 30 `public` + user `private` document filenames.
4. `OpenRouterService.generateReplyStream_SDK` fetches MCP tools (`mcpClientService.getTools()`), combines them with `search_documents`, builds `contents`, and enters the streaming + tool-calling loop.
5. On completion (if not aborted and `result.content.trim()` is non-empty), `ChatService` persists the assistant message and `ChatController` emits `event: done`.

#### B. Document Upload Flow (`POST /api/v1/documents/upload` & `POST /api/v1/documents/admin/upload`)
1. `JwtAuthGuard` authenticates the user; `RolesGuard` checks `@Roles('customer')` for private upload or `@Roles('admin')` for public upload (`userId = null`).
2. `FileInterceptor('file', PDF_UPLOAD_OPTIONS)` enforces a **10 MB** limit and PDF MIME/extension check (`application/pdf` or `.pdf`).
3. `DocumentService.processAndSaveDocument` -> `PdfExtractor.extract` -> `TextChunker.split` -> `GeminiEmbeddingService.generateEmbeddings(chunks)` -> `DocumentRepository.saveDocument` (transactional insert into `documents` + `UNNEST` batch insert into `document_chunks`).

---

## 3. AI and LLM Integration

Implemented in `server/src/modules/chat/ai/openrouter.service.ts`.

- **SDK & Client:** Uses `@openrouter/sdk` (`new OpenRouter({ apiKey })`).
- **Model Configuration:**
  - Reads `OPENROUTER_API_KEY` (throws `InternalServerErrorException` if missing).
  - Reads `OPENROUTER_MODEL`, defaulting to `'nvidia/nemotron-3-ultra-550b-a55b:free'`.
  - Both chat streaming and conversation summarization use `this.defaultModel` with `temperature: 0.2`.
- **Prompt Construction (`getSystemInstruction`):**
  1. Starts with `NEXORA_SYSTEM_INSTRUCTION` (`server/src/modules/chat/ai/prompts/system-instruction.ts`), which defines identity, intent recognition, tool selection rules, web search rules, strict RAG grounding/synthesis rules, safety boundaries, and Markdown formatting standards.
  2. If `summary` is non-null, appends `Previous conversation summary: ${summary}`.
  3. If `availableDocuments.length > 0`, injects an `AVAILABLE DOCUMENTS` section listing `Public documents` (`visibility === 'public'`) and `Documents uploaded by the current user` (`visibility === 'private'`), plus `DOCUMENT RETRIEVAL RULE` guiding `scope` (`private`, `public`, `all`) and `filenames` usage.
- **Streaming & Tool-Call Accumulation (`generateReplyStream_SDK`):**
  - Calls `this.openRouter.chat.send({ chatRequest: { model, messages: contents, tools, toolChoice: 'auto', temperature: 0.2, stream: true } }, { fetchOptions: { signal } })`.
  - Iterates `for await (const chunk of stream)`:
    - Checks `chunk.error` -> throws `BadGatewayException`.
    - Streams `delta.content` immediately via `callbacks.onDelta(delta.content)`.
    - Accumulates partial `delta.toolCalls` into `toolCallsByIndex` (`Map<number, ...>`) keyed by `tc.index`, concatenating `tc.function.name` and `tc.function.arguments`.
  - After the stream chunk loop ends:
    - Sorts `toolCallsByIndex` by index.
    - If `toolCalls.length === 0`: validates non-empty `roundContent` and returns `{ format: 'text', content: roundContent }`.
    - If `toolCalls.length > 0`: enforces `toolRounds < MAX_TOOL_ROUNDS` (`10`), calls `callbacks.onToolStart?.(toolNames)`, pushes `{ role: 'assistant', content: roundContent || null, toolCalls }` into `contents`, executes all tools via `executeToolCalls`, and loops for the next LLM round.
- **Summarization Call (`summarizeConversation`):**
  - Uses `SUMMARIZATION_PROMPT(previousSummary, conversation)` (`server/src/modules/chat/ai/prompts/summarization-prompt.ts`) as a `system` message with `stream: false`, `temperature: 0.2`.
  - Enforces strict factual accuracy (no external knowledge, distinguishes user statements from assistant suggestions).
- **Error Handling:** HTTP exceptions are rethrown; other SDK/network errors are wrapped in `BadGatewayException`. If `callbacks.signal?.aborted` is true, returns `{ format: 'text', content: '' }` cleanly without throwing.

---

## 4. RAG and Knowledge Retrieval

Implemented across `server/src/modules/document/` and `server/src/modules/embedding/`.

### End-to-End Ingestion Pipeline
1. **Upload & Validation (`server/src/modules/document/document.controller.ts`):**
   - `MAX_PDF_SIZE_BYTES = 10 * 1024 * 1024` (10 MB) enforced by Multer.
   - `fileFilter` accepts `file.mimetype === 'application/pdf'` or `.pdf` filename; `DocumentService.extractText` also checks `mimeType === 'application/pdf'`.
   - `customer` uploads (`POST /documents/upload`) store `userId = req.user.sub`; `admin` uploads (`POST /documents/admin/upload`) store `userId = null` (public/global).
2. **PDF Text Extraction (`server/src/modules/document/extractors/pdf.extractor.ts`):**
   - Uses `new PDFParse({ data: buffer })` (`pdf-parse` v2 API), calls `parser.getText()`, and always calls `parser.destroy()` in `finally`.
   - Rejects null-byte corrupted text (`text.includes('\0')`) and empty/whitespace-only PDFs with `BadRequestException`.
   - *(Note: `extractors/` also contains `docx.extractor.ts`, `html.extractor.ts`, `markdown.extractor.ts`, and `txt.extractor.ts`, though only `PdfExtractor` is currently wired in `DocumentService`.)*
3. **Normalization & Chunking (`server/src/modules/document/chunkers/text-chunker.ts`):**
   - `chunkSize = 1000` characters, `overlap = 150` characters.
   - `normalize(text)` converts `\r\n` -> `\n`, strips trailing spaces before newlines, collapses 3+ newlines to `\n\n`, and collapses multiple spaces/tabs to a single space.
   - `split(text)` splits into paragraphs (`\n{2,}`), splits oversized paragraphs on sentence boundaries (`(?<=[.!?])\s+(?=[A-Z0-9"'([\]])`), and packs segments up to `1000` chars.
   - Between chunks, `extractOverlapTail` carries up to `150` chars (aligned to the next space so words are not split mid-word). Pathological unbroken strings fall back to `findSplitPoint` (sentence end -> word boundary in `[50%, 100%]` of `maxLength` -> hard cut).
4. **Embedding Generation (`server/src/modules/embedding/gemini-embedding.service.ts`):**
   - Uses `@google/genai` (`GoogleGenAI`) with `GEMINI_API_KEY` and `GEMINI_MODEL`.
   - `generateEmbeddings(texts)` batch-embeds all chunks in one `ai.models.embedContent({ model, contents: texts })` call during upload.
   - `generateEmbedding(text)` embeds the single search query during retrieval.
5. **Storage (`server/src/modules/document/document.repository.ts`):**
   - Inside a TypeORM transaction, inserts the `documents` row (`RETURNING "id"`), then bulk-inserts `document_chunks` in batches of `BATCH_SIZE = 500` using PostgreSQL `UNNEST($2::int4[], $3::text[], $4::vector[])`.

### End-to-End Retrieval Pipeline
1. **Query & Candidate Limits (`server/src/modules/document/document.service.ts`):**
   - `DEFAULT_RESULT_LIMIT = 8`, `MAX_RESULT_LIMIT = 15`.
   - Over-fetches `candidateLimit = Math.min(Math.max(limit * 3, 24), 40)` rows so diversity selection has enough candidates across multiple documents.
2. **Hybrid Vector + Full-Text SQL (`DocumentRepository.searchSimilarChunks`):**
   - **Visibility / Scope Filtering:**
     - `private`: `d."userId" = $userId::uuid`
     - `public`: `d."userId" IS NULL`
     - `all` (default): `(d."userId" = $userId::uuid OR d."userId" IS NULL)`
   - **Filename Filtering:** Optional `filenames` array matched case-insensitively via `LOWER(d."filename") = ANY($n::text[])`.
   - **Vector Similarity:** Cosine similarity via `pgvector` distance operator `<=>`:
     `similarity = 1 - (dc."embedding" <=> $1::vector)`
   - **Full-Text Keyword Score:**
     `keywordScore = COALESCE(ts_rank_cd(to_tsvector('english', dc."content" || ' ' || d."filename"), plainto_tsquery('english', $query)), 0)`
   - **Combined Hybrid Score:**
     `combinedScore = similarity + 0.15 * LEAST(keywordScore, 1.0)`
   - Ordered by `"combinedScore" DESC, similarity DESC` up to `candidateLimit`.
3. **Threshold Filtering (`DocumentService.retrieveRelevantChunks`):**
   - Retains chunks where `chunk.similarity >= 0.25` (`MIN_SIMILARITY_THRESHOLD`) **OR** `chunk.keywordScore > 0` (ensuring exact keyword matches are not dropped even if cosine similarity is below `0.25`).
   - Returns `[]` if none qualify (which `OpenRouterService` translates to `"couldn't find relevant information in the uploaded documents"` for the LLM).
4. **Diversity & Chronological Grouping:**
   - `selectDiverseChunks`: Groups candidates by `documentId` and picks **round-robin** across document queues up to `limit`, preventing one long PDF from crowding out other relevant PDFs.
   - `groupChunksByDocument`: Groups selected chunks by document (`filename`, `visibility`), sorts documents by highest `combinedScore` descending, and sorts excerpts within each document by `chunkIndex` ascending for coherent reading order.

---

## 5. Tool Calling and MCP Integration

### Three Categories of Tools

| Category | Tool / Server | Origin & Implementation |
|---|---|---|
| **1. Built-in Application Tool** | `search_documents` | Defined directly in `OpenRouterService.tools` (`server/src/modules/chat/ai/openrouter.service.ts`). Validated with `zod/v4` (`query`, optional `scope`, `filenames`, `limit` 1–15) and executed via `DocumentService.retrieveRelevantChunks`. |
| **2. Custom MCP Servers (Developed Here)** | `get_current_datetime` (`datetime-mcp-server/`), `web_search` (`web-search-mcp-server/`) | Standalone TypeScript Express + MCP SDK servers exposing Streamable HTTP `/mcp` endpoints. |
| **3. External MCP Services** | `weather`, `context7`, `jobspipe` | Connected remotely via URLs in env (`WEATHER_MCP_URL`, `CONTEXT7_MCP_URL`, `JOBSPIPE_MCP_URL` with `Bearer JOBSPIPE_API_KEY`). |

### MCP Client (`server/src/modules/mcp/mcp-client.service.ts`)
- Implements `OnModuleInit` and `OnModuleDestroy`.
- On startup (`onModuleInit`), connects 5 `Client` instances (`@modelcontextprotocol/client`) using `StreamableHTTPClientTransport` to `weather`, `context7`, `jobspipe` (with `Authorization: Bearer ${JOBSPIPE_API_KEY}` header), `dateTime`, and `webSearch`. If any connection fails, `onModuleDestroy()` closes already-opened clients and rethrows.
- **Discovery (`getTools`):** Iterates `this.clients`, calls `client.listTools()`, caches `toolRoutes.set(tool.name, { serverId, toolName })`, and returns `{ name, description, inputSchema }` mapped to OpenRouter function tool definitions.
- **Invocation (`callTool`):** Looks up `route` in `this.toolRoutes`, calls `client.callTool({ name, arguments: args })`, checks `result.isError`, and returns `result.content`.
- **Multi-Round Loop & Error Handling (`OpenRouterService`):**
  - The LLM decides when to call tools (`toolChoice: 'auto'`).
  - `OpenRouterService` supports up to `MAX_TOOL_ROUNDS = 10`.
  - Tool argument JSON parsing errors, Zod validation failures, or MCP execution errors are caught per tool call in `executeToolCalls` and fed back to the LLM as `{ role: 'tool', toolCallId, content: JSON.stringify({ error }) }` so the model can recover or report the failure honestly.

### Custom MCP Servers Details
Both `datetime-mcp-server/src/server.ts` and `web-search-mcp-server/src/index.ts` use `McpServer`, `createMcpExpressApp`, `NodeStreamableHTTPServerTransport`, and `zod/v4`:
- **Stateless per-request `/mcp` handler:** Instantiates a fresh `McpServer` and `NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined })` per request, connects them, handles the request, and closes both on `res.on('close')`. Both also expose `GET /` health-check endpoints.
- **`datetime-mcp-server` (`datetime-mcp-server/src/tools/datetime.tool.ts`, default port `3001`):**
  - Tool `get_current_datetime` with optional IANA `timezone` (defaults to `'UTC'`). Uses `Intl.DateTimeFormat` to validate the timezone and return `{ date, time, timezone, timestamp, utcOffset }`. No external APIs.
- **`web-search-mcp-server` (`web-search-mcp-server/src/tools/web-search.tool.ts`, default port `3002`):**
  - Tool `web_search` (`query`, optional `count` 1–20, `country`, `search_lang`, `freshness`).
  - Calls `BRAVE_API_URL` via `POST` with `x-subscription-token: <BRAVE_API_KEY>`, returning `{ query, results: data.grounding?.generic ?? [] }` (`url`, `title`, `snippets`).

---

## 6. Conversation Management and Context Engineering

Implemented in `server/src/modules/chat/chat.service.ts`.

- **Persistence & Ownership:**
  - `Conversation` (`id` UUID, `userId`, nullable `summary`) and `Message` (`id` serial, `conversationId`, `role`: `'user' | 'assistant'`, `content`, `isSummarized` boolean).
  - If `conversationId` exists, `getConversationHistory` verifies `existingConversation.userId === user.sub` (else `ForbiddenException`); if new, inserts the `Conversation` row (handling Postgres unique violation `23505` as `ConflictException`).
  - Saves the incoming user message immediately before fetching un-summarized messages (`where: { conversationId, isSummarized: false }`, ordered `createdAt ASC`).
- **Rolling Summarization Mechanics:**
  - Constants: `RECENT_MESSAGE_LIMIT = 10`, `SUMMARY_BATCH_SIZE = 5`.
  - Splits un-summarized messages into `olderMessages = messages.slice(0, Math.max(0, messages.length - 10))`.
  - Only triggers summarization when `olderMessages.length >= 5`, taking the oldest `5` (`olderMessages.slice(0, 5)`).
  - Calls `openRouter.summarizeConversation(previousSummary, messagesToSummarize)`.
  - Rejects empty summaries (`BadGatewayException`), then updates `Conversation.summary` and marks those 5 `Message` rows `isSummarized = true` inside a single `this.dataSource.transaction(...)`.
  - Filters the newly summarized IDs out of the in-memory `messages` array.
- **Context Construction:**
  - Returns `{ summary, messages }` to `OpenRouterService`, which places `summary` in the `system` prompt and passes the remaining un-summarized `messages` (up to ~14 messages before the next 5-message batch triggers) as the conversation turns.
  - **Why this design:** Keeps recent turns verbatim for nuance while folding older turns into a compact, incrementally updated summary in batches of 5—amortizing summarization LLM calls (every 5 messages instead of every turn) and guaranteeing DB consistency via transactions.

---

## 7. Real-Time Communication and Streaming

### Complete Streaming Lifecycle
1. **Frontend Initiation (`client/src/pages/ChatPage.jsx` & `client/src/services/chat.service.js`):**
   - `ChatPage.sendMessage` appends the user message optimistically, sets `loadingReply = true`, creates an `AbortController` (`streamAbortRef.current`), and calls `chatService.sendMessageStream`.
   - `chatService.sendMessageStream` issues `fetch(${baseUrl}/chat/messages/stream, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', Authorization: 'Bearer ...' }, body, signal })`.
2. **Backend SSE Setup (`server/src/modules/chat/chat.controller.ts`):**
   - Attaches `req.on('close', () => abortController.abort())`.
   - Sets headers: `Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-cache, no-transform`, `Connection: keep-alive`, `X-Accel-Buffering: no`, and calls `res.flushHeaders()`.
   - Immediately sends `event: meta` with `{ conversationId }`.
3. **Backend Event Emission:**
   - `onToolStart`: emits `event: status` with `{ status: 'Searching documents...' }` (if `search_documents` is among `toolNames`) or `{ status: 'Running tools...' }`.
   - `onDelta`: emits `event: delta` with `{ text }`.
   - Completion (if not aborted): persists assistant reply in DB, emits `event: done` with `{ conversationId, format, content }`.
   - Error: emits `event: error` with `{ message }`.
   - `finally`: detaches `req.off('close', onClose)` and calls `res.end()`.
4. **Frontend Stream Parsing (`chat.service.js`):**
   - Reads `response.body.getReader()` with `TextDecoder('utf-8')`, normalizing `\r\n` to `\n` and splitting SSE frames on `\n\n` (plus flushing any trailing `buffer` on stream end).
   - `processBlock` parses `event:` and `data:` lines, JSON-parses the payload, and dispatches `onMeta`, `onStatus`, `onDelta`, `onDone`, or throws on `error`.
5. **UI Rendering & Cancellation (`ChatPage.jsx` & `MessageItem.jsx`):**
   - `onMeta`: saves `conversationId` to `conversationIdRef` and `localStorage`.
   - `onStatus`: displays `streamStatus` next to bouncing dots.
   - `onDelta`: clears `streamStatus`, sets `hasStreamedText = true`, and appends `text` to the last assistant message (rendered with `ReactMarkdown` + `remarkGfm` in `MessageItem.jsx`).
   - `onDone`: reconciles final `content` and `format`.
   - Cancellation: `startNewChat` or component unmount calls `streamAbortRef.current?.abort()`, which aborts the `fetch` request, triggers `req.on('close')` on the backend, aborts the OpenRouter `fetchOptions.signal`, and prevents partial aborted replies from being saved to PostgreSQL.

---

## 8. Performance, Security, and Engineering Practices

### Performance & Optimization Techniques
- **Batch `UNNEST` Inserts (`DocumentRepository.saveDocument`):** Inserts up to `500` chunks per SQL round-trip using `FROM UNNEST(...)` instead of `N` individual `INSERT` queries.
- **Single-Pass Hybrid SQL CTE (`DocumentRepository.searchSimilarChunks`):** Computes vector cosine similarity, `ts_rank_cd` keyword score, scope/filename filters, and combined ranking in one PostgreSQL query.
- **Parallel Async Loading (`ChatService.generateReplyStream` & `getConversationHistory`):** Uses `Promise.all` to fetch conversation history and available document names concurrently, and to pair conversation metadata with un-summarized messages.
- **Lazy/Excluded Embedding Selection (`DocumentChunk` entity):** Marks `embedding` with `select: false` so ORM queries do not accidentally pull large vector arrays into memory.
- **Round-Robin Diversity + Bounded Candidate Over-Fetch:** Fetches `min(max(limit * 3, 24), 40)` candidates to balance multi-document recall without scanning excessive rows.
- **Frontend Optimizations:**
  - `memo(Header)` prevents unnecessary header re-renders during token-by-token message streaming.
  - `ChatPage` uses `behavior: loadingReply ? 'auto' : 'smooth'` for auto-scroll during rapid token updates.
  - `TermsDrawer` caches `pdfDocRef.current` across drawer open/close cycles and scales `<canvas>` by `window.devicePixelRatio` with `renderTask.cancel()` cleanup on unmount/zoom.
  - `useAutoResizeTextarea` caps height at `140px` and toggles `overflowY` cleanly.
  - `server/vitest.config.ts` and `server/vitest.config.e2e.ts` use Vite 8's built-in `resolve: { tsconfigPaths: true }` (eliminating the deprecated `vite-tsconfig-paths` / `tsconfck` plugin overhead).

### Authentication, RBAC & Validation
- **Auth (`server/src/modules/auth/`):** `bcryptjs` (`SALT_ROUNDS = 10`), `jsonwebtoken` (`24h` expiry, payload `{ sub, email, role }`), email normalization (`trim().toLowerCase()`), `JwtAuthGuard`, and `RolesGuard` (`@Roles('customer')`, `@Roles('admin')`).
- **Input Validation:** Global `ValidationPipe({ whitelist: true, transform: true })`, class-validator DTOs (`SignupDto`, `SigninDto`, `SendMessageDto`), `ParseUUIDPipe` on `DELETE /documents/:id`, and strict Zod validation on `search_documents` and MCP tool schemas.

### Database Schema (`server/src/infrastructure/database/`)
- **Migrations (`1796671314203-InitialSchema.ts`):** `synchronize: false` everywhere; enables `uuid-ossp` and `vector` extensions; defines `User`, `Conversation`, `Message`, `documents`, and `document_chunks` with `ON DELETE CASCADE` foreign keys and indexes on `Conversation(userId)`, `Message(conversationId)`, and `document_chunks(documentId)`, plus unique `(documentId, chunkIndex)`.

### Testing, Linting & CI/CD
- **Runtime Pinning:** `.nvmrc` pins Node.js `24` (matching `@types/node@^24.0.0`).
- **CI (`.github/workflows/ci.yml`):** Runs `npm ci`, `npm run lint` (`oxlint --type-aware` on server, `eslint` on client), `npm run format:check` (`prettier`), and `npm run build` for both `client` and `server`.
- **Tests:** Server uses `vitest` (`server/src/app.controller.spec.ts` unit test; E2E config in `server/vitest.config.e2e.ts`).
