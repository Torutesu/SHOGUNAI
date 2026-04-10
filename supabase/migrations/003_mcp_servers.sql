-- MCP server configurations per user
CREATE TABLE IF NOT EXISTS mcp_servers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    server_id TEXT NOT NULL,            -- unique ID for routing (e.g., "gmail", "github")
    name TEXT NOT NULL,                 -- display name
    transport TEXT NOT NULL DEFAULT 'stdio',  -- stdio | sse
    command TEXT,                        -- for stdio: executable path
    args JSONB DEFAULT '[]',            -- for stdio: command arguments
    env JSONB DEFAULT '{}',             -- for stdio: environment variables
    url TEXT,                           -- for sse: server URL
    enabled BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, server_id)
);

ALTER TABLE mcp_servers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own mcp_servers" ON mcp_servers FOR ALL USING (auth.uid() = user_id);
