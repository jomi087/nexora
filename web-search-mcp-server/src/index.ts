import "./config/env.js"

import { McpServer } from "@modelcontextprotocol/server"
import { createMcpExpressApp } from "@modelcontextprotocol/express"
import { NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node"

import type { Request, Response } from "express"

import * as z from "zod/v4"

import { webSearchService } from "./tools/web-search.tool.js"

// Create the MCP server and register its tools.
function createServer() {
  const server = new McpServer({
    name: "lefty-web-search",
    version: "1.0.0",
  })

  server.registerTool(
    "web_search",
    {
      description:
        "Search the web using Brave Search and return relevant results with URLs and snippets.",
      inputSchema: z.object({
        query: z.string().min(1).describe("The search query"),
        count: z.number().int().min(1).max(20).optional(),
        country: z.string().optional(),
        search_lang: z.string().optional(),
        freshness: z.string().optional(),
      }),
    },
    async (args) => {
      try {
        const result = await webSearchService.search(args)

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2),
            },
          ],
        }
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text:
                error instanceof Error ? error.message : "Web search failed.",
            },
          ],
          isError: true,
        }
      }
    },
  )

  return server
}

// Create Express application.
const HOST = process.env.MCP_HOST || "0.0.0.0 "

const app = createMcpExpressApp({
  host: HOST,
  allowedHosts: process.env.MCP_ALLOWED_HOSTS?.split(",") || [],
})

app.get("/", (_req, res) => {
  res.status(200).json({
    status: "ok",
    message: "Web Search MCP Server is running",
    endpoint: "/mcp",
  })
})

// MCP endpoint using Streamable HTTP.
app.all("/mcp", async (req: Request, res: Response) => {
  const server = createServer()

  const transport = new NodeStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  })

  res.on("close", () => {
    transport.close().catch(() => undefined)
    server.close().catch(() => undefined)
  })

  try {
    //The server is the mcp server , MCP server gets connected to the HTTP transport,
    // allowing it to receive and respond to MCP protocol messages through that transport.
    // comparing with date-time in that serveStdio() handles the transport setup for you.
    await server.connect(transport)

    //Now that the server and transport are connected,
    // we need to process the actual incoming HTTP request. -> handleRequest()
    await transport.handleRequest(req, res, req.body)
  } catch (error) {
    console.error("MCP request error:", error)

    if (!res.headersSent) {
      res.status(500).json({
        error: "Internal MCP server error",
      })
    }
  }
})

// Start HTTP server.
const PORT = Number(process.env.PORT) || 3002

app.listen(PORT, HOST, () => {
  console.log(`Web Search MCP Server running at PORT ${PORT}`)
})
