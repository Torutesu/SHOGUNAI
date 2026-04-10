import type { ToolProvider, ToolDefinition, ToolResult, ServiceToken } from "./types.js";

// Gmail API via Google REST API
const GMAIL_API = "https://gmail.googleapis.com/gmail/v1/users/me";

export class GmailTool implements ToolProvider {
  name = "gmail";
  private token: ServiceToken;

  constructor(token: ServiceToken) {
    this.token = token;
  }

  getTools(): ToolDefinition[] {
    return [
      {
        name: "gmail.list_messages",
        description: "List recent email messages",
        parameters: {
          query: {
            type: "string",
            description: "Gmail search query (e.g., 'is:unread', 'from:boss@company.com')",
          },
          max_results: {
            type: "number",
            description: "Max messages to return (default 10)",
          },
        },
      },
      {
        name: "gmail.read_message",
        description: "Read the full content of a specific email",
        parameters: {
          message_id: {
            type: "string",
            description: "The message ID to read",
            required: true,
          },
        },
      },
      {
        name: "gmail.send_email",
        description: "Send an email",
        parameters: {
          to: { type: "string", description: "Recipient email", required: true },
          subject: { type: "string", description: "Email subject", required: true },
          body: { type: "string", description: "Email body (plain text)", required: true },
        },
      },
      {
        name: "gmail.add_label",
        description: "Add a label to a message",
        parameters: {
          message_id: { type: "string", description: "Message ID", required: true },
          label: { type: "string", description: "Label name", required: true },
        },
      },
    ];
  }

  async execute(action: string, params: Record<string, unknown>): Promise<ToolResult> {
    try {
      switch (action) {
        case "list_messages":
          return await this.listMessages(
            (params.query as string) || "is:unread",
            (params.max_results as number) || 10,
          );
        case "read_message":
          return await this.readMessage(params.message_id as string);
        case "send_email":
          return await this.sendEmail(
            params.to as string,
            params.subject as string,
            params.body as string,
          );
        case "add_label":
          return await this.addLabel(
            params.message_id as string,
            params.label as string,
          );
        default:
          return { success: false, error: `Unknown action: ${action}` };
      }
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : String(e) };
    }
  }

  private async apiCall(path: string, options?: RequestInit): Promise<Response> {
    return fetch(`${GMAIL_API}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${this.token.access_token}`,
        "Content-Type": "application/json",
        ...options?.headers,
      },
    });
  }

  private async listMessages(query: string, maxResults: number): Promise<ToolResult> {
    const resp = await this.apiCall(
      `/messages?q=${encodeURIComponent(query)}&maxResults=${maxResults}`,
    );
    if (!resp.ok)
      return { success: false, error: `Gmail API error: ${resp.status}` };

    const data = await resp.json();
    const messages = data.messages || [];

    // Fetch snippet for each message
    const details = await Promise.all(
      messages.slice(0, maxResults).map(async (m: { id: string }) => {
        const detail = await this.apiCall(`/messages/${m.id}?format=metadata`);
        const d = await detail.json();
        const headers = d.payload?.headers || [];
        return {
          id: m.id,
          subject:
            headers.find((h: { name: string }) => h.name === "Subject")?.value || "",
          from:
            headers.find((h: { name: string }) => h.name === "From")?.value || "",
          date:
            headers.find((h: { name: string }) => h.name === "Date")?.value || "",
          snippet: d.snippet || "",
        };
      }),
    );

    return { success: true, data: { messages: details, total: data.resultSizeEstimate } };
  }

  private async readMessage(messageId: string): Promise<ToolResult> {
    const resp = await this.apiCall(`/messages/${messageId}?format=full`);
    if (!resp.ok)
      return { success: false, error: `Gmail API error: ${resp.status}` };

    const data = await resp.json();
    const headers = data.payload?.headers || [];

    // Extract body
    let body = "";
    const extractBody = (part: Record<string, unknown>): string => {
      if (part.body && (part.body as Record<string, unknown>).data) {
        return Buffer.from(
          (part.body as Record<string, string>).data,
          "base64url",
        ).toString("utf-8");
      }
      if (part.parts) {
        for (const p of part.parts as Record<string, unknown>[]) {
          const text = extractBody(p);
          if (text) return text;
        }
      }
      return "";
    };
    body = extractBody(data.payload);

    return {
      success: true,
      data: {
        id: messageId,
        subject:
          headers.find((h: { name: string }) => h.name === "Subject")?.value || "",
        from:
          headers.find((h: { name: string }) => h.name === "From")?.value || "",
        to:
          headers.find((h: { name: string }) => h.name === "To")?.value || "",
        date:
          headers.find((h: { name: string }) => h.name === "Date")?.value || "",
        body,
        labels: data.labelIds,
      },
    };
  }

  private async sendEmail(
    to: string,
    subject: string,
    body: string,
  ): Promise<ToolResult> {
    const raw = Buffer.from(
      `To: ${to}\r\nSubject: ${subject}\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${body}`,
    )
      .toString("base64url");

    const resp = await this.apiCall("/messages/send", {
      method: "POST",
      body: JSON.stringify({ raw }),
    });

    if (!resp.ok)
      return { success: false, error: `Send failed: ${resp.status}` };

    const data = await resp.json();
    return { success: true, data: { message_id: data.id } };
  }

  private async addLabel(messageId: string, label: string): Promise<ToolResult> {
    // First find or create label
    const labelsResp = await this.apiCall("/labels");
    const labelsData = await labelsResp.json();
    let labelId = (labelsData.labels || []).find(
      (l: { name: string }) => l.name.toLowerCase() === label.toLowerCase(),
    )?.id;

    if (!labelId) {
      const createResp = await this.apiCall("/labels", {
        method: "POST",
        body: JSON.stringify({ name: label }),
      });
      const created = await createResp.json();
      labelId = created.id;
    }

    const resp = await this.apiCall(`/messages/${messageId}/modify`, {
      method: "POST",
      body: JSON.stringify({ addLabelIds: [labelId] }),
    });

    if (!resp.ok)
      return { success: false, error: `Label failed: ${resp.status}` };

    return { success: true, data: { labeled: true } };
  }
}
