import type { ToolProvider, ToolDefinition, ToolResult, ServiceToken } from "./types.js";

const CALENDAR_API = "https://www.googleapis.com/calendar/v3";

export class CalendarTool implements ToolProvider {
  name = "calendar";
  private token: ServiceToken;

  constructor(token: ServiceToken) {
    this.token = token;
  }

  getTools(): ToolDefinition[] {
    return [
      {
        name: "calendar.list_events",
        description: "List upcoming calendar events",
        parameters: {
          days: {
            type: "number",
            description: "Number of days ahead to look (default 7)",
          },
          max_results: {
            type: "number",
            description: "Max events to return (default 20)",
          },
        },
      },
      {
        name: "calendar.create_event",
        description: "Create a new calendar event",
        parameters: {
          summary: { type: "string", description: "Event title", required: true },
          start: { type: "string", description: "Start time (ISO 8601)", required: true },
          end: { type: "string", description: "End time (ISO 8601)", required: true },
          description: { type: "string", description: "Event description" },
          attendees: { type: "string", description: "Comma-separated email addresses" },
        },
      },
      {
        name: "calendar.get_free_busy",
        description: "Check free/busy status for a time range",
        parameters: {
          start: { type: "string", description: "Start time (ISO 8601)", required: true },
          end: { type: "string", description: "End time (ISO 8601)", required: true },
        },
      },
    ];
  }

  async execute(action: string, params: Record<string, unknown>): Promise<ToolResult> {
    try {
      switch (action) {
        case "list_events":
          return await this.listEvents(
            (params.days as number) || 7,
            (params.max_results as number) || 20,
          );
        case "create_event":
          return await this.createEvent(params);
        case "get_free_busy":
          return await this.getFreeBusy(
            params.start as string,
            params.end as string,
          );
        default:
          return { success: false, error: `Unknown action: ${action}` };
      }
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : String(e) };
    }
  }

  private async apiCall(path: string, options?: RequestInit): Promise<Response> {
    return fetch(`${CALENDAR_API}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${this.token.access_token}`,
        "Content-Type": "application/json",
        ...options?.headers,
      },
    });
  }

  private async listEvents(days: number, maxResults: number): Promise<ToolResult> {
    const now = new Date();
    const future = new Date(now.getTime() + days * 86400000);

    const resp = await this.apiCall(
      `/calendars/primary/events?timeMin=${now.toISOString()}&timeMax=${future.toISOString()}&maxResults=${maxResults}&singleEvents=true&orderBy=startTime`,
    );
    if (!resp.ok)
      return { success: false, error: `Calendar API error: ${resp.status}` };

    const data = await resp.json();
    const events = (data.items || []).map(
      (e: Record<string, unknown>) => ({
        id: e.id,
        summary: e.summary,
        start: (e.start as Record<string, string>)?.dateTime || (e.start as Record<string, string>)?.date,
        end: (e.end as Record<string, string>)?.dateTime || (e.end as Record<string, string>)?.date,
        location: e.location,
        attendees: ((e.attendees as Array<Record<string, string>>) || []).map((a) => a.email),
      }),
    );

    return { success: true, data: { events, total: events.length } };
  }

  private async createEvent(params: Record<string, unknown>): Promise<ToolResult> {
    const attendees = params.attendees
      ? (params.attendees as string).split(",").map((e) => ({ email: e.trim() }))
      : [];

    const event = {
      summary: params.summary,
      description: params.description || "",
      start: { dateTime: params.start },
      end: { dateTime: params.end },
      attendees,
    };

    const resp = await this.apiCall("/calendars/primary/events", {
      method: "POST",
      body: JSON.stringify(event),
    });
    if (!resp.ok)
      return { success: false, error: `Create failed: ${resp.status}` };

    const data = await resp.json();
    return {
      success: true,
      data: { event_id: data.id, link: data.htmlLink },
    };
  }

  private async getFreeBusy(start: string, end: string): Promise<ToolResult> {
    const resp = await this.apiCall("/freeBusy", {
      method: "POST",
      body: JSON.stringify({
        timeMin: start,
        timeMax: end,
        items: [{ id: "primary" }],
      }),
    });
    if (!resp.ok)
      return { success: false, error: `FreeBusy error: ${resp.status}` };

    const data = await resp.json();
    const busy =
      data.calendars?.primary?.busy || [];

    return { success: true, data: { busy } };
  }
}
