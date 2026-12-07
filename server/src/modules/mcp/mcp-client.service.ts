import {
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client';

interface ToolRoute {
  serverId: string;
  toolName: string;
}

@Injectable()
export class McpClientService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(McpClientService.name);

  private readonly weather_mcp_url: URL;
  private readonly context7_mcp_url: URL;
  private readonly jobspipe_mcp_url: URL;
  private readonly dateTime_mcp_url: URL;
  private readonly webSearch_mcp_url: URL;

  private readonly clients = new Map<string, Client>();

  // Routes are isolated by user and exposed tool name.
  private readonly toolRoutes = new Map<string, ToolRoute>();

  constructor(private readonly configService: ConfigService) {
    this.weather_mcp_url = new URL(
      this.configService.getOrThrow<string>('WEATHER_MCP_URL'),
    );

    this.context7_mcp_url = new URL(
      this.configService.getOrThrow<string>('CONTEXT7_MCP_URL'),
    );

    this.jobspipe_mcp_url = new URL(
      this.configService.getOrThrow<string>('JOBSPIPE_MCP_URL'),
    );

    this.dateTime_mcp_url = new URL(
      this.configService.getOrThrow<string>('DATETIME_MCP_URL'),
    );

    console.log(
      '[ENV CHECK] WEB_SEARCH_MCP_URL:',
      process.env.WEB_SEARCH_MCP_URL ? 'FOUND' : 'MISSING',
    );

    this.webSearch_mcp_url = new URL(
      this.configService.getOrThrow<string>('WEB_SEARCH_MCP_URL'),
    );
  }

  async onModuleInit() {
    try {
      await this.connectToServer('weather', this.weather_mcp_url);

      await this.connectToServer('context7', this.context7_mcp_url);

      const jobspipeApiKey =
        this.configService.getOrThrow<string>('JOBSPIPE_API_KEY');

      await this.connectToServer('jobspipe', this.jobspipe_mcp_url, {
        Authorization: `Bearer ${jobspipeApiKey}`,
      });

      await this.connectToServer('dateTime', this.dateTime_mcp_url);

      await this.connectToServer('webSearch', this.webSearch_mcp_url);

      this.logger.log('Global MCP servers connected successfully');
    } catch (error) {
      await this.onModuleDestroy();
      throw error;
    }
  }

  private async connectToServer(
    serverId: string,
    url: URL,
    headers?: Record<string, string>,
  ): Promise<void> {
    const client = new Client({
      name: `nexora-${serverId}`,
      version: '1.0.0',
    });

    const transportOptions: {
      requestInit?: { headers: Record<string, string> };
    } = {};

    if (headers) {
      transportOptions.requestInit = { headers };
    }

    const transport = new StreamableHTTPClientTransport(url, transportOptions);

    try {
      await client.connect(transport);

      this.clients.set(serverId, client);

      this.logger.debug(`Connected to ${serverId} MCP server`);
    } catch (error) {
      this.logger.error(`Failed to connect to ${serverId} MCP server`);

      await client.close().catch(() => undefined);

      throw error;
    }
  }

  // Discover global tools + the current user's Gmail tools.
  async getTools() {
    const allTools = [];

    for (const [serverId, client] of this.clients) {
      const { tools } = await client.listTools();

      for (const tool of tools) {
        this.toolRoutes.set(tool.name, {
          serverId,
          toolName: tool.name,
        });

        allTools.push({
          name: tool.name,
          description: tool.description ?? '',
          inputSchema: tool.inputSchema,
        });
      }
    }

    return allTools;
  }

  // Execute a tool using the correct user's MCP connection.
  async callTool(name: string, args: Record<string, unknown>) {
    const route = this.toolRoutes.get(name);

    if (!route) {
      throw new Error(`No MCP route found for tool: ${name}`);
    }

    const client = this.clients.get(route.serverId);

    if (!client) {
      throw new Error(`MCP client not found: ${route.serverId}`);
    }

    const result = await client.callTool({
      name: route.toolName,
      arguments: args,
    });

    if (result.isError) {
      throw new Error(
        `MCP tool execution failed: ${JSON.stringify(result.content)}`,
      );
    }

    return result.content;
  }

  async onModuleDestroy(): Promise<void> {
    for (const [serverId, client] of this.clients) {
      await client.close().catch((error) => {
        this.logger.error(`Failed to close ${serverId}`, error);
      });

      this.logger.log(`Disconnected from ${serverId} MCP server`);
    }

    this.clients.clear();
    this.toolRoutes.clear();
  }
}
