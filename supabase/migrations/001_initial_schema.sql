-- SHOGUN Cloud Schema
-- pgvector extension for semantic search
CREATE EXTENSION IF NOT EXISTS vector;

-- Users table (extends Supabase Auth)
CREATE TABLE IF NOT EXISTS profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    display_name TEXT,
    subscription_status TEXT NOT NULL DEFAULT 'trial',  -- trial, active, cancelled, expired
    subscription_plan TEXT,                              -- monthly, annual
    trial_ends_at TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '7 days'),
    stripe_customer_id TEXT,
    stripe_subscription_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- API keys stored encrypted (BYOK)
CREATE TABLE IF NOT EXISTS api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    provider TEXT NOT NULL,             -- anthropic, openai, google
    encrypted_key TEXT NOT NULL,         -- AES-256 encrypted
    enabled BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, provider)
);

-- Synced captures from desktop
CREATE TABLE IF NOT EXISTS captures (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    local_id BIGINT NOT NULL,           -- ID from local SQLite
    app_name TEXT NOT NULL,
    window_title TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL,
    captured_at TIMESTAMPTZ NOT NULL,
    synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    embedding vector(1536),              -- text-embedding-3-small
    UNIQUE(user_id, local_id)
);

-- Indexes for captures
CREATE INDEX idx_captures_user_time ON captures(user_id, captured_at DESC);
CREATE INDEX idx_captures_user_app ON captures(user_id, app_name);
CREATE INDEX idx_captures_embedding ON captures USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

-- Agent definitions
CREATE TABLE IF NOT EXISTS agents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    instructions TEXT NOT NULL,          -- Natural language instructions
    schedule TEXT,                       -- Cron expression (e.g., '0 6 * * *')
    tools JSONB NOT NULL DEFAULT '[]',   -- Enabled tools: ["gmail", "calendar", "slack"]
    enabled BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Agent execution log
CREATE TABLE IF NOT EXISTS agent_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agent_id UUID NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending',  -- pending, running, completed, failed
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    input_context TEXT,                  -- Context fed to agent
    output_summary TEXT,                 -- What the agent did
    output_details JSONB,               -- Structured output
    tokens_used INTEGER DEFAULT 0,
    error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_agent_runs_user ON agent_runs(user_id, created_at DESC);
CREATE INDEX idx_agent_runs_agent ON agent_runs(agent_id, created_at DESC);

-- Morning digest
CREATE TABLE IF NOT EXISTS digests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    summary TEXT NOT NULL,
    highlights JSONB,                    -- Key events, decisions, actions
    agent_activity JSONB,                -- What agents did overnight
    share_token TEXT UNIQUE,             -- For shareable public link
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, date)
);

-- Sync tracking (what has been synced from each device)
CREATE TABLE IF NOT EXISTS sync_cursors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    device_id TEXT NOT NULL,
    last_synced_local_id BIGINT NOT NULL DEFAULT 0,
    last_synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, device_id)
);

-- RLS policies
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE captures ENABLE ROW LEVEL SECURITY;
ALTER TABLE agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE digests ENABLE ROW LEVEL SECURITY;
ALTER TABLE sync_cursors ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own profile" ON profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON profiles FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can manage own api_keys" ON api_keys FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users can manage own captures" ON captures FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users can manage own agents" ON agents FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users can read own agent_runs" ON agent_runs FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can manage own digests" ON digests FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users can manage own sync_cursors" ON sync_cursors FOR ALL USING (auth.uid() = user_id);

-- Function: auto-create profile on signup
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO profiles (id, email)
    VALUES (NEW.id, NEW.email);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION handle_new_user();

-- Function: semantic search
CREATE OR REPLACE FUNCTION search_captures_semantic(
    p_user_id UUID,
    p_embedding vector(1536),
    p_limit INTEGER DEFAULT 20,
    p_threshold FLOAT DEFAULT 0.7
)
RETURNS TABLE (
    id BIGINT,
    app_name TEXT,
    window_title TEXT,
    content TEXT,
    captured_at TIMESTAMPTZ,
    similarity FLOAT
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        c.id,
        c.app_name,
        c.window_title,
        c.content,
        c.captured_at,
        1 - (c.embedding <=> p_embedding) AS similarity
    FROM captures c
    WHERE c.user_id = p_user_id
      AND c.embedding IS NOT NULL
      AND 1 - (c.embedding <=> p_embedding) > p_threshold
    ORDER BY c.embedding <=> p_embedding
    LIMIT p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
