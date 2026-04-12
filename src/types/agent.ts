export type ApprovalLevel = "L1" | "L2" | "L3";

export interface AgentAction {
  id: number;
  agent_name: string;
  level: ApprovalLevel;
  action_type: string;
  title: string;
  preview: string;
  payload: string;
  status: "pending" | "approved" | "dismissed" | "executed" | "failed";
  result?: string;
  created_at: string;
  resolved_at?: string;
}

export interface NewAgentAction {
  agent_name: string;
  level: ApprovalLevel;
  action_type: string;
  title: string;
  preview?: string;
  payload?: string;
}

/** Maps action types to their approval level */
export const ACTION_LEVELS: Record<string, ApprovalLevel> = {
  // L1 — auto-execute, no user approval needed
  summarize: "L1",
  tag: "L1",
  extract_tasks: "L1",
  set_reminder: "L1",
  classify: "L1",

  // L2 — toast with 30s timeout
  draft_email: "L2",
  draft_slack: "L2",
  add_task: "L2",
  meeting_notes: "L2",
  suggest_calendar: "L2",

  // L3 — explicit modal confirmation required
  send_email: "L3",
  post_slack: "L3",
  create_calendar_event: "L3",
  delete_data: "L3",
};
