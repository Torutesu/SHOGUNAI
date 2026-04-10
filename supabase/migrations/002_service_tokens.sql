-- Service OAuth tokens for agent tool execution
CREATE TABLE IF NOT EXISTS service_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    service TEXT NOT NULL,            -- gmail, calendar, slack
    access_token TEXT NOT NULL,
    refresh_token TEXT,
    expires_at BIGINT,
    scopes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, service)
);

ALTER TABLE service_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own service_tokens" ON service_tokens FOR ALL USING (auth.uid() = user_id);
