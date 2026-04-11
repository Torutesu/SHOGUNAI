import { useI18n } from "../i18n";
import { useState, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";

interface DailyBriefingProps {
  open: boolean;
  onClose: () => void;
}

interface DigestData {
  summary: string;
  highlights: string[];
  meetings: { title: string; time: string; note: string }[];
  tasks: { label: string; done: boolean }[];
  emails: { sender: string; subject: string; snippet: string }[];
  agent_activity: string[];
}

const PLACEHOLDER_MEETINGS = [
  { title: "Product Sync", time: "10:00 AM - 10:30 AM", note: "Review Q2 roadmap priorities and discuss the new onboarding flow redesign timeline." },
  { title: "1:1 with Tanaka-san", time: "2:00 PM - 2:30 PM", note: "Follow up on last week's sprint retro action items and team hiring plan." },
  { title: "Design Review", time: "4:00 PM - 4:45 PM", note: "Review new dashboard mockups. Prepare feedback on the data visualization components." },
];

const PLACEHOLDER_TASKS = [
  { label: "Finalize API spec for agent pipeline", done: false },
  { label: "Reply to investor update email", done: false },
  { label: "Update onboarding copy for v2 launch", done: true },
  { label: "Review PR #247 - auth flow refactor", done: false },
];

const PLACEHOLDER_EMAILS = [
  { sender: "Yamamoto Kenji", subject: "Re: Partnership proposal", snippet: "Thanks for the call yesterday. I've attached the revised terms based on our discussion. Let me know if you'd like to schedule a follow-up." },
  { sender: "Sarah Chen", subject: "Q2 budget approval needed", snippet: "Hi, the finance team needs your sign-off on the Q2 marketing budget by EOD tomorrow. I've highlighted the key changes from Q1." },
];

export default function DailyBriefing({ open, onClose }: DailyBriefingProps) {
  const { t, locale } = useI18n();
  const [digest, setDigest] = useState<DigestData | null>(null);
  const [digestLoading, setDigestLoading] = useState(false);
  const [digestError, setDigestError] = useState(false);

  // Use real data if available, otherwise placeholders
  const meetings = digest?.meetings?.length ? digest.meetings : PLACEHOLDER_MEETINGS;
  const tasks = digest?.tasks?.length ? digest.tasks : PLACEHOLDER_TASKS;
  const emails = digest?.emails?.length ? digest.emails : PLACEHOLDER_EMAILS;

  const [checkedTasks, setCheckedTasks] = useState<Set<number>>(
    new Set(tasks.map((task, i) => (task.done ? i : -1)).filter((i) => i >= 0))
  );

  // Fetch digest from API
  const fetchDigest = useCallback(async () => {
    const apiUrl = import.meta.env.VITE_API_URL;
    if (!apiUrl) return;

    setDigestLoading(true);
    setDigestError(false);
    try {
      const token = await invoke<string>("get_access_token").catch(() => "");
      if (!token) return;

      const resp = await fetch(`${apiUrl}/digest/today`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) throw new Error(`Digest API error: ${resp.status}`);

      const data = await resp.json();
      if (data.digest) {
        setDigest({
          summary: data.digest.summary ?? "",
          highlights: data.digest.highlights ?? [],
          meetings: data.digest.meetings_today ?? [],
          tasks: data.digest.action_items?.map((item: string) => ({ label: item, done: false })) ?? [],
          emails: data.digest.priority_emails ?? [],
          agent_activity: data.digest.agent_activity ?? [],
        });
      }
    } catch (e) {
      console.error("Digest fetch failed, using placeholders:", e);
      setDigestError(true);
    } finally {
      setDigestLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) fetchDigest();
  }, [open, fetchDigest]);

  // Reset checked tasks when digest data changes (tasks is derived from digest)
  useEffect(() => {
    const currentTasks = digest?.tasks?.length ? digest.tasks : PLACEHOLDER_TASKS;
    setCheckedTasks(new Set(currentTasks.map((task, i) => (task.done ? i : -1)).filter((i) => i >= 0)));
  }, [digest]);

  if (!open) return null;

  const dateStr = new Date().toLocaleDateString(locale === "ja" ? "ja-JP" : "en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  const toggleTask = (index: number) => {
    setCheckedTasks((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const sectionLabel: React.CSSProperties = {
    fontSize: "var(--size-xs)",
    color: "var(--text-disabled)",
    letterSpacing: "0.08em",
    fontWeight: 600,
    marginBottom: "var(--space-sm)",
  };

  const cardStyle: React.CSSProperties = {
    background: "var(--bg-surface)",
    borderRadius: "var(--radius-md)",
    padding: "var(--space-md)",
    marginBottom: "var(--space-sm)",
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(10,10,10,0.98)",
        zIndex: 50,
        overflow: "auto",
        fontFamily: "var(--font-sans)",
      }}
    >
      {/* Close button */}
      <button
        onClick={onClose}
        style={{
          position: "fixed",
          top: 24,
          right: 24,
          background: "transparent",
          border: "none",
          color: "var(--text-disabled)",
          fontSize: "var(--size-md)",
          cursor: "pointer",
          lineHeight: 1,
          padding: 8,
          zIndex: 51,
          transition: "color var(--transition-fast)",
        }}
        onMouseEnter={(e) => (e.currentTarget.style.color = "var(--text-primary)")}
        onMouseLeave={(e) => (e.currentTarget.style.color = "var(--text-disabled)")}
      >
        ×
      </button>

      {/* Center content */}
      <div
        style={{
          maxWidth: 680,
          margin: "0 auto",
          paddingTop: "var(--space-2xl)",
          paddingLeft: "var(--space-md)",
          paddingRight: "var(--space-md)",
          paddingBottom: "var(--space-2xl)",
        }}
      >
        {/* Date */}
        <div
          className="animate-fadeIn"
          style={{
            fontSize: "var(--size-xl)",
            color: "var(--text-gold)",
            fontWeight: 600,
            lineHeight: 1.3,
          }}
        >
          {dateStr}
        </div>

        {/* Greeting */}
        <div
          style={{
            fontSize: "var(--size-base)",
            color: "var(--text-secondary)",
            marginBottom: 32,
            marginTop: 4,
          }}
        >
          {t("briefing.greeting")}
        </div>

        {/* Loading state */}
        {digestLoading && (
          <div
            className="shimmer"
            style={{
              height: 60,
              borderRadius: "var(--radius-md)",
              marginBottom: "var(--space-lg)",
            }}
          />
        )}

        {/* Summary from digest API */}
        {digest?.summary && (
          <div
            className="animate-stagger"
            style={{
              marginBottom: "var(--space-lg)",
              padding: "var(--space-md)",
              background: "var(--gold-glow)",
              border: "1px solid var(--gold-dim)",
              borderRadius: "var(--radius-md)",
              fontSize: "var(--size-sm)",
              color: "var(--text-primary)",
              lineHeight: 1.6,
            }}
          >
            {digest.summary}
          </div>
        )}

        {/* Placeholder indicator */}
        {digestError && !digest && (
          <div
            style={{
              marginBottom: "var(--space-md)",
              fontSize: "var(--size-xs)",
              color: "var(--text-disabled)",
              textAlign: "center",
            }}
          >
            Showing preview data. Connect your accounts for real briefings.
          </div>
        )}

        {/* Section 1: Today's Meetings */}
        <div className="animate-stagger stagger-1" style={{ marginBottom: "var(--space-lg)" }}>
          <div style={sectionLabel}>{t("briefing.meetings")}</div>
          {meetings.map((meeting, i) => (
            <div key={i} style={cardStyle}>
              <div
                style={{
                  fontSize: "var(--size-sm)",
                  fontWeight: 600,
                  color: "var(--text-primary)",
                }}
              >
                {meeting.title}
              </div>
              <div
                style={{
                  fontSize: "var(--size-xs)",
                  color: "var(--text-secondary)",
                  marginTop: 2,
                }}
              >
                {meeting.time}
              </div>
              <div
                style={{
                  fontSize: "var(--size-sm)",
                  color: "var(--text-secondary)",
                  marginTop: 6,
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                  lineHeight: 1.5,
                }}
              >
                {meeting.note}
              </div>
            </div>
          ))}
        </div>

        {/* Section 2: Leftover Tasks */}
        <div className="animate-stagger stagger-2" style={{ marginBottom: "var(--space-lg)" }}>
          <div style={sectionLabel}>{t("briefing.leftover")}</div>
          {tasks.map((task, i) => {
            const checked = checkedTasks.has(i);
            return (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "8px 0",
                  cursor: "pointer",
                }}
                onClick={() => toggleTask(i)}
              >
                <div
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: "var(--radius-sm)",
                    border: `1px solid ${checked ? "var(--gold-dim)" : "var(--border)"}`,
                    background: checked ? "var(--gold-dim)" : "transparent",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    fontSize: 12,
                    color: checked ? "var(--text-primary)" : "transparent",
                  }}
                >
                  {checked ? "✓" : ""}
                </div>
                <span
                  style={{
                    fontSize: "var(--size-sm)",
                    color: checked ? "var(--text-disabled)" : "var(--text-primary)",
                    textDecoration: checked ? "line-through" : "none",
                    lineHeight: 1.4,
                  }}
                >
                  {task.label}
                </span>
              </div>
            );
          })}
        </div>

        {/* Section 3: Priority Replies */}
        <div className="animate-stagger stagger-3" style={{ marginBottom: "var(--space-lg)" }}>
          <div style={sectionLabel}>{t("briefing.priority_replies")}</div>
          {emails.map((email, i) => (
            <div
              key={i}
              style={{
                ...cardStyle,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: 16,
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: "var(--size-sm)",
                    fontWeight: 600,
                    color: "var(--text-primary)",
                  }}
                >
                  {email.sender}
                </div>
                <div
                  style={{
                    fontSize: "var(--size-sm)",
                    color: "var(--text-primary)",
                    marginTop: 2,
                  }}
                >
                  {email.subject}
                </div>
                <div
                  style={{
                    fontSize: "var(--size-sm)",
                    color: "var(--text-secondary)",
                    marginTop: 4,
                    display: "-webkit-box",
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                    lineHeight: 1.5,
                  }}
                >
                  {email.snippet}
                </div>
              </div>
              <button
                style={{
                  flexShrink: 0,
                  background: "transparent",
                  border: "1px solid var(--gold-dim)",
                  borderRadius: "var(--radius-md)",
                  color: "var(--text-gold)",
                  fontSize: "var(--size-xs)",
                  padding: "6px 12px",
                  cursor: "pointer",
                  fontFamily: "var(--font-sans)",
                  whiteSpace: "nowrap",
                }}
              >
                {t("briefing.write_reply")}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
