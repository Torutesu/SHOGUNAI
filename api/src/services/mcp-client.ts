import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import type { ToolDefinition, ToolResult } from "./tools/types.js";

export interface MCPServerConfig {
  id: string;
  name: string;
  transport: "stdio" | "sse";
  // stdio: command + args
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  // sse: url
  url?: string;
}

interface ConnectedServer {
  config: MCPServerConfig;
  client: Client;
  tools: ToolDefinition[];
}

// Manages connections to multiple MCP servers
export class MCPClientManager {
  private servers: Map<string, ConnectedServer> = new Map();

  async connect(config: MCPServerConfig): Promise<void> {
    const client = new Client(
      { name: "shogun-agent", version: "0.1.0" },
      { capabilities: {} },
    );

    let transport;
    if (config.transport === "stdio") {
      if (!config.command) throw new Error("stdio transport requires command");
      transport = new StdioClientTransport({
        command: config.command,
        args: config.args || [],
        env: { ...process.env, ...config.env } as Record<string, string>,
      });
    } else {
      if (!config.url) throw new Error("sse transport requires url");
      transport = new SSEClientTransport(new URL(config.url));
    }

    await client.connect(transport);

    // Fetch available tools from server
    const toolsResult = await client.listTools();
    const tools: ToolDefinition[] = (toolsResult.tools || []).map((t) => ({
      name: `${config.id}.${t.name}`,
      description: t.description || "",
      parameters: extractParams(t.inputSchema),
    }));

    this.servers.set(config.id, { config, client, tools });
    console.log(
      `[MCP] Connected to ${config.name}: ${tools.length} tools available`,
    );
  }

  async disconnect(serverId: string): Promise<void> {
    const server = this.servers.get(serverId);
    if (server) {
      await server.client.close();
      this.servers.delete(serverId);
    }
  }

  async disconnectAll(): Promise<void> {
    for (const [id] of this.servers) {
      await this.disconnect(id);
    }
  }

  getAllTools(): ToolDefinition[] {
    const tools: ToolDefinition[] = [];
    for (const server of this.servers.values()) {
      tools.push(...server.tools);
    }
    return tools;
  }

  getToolsForServer(serverId: string): ToolDefinition[] {
    return this.servers.get(serverId)?.tools || [];
  }

  async callTool(
    fullName: string,
    params: Record<string, unknown>,
  ): Promise<ToolResult> {
    // Parse "gmail.send_email" → serverId="gmail", toolName="send_email"
    const dotIdx = fullName.indexOf(".");
    if (dotIdx === -1) {
      return { success: false, error: `Invalid tool name: ${fullName}` };
    }

    const serverId = fullName.slice(0, dotIdx);
    const toolName = fullName.slice(dotIdx + 1);

    const server = this.servers.get(serverId);
    if (!server) {
      return {
        success: false,
        error: `MCP server not connected: ${serverId}`,
      };
    }

    try {
      const result = await server.client.callTool({
        name: toolName,
        arguments: params,
      });

      // MCP returns content array
      const textContent = (result.content as Array<{ type: string; text?: string }>)
        .filter((c) => c.type === "text")
        .map((c) => c.text)
        .join("\n");

      if (result.isError) {
        return { success: false, error: textContent || "Tool execution failed" };
      }

      // Try to parse as JSON, otherwise return as string
      try {
        return { success: true, data: JSON.parse(textContent) };
      } catch {
        return { success: true, data: textContent };
      }
    } catch (e) {
      return {
        success: false,
        error: e instanceof Error ? e.message : String(e),
      };
    }
  }

  getConnectedServers(): Array<{ id: string; name: string; toolCount: number }> {
    return Array.from(this.servers.entries()).map(([id, s]) => ({
      id,
      name: s.config.name,
      toolCount: s.tools.length,
    }));
  }
}

function extractParams(
  schema: unknown,
): Record<string, { type: string; description: string; required?: boolean }> {
  if (!schema || typeof schema !== "object") return {};
  const s = schema as Record<string, unknown>;
  const props = (s.properties || {}) as Record<
    string,
    { type?: string; description?: string }
  >;
  const required = (s.required || []) as string[];

  const result: Record<
    string,
    { type: string; description: string; required?: boolean }
  > = {};
  for (const [key, val] of Object.entries(props)) {
    result[key] = {
      type: val.type || "string",
      description: val.description || "",
      required: required.includes(key),
    };
  }
  return result;
}
