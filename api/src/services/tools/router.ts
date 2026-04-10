import type {
  ToolProvider,
  ToolDefinition,
  ToolCall,
  ToolResult,
  ServiceToken,
} from "./types.js";
import { GmailTool } from "./gmail.js";
import { CalendarTool } from "./calendar.js";
import { SlackTool } from "./slack.js";
import { supabaseAdmin } from "../../lib/supabase.js";

// MCP-style tool router — resolves tool names to providers and executes
export class ToolRouter {
  private providers: Map<string, ToolProvider> = new Map();

  registerProvider(provider: ToolProvider) {
    this.providers.set(provider.name, provider);
  }

  getAllTools(): ToolDefinition[] {
    const tools: ToolDefinition[] = [];
    for (const provider of this.providers.values()) {
      tools.push(...provider.getTools());
    }
    return tools;
  }

  getToolsForNames(names: string[]): ToolDefinition[] {
    const tools: ToolDefinition[] = [];
    for (const name of names) {
      const provider = this.providers.get(name);
      if (provider) {
        tools.push(...provider.getTools());
      }
    }
    return tools;
  }

  async execute(call: ToolCall): Promise<ToolResult> {
    // Parse "gmail.send_email" → provider="gmail", action="send_email"
    const [providerName, action] = call.tool.includes(".")
      ? [call.tool.split(".")[0], call.tool.split(".").slice(1).join(".")]
      : [call.tool, call.action];

    const provider = this.providers.get(providerName);
    if (!provider) {
      return { success: false, error: `Unknown tool provider: ${providerName}` };
    }

    return provider.execute(action, call.params);
  }
}

// Initialize router with user's service tokens
export async function createToolRouterForUser(
  userId: string,
  enabledTools: string[],
): Promise<ToolRouter> {
  const router = new ToolRouter();

  // Fetch user's service tokens from DB
  const { data: tokens } = await supabaseAdmin
    .from("service_tokens")
    .select("*")
    .eq("user_id", userId);

  const tokenMap = new Map<string, ServiceToken>();
  for (const t of tokens || []) {
    tokenMap.set(t.service, {
      access_token: t.access_token,
      refresh_token: t.refresh_token,
      expires_at: t.expires_at,
    });
  }

  // Register enabled providers
  for (const tool of enabledTools) {
    const token = tokenMap.get(tool);
    if (!token) continue;

    switch (tool) {
      case "gmail":
        router.registerProvider(new GmailTool(token));
        break;
      case "calendar":
        router.registerProvider(new CalendarTool(token));
        break;
      case "slack":
        router.registerProvider(new SlackTool(token));
        break;
    }
  }

  return router;
}
