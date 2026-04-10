import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { supabaseAdmin } from "../lib/supabase.js";
import { createToolRouterForUser, ToolRouter } from "./tools/router.js";
import { MCPClientManager, MCPServerConfig } from "./mcp-client.js";
import type { ToolDefinition, ToolResult } from "./tools/types.js";

interface AgentConfig {
  id: string;
  user_id: string;
  name: string;
  instructions: string;
  tools: string[];
}

interface ExecutionLog {
  step: number;
  type: "thinking" | "tool_call" | "tool_result" | "final";
  content: string;
  tool?: string;
  params?: Record<string, unknown>;
  result?: ToolResult;
}

// Unified tool executor — handles both MCP servers and built-in tools
class UnifiedToolExecutor {
  private builtinRouter: ToolRouter;
  private mcpManager: MCPClientManager;

  constructor(builtinRouter: ToolRouter, mcpManager: MCPClientManager) {
    this.builtinRouter = builtinRouter;
    this.mcpManager = mcpManager;
  }

  getAllTools(): ToolDefinition[] {
    return [
      ...this.builtinRouter.getAllTools(),
      ...this.mcpManager.getAllTools(),
    ];
  }

  async execute(toolName: string, params: Record<string, unknown>): Promise<ToolResult> {
    // First try MCP servers
    const mcpResult = await this.mcpManager.callTool(toolName, params);
    if (mcpResult.success || !mcpResult.error?.includes("not connected")) {
      return mcpResult;
    }

    // Fallback to built-in tools
    return this.builtinRouter.execute({
      tool: toolName,
      action: "",
      params,
    });
  }

  async cleanup(): Promise<void> {
    await this.mcpManager.disconnectAll();
  }
}

// Main entry point
export async function executeAgentWithTools(
  userId: string,
  agent: AgentConfig,
  runId: string,
): Promise<void> {
  const logs: ExecutionLog[] = [];
  let totalTokens = 0;
  let executor: UnifiedToolExecutor | null = null;

  try {
    // 1. Gather context from Work Memory
    const { data: captures } = await supabaseAdmin
      .from("captures")
      .select("app_name, window_title, content, captured_at")
      .eq("user_id", userId)
      .order("captured_at", { ascending: false })
      .limit(30);

    const contextSummary = (captures || [])
      .map(
        (c) =>
          `[${c.captured_at}] ${c.app_name} — ${c.window_title}\n${c.content.slice(0, 300)}`,
      )
      .join("\n---\n");

    // 2. Initialize built-in tool router
    const builtinRouter = await createToolRouterForUser(userId, agent.tools);

    // 3. Initialize MCP connections
    const mcpManager = new MCPClientManager();
    const { data: mcpConfigs } = await supabaseAdmin
      .from("mcp_servers")
      .select("*")
      .eq("user_id", userId)
      .eq("enabled", true);

    for (const config of mcpConfigs || []) {
      try {
        await mcpManager.connect({
          id: config.server_id,
          name: config.name,
          transport: config.transport,
          command: config.command,
          args: config.args,
          env: config.env,
          url: config.url,
        } as MCPServerConfig);
      } catch (e) {
        console.error(`[Agent] MCP connect failed for ${config.name}:`, e);
      }
    }

    executor = new UnifiedToolExecutor(builtinRouter, mcpManager);
    const availableTools = executor.getAllTools();

    // 4. Get user's LLM API key
    const { data: apiKeys } = await supabaseAdmin
      .from("api_keys")
      .select("provider, encrypted_key")
      .eq("user_id", userId)
      .eq("enabled", true);

    const anthropicKey = apiKeys?.find((k) => k.provider === "anthropic")
      ?.encrypted_key;
    const openaiKey = apiKeys?.find((k) => k.provider === "openai")
      ?.encrypted_key;

    if (anthropicKey) {
      await executeWithClaude(
        anthropicKey,
        agent,
        contextSummary,
        availableTools,
        executor,
        logs,
        (t) => {
          totalTokens += t;
        },
      );
    } else if (openaiKey) {
      await executeWithOpenAI(
        openaiKey,
        agent,
        contextSummary,
        availableTools,
        executor,
        logs,
        (t) => {
          totalTokens += t;
        },
      );
    } else {
      throw new Error("No API key configured. Add a key in Settings.");
    }

    // 5. Save results
    const finalLog = logs.find((l) => l.type === "final");
    await supabaseAdmin
      .from("agent_runs")
      .update({
        status: "completed",
        completed_at: new Date().toISOString(),
        output_summary: finalLog?.content || "Agent completed",
        output_details: {
          logs,
          tools_used: logs.filter((l) => l.type === "tool_call").length,
          mcp_servers: mcpManager.getConnectedServers(),
        },
        tokens_used: totalTokens,
      })
      .eq("id", runId);
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    await supabaseAdmin
      .from("agent_runs")
      .update({
        status: "failed",
        completed_at: new Date().toISOString(),
        error,
        output_details: { logs },
      })
      .eq("id", runId);
  } finally {
    await executor?.cleanup();
  }
}

