import "./config/env.js"

import { McpServer } from "@modelcontextprotocol/server"
import { createMcpExpressApp } from "@modelcontextprotocol/express"
import { NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node"

import type { Request, Response } from "express"

import * as z from "zod/v4"

import { dateTimeService } from "./tools/datetime.tool.js"

// Create the MCP server and register its tools.
function createServer() {
  const server = new McpServer({
    name: "lefty-datetime",
    version: "1.0.0",
  })

  server.registerTool(
    "get_current_datetime",
    {
      description:
        "Get the current date and time for a specified IANA timezone.",
      inputSchema: z.object({
        timezone: z
          .string()
          .optional()
          .describe("IANA timezone, e.g. Asia/Kolkata. Defaults to UTC."),
      }),
    },
    async ({ timezone }) => {
      try {
        const result = dateTimeService.getCurrentDateTime(timezone)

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
                error instanceof Error
                  ? error.message
                  : "Failed to retrieve date and time.",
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
    message: "DateTime MCP Server is running",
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
    // Connect the MCP server to the HTTP transport.
    await server.connect(transport)

    // Handle incoming MCP HTTP requests.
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
const PORT = Number(process.env.PORT) || 3001

app.listen(PORT, HOST, () => {
  console.log(`DateTime MCP Server running at PORT ${PORT}`)
})
