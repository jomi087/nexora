*# PersonalAI – AI Personal Assistant*



*PersonalAI is a full-stack AI chat application where an LLM can call external tools through MCP (Model Context Protocol) HTTP servers — an AI assistant that isn't limited to its training data, but can look up the current date/time, search the web, fetch docs, weather, or jobs via connected MCP servers.*



*# High-Level Architecture*



*The application consists of three main parts:*



*## 1. Client — React + Vite SPA (`client/`)*



*The frontend is a Single Page Application (SPA) built with:*



*- React 19*

*- Vite*

*- Tailwind CSS 4*

*- React Router*

*- Axios*

*- `react-markdown` + `remark-gfm` for rendering AI responses.*



*### Authentication \& Routing*



*- Auth Context manages authentication state.*

*- `ProtectedRoute` protects the chat UI from unauthorized access.*

*- Main pages:*

&#x20; *- `AuthPage.jsx`*

&#x20; *- `ChatPage.jsx`*



*### API Services*



*Located in `client/src/services/`:*



*- `auth.service.js` — Authentication-related API calls.*

*- `chat.service.js` — Chat-related API calls.*

*- `api.js` — Shared Axios API configuration.*



*---*



*## 2. Server — NestJS Backend (`server/`)*



*The backend is a modular NestJS application.*



*### Application Structure*



*\*\*Entry point:\*\* `server/src/app.module.ts`*



*The root module wires together:*



*- `ConfigModule`*

*- `DatabaseModule`*

*- `ChatModule`*

*- `AuthModule`*

*- `McpModule`*



*### Authentication*



*Located in `server/src/modules/auth/`.*



*- JWT-based signup and signin.*

*- `bcryptjs` for password hashing.*

*- `jsonwebtoken` for JWT generation and verification.*

*- `JwtAuthGuard` protects secured endpoints.*



*### Database \& Persistence*



*Uses TypeORM for database management.*



*Entities are located in:*



*`server/src/infrastructure/database/entities/`*



*Main entities:*



*- `User`*

*- `Conversation`*

*- `Message`*



*### Chat API*



*Controller: `server/src/modules/chat/chat.controller.ts`*



*Available endpoints:*



*| Method | Endpoint | Purpose |*

*|---|---|---|*

*| GET | `/chat/:id` | Load a conversation |*

*| POST | `/chat/messages` | Send a message |*



*### AI Orchestration*



*Service: `server/src/modules/chat/ai/openrouter.service.ts`*



*Responsible for communicating with AI models through the OpenRouter SDK.*



*Key responsibilities:*



*1. Discovers available MCP tools.*

*2. Converts MCP tool definitions into OpenAI-style function definitions.*

*3. Provides the tools to the AI model.*

*4. Executes requested tool calls.*

*5. Sends tool execution results back to the model.*

*6. Continues the tool-calling loop for a maximum of 5 rounds.*



*### MCP Client*



*Service: `server/src/modules/mcp/mcp-client.service.ts`*



*Responsible for managing connections to remote MCP servers.*



*On application startup, it:*



*1. Connects to five remote MCP servers using Streamable HTTP transport.*

*2. Discovers and lists their available tools.*

*3. Maintains server connections.*

*4. Routes AI-requested tool calls to the appropriate MCP server and connection.*



*Connected MCP servers:*



*- Weather*

*- Context7*

*- Jobspipe*

*- DateTime*

*- WebSearch*



*---*



*## 3. MCP Servers — Local Packages*



*The repository also contains two custom MCP servers implemented in TypeScript and designed for HTTP hosting.*



*### DateTime MCP Server*



*Directory: `datetime-mcp-server/`*



*- Provides date and time-related tools.*

*- Tool implementation: `src/tools/datetime.tool.ts`.*



*### Web Search MCP Server*



*Directory: `web-search-mcp-server/`*



*- Provides web search functionality.*

*- Tool implementation: `src/tools/web-search.tool.ts`.*



*Both servers expose their functionality through the Model Context Protocol (MCP).*



*---*



*## Architecture Summary*



*The application follows a three-part architecture:*



*1. \*\*Client:\*\* Handles the user interface, authentication state, routing, and API communication.*

*2. \*\*Server:\*\* Handles authentication, persistence, chat management, AI orchestration, and MCP client connections.*

*3. \*\*MCP Servers:\*\* Provide external and custom tools that the AI can discover and execute through the MCP protocol.*

