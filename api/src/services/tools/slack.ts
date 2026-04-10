import type { ToolProvider, ToolDefinition, ToolResult, ServiceToken } from "./types.js";

const SLACK_API = "https://slack.com/api";

export class SlackTool implements ToolProvider {
  name = "slack";
  private token: ServiceToken;

  constructor(token: ServiceToken) {
    this.token = token;
  }

  getTools(): ToolDefinition[] {
    return [
      {
        name: "slack.list_channels",
        description: "List Slack channels the bot has access to",
        parameters: {
          limit: { type: "number", description: "Max channels (default 20)" },
        },
      },
      {
        name: "slack.read_messages",
        description: "Read recent messages from a channel",
        parameters: {
          channel: { type: "string", description: "Channel ID or name", required: true },
          limit: { type: "number", description: "Max messages (default 20)" },
        },
      },
      {
        name: "slack.send_message",
        description: "Send a message to a Slack channel or user",
        parameters: {
          channel: { type: "string", description: "Channel ID or user ID", required: true },
          text: { type: "string", description: "Message text", required: true },
        },
      },
      {
        name: "slack.search_messages",
        description: "Search for messages across Slack",
        parameters: {
          query: { type: "string", description: "Search query", required: true },
          count: { type: "number", description: "Max results (default 10)" },
        },
      },
    ];
  }

  async execute(action: string, params: Record<string, unknown>): Promise<ToolResult> {
    try {
      switch (action) {
        case "list_channels":
          return await this.listChannels((params.limit as number) || 20);
        case "read_messages":
          return await this.readMessages(
            params.channel as string,
            (params.limit as number) || 20,
          );
        case "send_message":
          return await this.sendMessage(
            params.channel as string,
            params.text as string,
          );
        case "search_messages":
          return await this.searchMessages(
            params.query as string,
            (params.count as number) || 10,
          );
        default:
          return { success: false, error: `Unknown action: ${action}` };
      }
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : String(e) };
    }
  }

  private async apiCall(
    method: string,
    body?: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const resp = await fetch(`${SLACK_API}/${method}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.token.access_token}`,
        "Content-Type": "application/json; charset=utf-8",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return resp.json();
  }

  private async listChannels(limit: number): Promise<ToolResult> {
    const data = await this.apiCall("conversations.list", {
      limit,
      types: "public_channel,private_channel",
    });
    if (!data.ok) return { success: false, error: String(data.error) };

    const channels = ((data.channels as Array<Record<string, unknown>>) || []).map((c) => ({
      id: c.id,
      name: c.name,
      topic: (c.topic as Record<string, string>)?.value || "",
      member_count: c.num_members,
    }));

    return { success: true, data: { channels } };
  }

  private async readMessages(channel: string, limit: number): Promise<ToolResult> {
    const data = await this.apiCall("conversations.history", { channel, limit });
    if (!data.ok) return { success: false, error: String(data.error) };

    const messages = ((data.messages as Array<Record<string, unknown>>) || []).map((m) => ({
      user: m.user,
      text: m.text,
      ts: m.ts,
      type: m.type,
    }));

    return { success: true, data: { messages } };
  }

  private async sendMessage(channel: string, text: string): Promise<ToolResult> {
    const data = await this.apiCall("chat.postMessage", { channel, text });
    if (!data.ok) return { success: false, error: String(data.error) };

    return {
      success: true,
      data: { ts: data.ts, channel: data.channel },
    };
  }

  private async searchMessages(query: string, count: number): Promise<ToolResult> {
    const data = await this.apiCall("search.messages", { query, count });
    if (!data.ok) return { success: false, error: String(data.error) };

    const matches =
      ((data.messages as Record<string, unknown>)?.matches as Array<Record<string, unknown>>) || [];
    const results = matches.map((m) => ({
      text: m.text,
      channel: (m.channel as Record<string, string>)?.name,
      user: m.username,
      ts: m.ts,
      permalink: m.permalink,
    }));

    return { success: true, data: { results, total: (data.messages as Record<string, unknown>)?.total } };
  }
}