// Claude tool_use execution loop
async function executeWithClaude(
  apiKey: string,
  agent: AgentConfig,
  context: string,
  tools: ToolDefinition[],
  executor: UnifiedToolExecutor,
  logs: ExecutionLog[],
  addTokens: (n: number) => void,
): Promise<void> {
  const client = new Anthropic({ apiKey });

  const claudeTools: Anthropic.Tool[] = tools.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: {
      type: "object" as const,
      properties: Object.fromEntries(
        Object.entries(t.parameters).map(([k, v]) => [
          k,
          { type: v.type, description: v.description },
        ]),
      ),
      required: Object.entries(t.parameters)
        .filter(([_, v]) => v.required)
        .map(([k]) => k),
    },
  }));

  const systemPrompt = `You are SHOGUN Agent "${agent.name}".
Your instructions: ${agent.instructions}

You have access to the user's Work Memory and real tools.
Use the tools to take action — don't just describe what to do, actually do it.
After completing actions, provide a summary of what you accomplished.`;

  let messages: Anthropic.MessageParam[] = [
    {
      role: "user",
      content: `Here is my recent Work Memory:\n\n${context}\n\nNow execute your instructions using the available tools.`,
    },
  ];

  for (let step = 0; step < 10; step++) {
    const response = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4096,
      system: systemPrompt,
      tools: claudeTools,
      messages,
    });

    addTokens(
      (response.usage.input_tokens || 0) + (response.usage.output_tokens || 0),
    );

    const assistantContent: Anthropic.ContentBlock[] = [];
    const toolResults: Anthropic.ToolResultBlockParam[] = [];

    for (const block of response.content) {
      assistantContent.push(block);

      if (block.type === "text") {
        logs.push({ step, type: "thinking", content: block.text });
      } else if (block.type === "tool_use") {
        logs.push({
          step,
          type: "tool_call",
          content: `Calling ${block.name}`,
          tool: block.name,
          params: block.input as Record<string, unknown>,
        });

        const result = await executor.execute(
          block.name,
          block.input as Record<string, unknown>,
        );

        logs.push({
          step,
          type: "tool_result",
          content: result.success
            ? JSON.stringify(result.data).slice(0, 500)
            : `Error: ${result.error}`,
          result,
        });

        toolResults.push({
          type: "tool_result",
          tool_use_id: block.id,
          content: JSON.stringify(
            result.success ? result.data : { error: result.error },
          ),
        });
      }
    }

    messages.push({ role: "assistant", content: assistantContent });

    if (response.stop_reason === "end_turn" || toolResults.length === 0) {
      const textBlocks = response.content.filter(
        (b): b is Anthropic.TextBlock => b.type === "text",
      );
      logs.push({
        step,
        type: "final",
        content: textBlocks.map((b) => b.text).join("\n") || "Agent completed.",
      });
      break;
    }

    messages.push({ role: "user", content: toolResults });
  }
}

// OpenAI function calling execution loop
async function executeWithOpenAI(
  apiKey: string,
  agent: AgentConfig,
  context: string,
  tools: ToolDefinition[],
  executor: UnifiedToolExecutor,
  logs: ExecutionLog[],
  addTokens: (n: number) => void,
): Promise<void> {
  const client = new OpenAI({ apiKey });

  const openaiTools: OpenAI.ChatCompletionTool[] = tools.map((t) => ({
    type: "function",
    function: {
      name: t.name,
      description: t.description,
      parameters: {
        type: "object",
        properties: Object.fromEntries(
          Object.entries(t.parameters).map(([k, v]) => [
            k,
            { type: v.type, description: v.description },
          ]),
        ),
        required: Object.entries(t.parameters)
          .filter(([_, v]) => v.required)
          .map(([k]) => k),
      },
    },
  }));

  let messages: OpenAI.ChatCompletionMessageParam[] = [
    {
      role: "system",
      content: `You are SHOGUN Agent "${agent.name}".
Instructions: ${agent.instructions}
Use the tools to take real action. After completing, summarize what you did.`,
    },
    {
      role: "user",
      content: `Work Memory:\n\n${context}\n\nExecute your instructions.`,
    },
  ];

  for (let step = 0; step < 10; step++) {
    const response = await client.chat.completions.create({
      model: "gpt-4o",
      messages,
      tools: openaiTools,
      max_tokens: 4096,
    });

    addTokens(response.usage?.total_tokens || 0);
    const choice = response.choices[0];

    if (choice.message.content) {
      logs.push({ step, type: "thinking", content: choice.message.content });
    }

    if (!choice.message.tool_calls?.length) {
      logs.push({
        step,
        type: "final",
        content: choice.message.content || "Agent completed.",
      });
      break;
    }

    messages.push(choice.message);

    for (const call of choice.message.tool_calls) {
      if (call.type !== "function") continue;
      const fn = call.function;
      const params = JSON.parse(fn.arguments);
      logs.push({
        step,
        type: "tool_call",
        content: `Calling ${fn.name}`,
        tool: fn.name,
        params,
      });

      const result = await executor.execute(fn.name, params);

      logs.push({
        step,
        type: "tool_result",
        content: result.success
          ? JSON.stringify(result.data).slice(0, 500)
          : `Error: ${result.error}`,
        result,
      });

      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: JSON.stringify(
          result.success ? result.data : { error: result.error },
        ),
      });
    }
  }
}
