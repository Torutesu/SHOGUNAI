import { Hono } from "hono";
import { supabaseAdmin } from "../lib/supabase.js";
import { MCPClientManager } from "../services/mcp-client.js";
import type { AppVariables } from "../lib/types.js";

const mcp = new Hono<{ Variables: AppVariables }>();

// GET /mcp/servers — List user's MCP server configs
mcp.get("/servers", async (c) => {
  const user = c.get("user");

  const { data, error } = await supabaseAdmin
    .from("mcp_servers")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at");

  if (error) return c.json({ error: error.message }, 500);
  return c.json({ servers: data });
});

// POST /mcp/servers — Add a new MCP server
mcp.post("/servers", async (c) => {
  const user = c.get("user");
  const body = await c.req.json<{
    server_id: string;
    name: string;
    transport: "stdio" | "sse";
    command?: string;
    args?: string[];
    env?: Record<string, string>;
    url?: string;
  }>();

  const { data, error } = await supabaseAdmin
    .from("mcp_servers")
    .upsert(
      {
        user_id: user.id,
        server_id: body.server_id,
        name: body.name,
        transport: body.transport,
        command: body.command,
        args: body.args || [],
        env: body.env || {},
        url: body.url,
      },
      { onConflict: "user_id,server_id" },
    )
    .select()
    .single();

  if (error) return c.json({ error: error.message }, 500);
  return c.json({ server: data }, 201);
});

// DELETE /mcp/servers/:id — Remove an MCP server
mcp.delete("/servers/:id", async (c) => {
  const user = c.get("user");
  const serverId = c.req.param("id");

  const { error } = await supabaseAdmin
    .from("mcp_servers")
    .delete()
    .eq("server_id", serverId)
    .eq("user_id", user.id);

  if (error) return c.json({ error: error.message }, 500);
  return c.json({ deleted: true });
});

// POST /mcp/servers/:id/test — Test connection to an MCP server
mcp.post("/servers/:id/test", async (c) => {
  const user = c.get("user");
  const serverId = c.req.param("id");

  const { data: config } = await supabaseAdmin
    .from("mcp_servers")
    .select("*")
    .eq("server_id", serverId)
    .eq("user_id", user.id)
    .single();

  if (!config) return c.json({ error: "Server not found" }, 404);

  const manager = new MCPClientManager();
  try {
    await manager.connect({
      id: config.server_id,
      name: config.name,
      transport: config.transport,
      command: config.command,
      args: config.args,
      env: config.env,
      url: config.url,
    });

    const tools = manager.getAllTools();
    await manager.disconnectAll();

    return c.json({
      success: true,
      tools: tools.map((t) => ({ name: t.name, description: t.description })),
    });
  } catch (e) {
    await manager.disconnectAll();
    return c.json({
      success: false,
      error: e instanceof Error ? e.message : String(e),
    });
  }
});

export default mcp;
