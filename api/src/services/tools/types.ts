// MCP-inspired tool interface for Agent execution
export interface ToolDefinition {
  name: string;
  description: string;
  parameters: Record<
    string,
    {
      type: string;
      description: string;
      required?: boolean;
    }
  >;
}

export interface ToolCall {
  tool: string;
  action: string;
  params: Record<string, unknown>;
}

export interface ToolResult {
  success: boolean;
  data?: unknown;
  error?: string;
}

export interface ToolProvider {
  name: string;
  getTools(): ToolDefinition[];
  execute(action: string, params: Record<string, unknown>): Promise<ToolResult>;
}

// OAuth tokens stored per-user per-service
export interface ServiceToken {
  access_token: string;
  refresh_token?: string;
  expires_at?: number;
}
