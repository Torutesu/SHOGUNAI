-- Routines table
CREATE TABLE IF NOT EXISTS routines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  schedule TEXT NOT NULL, -- cron expression
  is_preset BOOLEAN DEFAULT false,
  preset_key TEXT, -- e.g., 'morning_briefing', 'eod_digest'
  enabled BOOLEAN DEFAULT true,
  last_run_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Knowledge graph nodes
CREATE TABLE IF NOT EXISTS knowledge_nodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('person', 'organization', 'project', 'task', 'document')),
  name TEXT NOT NULL,
  metadata JSONB DEFAULT '{}',
  mention_count INTEGER DEFAULT 1,
  first_seen_at TIMESTAMPTZ DEFAULT now(),
  last_seen_at TIMESTAMPTZ DEFAULT now()
);

-- Knowledge graph edges
CREATE TABLE IF NOT EXISTS knowledge_edges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) NOT NULL,
  source_id UUID REFERENCES knowledge_nodes(id) ON DELETE CASCADE,
  target_id UUID REFERENCES knowledge_nodes(id) ON DELETE CASCADE,
  relation TEXT NOT NULL, -- e.g., 'works_on', 'mentioned_with', 'reports_to'
  weight REAL DEFAULT 1.0,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Focus sessions
CREATE TABLE IF NOT EXISTS focus_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) NOT NULL,
  task_name TEXT NOT NULL,
  context_note TEXT,
  started_at TIMESTAMPTZ DEFAULT now(),
  completed_at TIMESTAMPTZ,
  duration_seconds INTEGER
);

-- Indexes
CREATE INDEX idx_routines_user ON routines(user_id);
CREATE INDEX idx_knowledge_nodes_user_type ON knowledge_nodes(user_id, type);
CREATE INDEX idx_knowledge_edges_user ON knowledge_edges(user_id);
CREATE INDEX idx_focus_sessions_user ON focus_sessions(user_id);

-- RLS
ALTER TABLE routines ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_edges ENABLE ROW LEVEL SECURITY;
ALTER TABLE focus_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY routines_user ON routines FOR ALL USING (auth.uid() = user_id);
CREATE POLICY knowledge_nodes_user ON knowledge_nodes FOR ALL USING (auth.uid() = user_id);
CREATE POLICY knowledge_edges_user ON knowledge_edges FOR ALL USING (auth.uid() = user_id);
CREATE POLICY focus_sessions_user ON focus_sessions FOR ALL USING (auth.uid() = user_id);
