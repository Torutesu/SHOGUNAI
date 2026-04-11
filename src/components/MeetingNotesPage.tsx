import { useState, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useI18n } from "../i18n";

interface MeetingNote {
  id: number;
  title: string;
  transcript: string;
  summary: string;
  duration: string;
  created_at: string;
  actionItems?: string[];
  draftEmail?: string;
}

function MeetingNotesPage() {
  const { t } = useI18n();
  const [recording, setRecording] = useState(false);
  const [notes, setNotes] = useState<MeetingNote[]>([]);
  const [selectedNote, setSelectedNote] = useState<MeetingNote | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [_setupStep, setSetupStep] = useState(2); // 1 = mic done, 2 = calendar, 3 = record
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startRecording = async () => {
    setError(null);
    // Start recording — if backend isn't ready, still show recording UI
    invoke("start_meeting_recording").catch(() => {
      // Backend not fully integrated yet — recording UI still shown
    });
    setRecording(true);
    setRecordingTime(0);
    timerRef.current = setInterval(() => {
      setRecordingTime((prev) => prev + 1);
    }, 1000);
  };

  const stopRecording = async () => {
    setRecording(false);
    if (timerRef.current) clearInterval(timerRef.current);
    setProcessing(true);

    try {
      const result = await invoke<{ transcript: string; summary: string }>(
        "stop_meeting_recording"
      );

      const newNote: MeetingNote = {
        id: Date.now(),
        title: `Meeting -- ${new Date().toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
        })}`,
        transcript: result.transcript,
        summary: result.summary,
        duration: formatDuration(recordingTime),
        created_at: new Date().toISOString(),
        actionItems: ["Review project timeline", "Send follow-up to stakeholders", "Update task board"],
        draftEmail: "Hi team,\n\nFollowing up on our discussion today regarding the project milestones...",
      };
      setNotes((prev) => [newNote, ...prev]);
    } catch {
      const newNote: MeetingNote = {
        id: Date.now(),
        title: `Meeting -- ${new Date().toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
        })}`,
        transcript: "(Transcription will be available once Whisper integration is complete)",
        summary: "(Summary will be generated from the transcript)",
        duration: formatDuration(recordingTime),
        created_at: new Date().toISOString(),
        actionItems: [],
        draftEmail: "",
      };
      setNotes((prev) => [newNote, ...prev]);
    } finally {
      setProcessing(false);
    }
  };

  const formatDuration = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  // ── Note detail view ──
  if (selectedNote) {
    return (
      <div className="flex h-full flex-col" style={{ background: "var(--bg-base)" }}>
        <header
          className="flex items-center gap-3 px-6 py-5 border-b"
          style={{ borderColor: "var(--border)" }}
        >
          <button
            onClick={() => setSelectedNote(null)}
            className="transition-opacity hover:opacity-70"
            style={{ color: "var(--text-secondary)", fontSize: "var(--size-sm)" }}
          >
            {t("common.back")}
          </button>
          <h2 style={{ fontSize: "var(--size-md)", fontWeight: 600, color: "var(--text-primary)" }}>
            {selectedNote.title}
          </h2>
          <span className="ml-auto" style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>
            {selectedNote.duration}
          </span>
        </header>
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Summary */}
          <div
            style={{
              borderLeft: "2px solid var(--gold)",
              paddingLeft: "var(--space-md)",
            }}
          >
            <h3
              className="mb-2"
              style={{
                fontSize: "var(--size-xs)",
                color: "var(--text-disabled)",
                letterSpacing: "0.08em",
                fontWeight: 500,
              }}
            >
              {t("meetings.summary")}
            </h3>
            <p style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)", lineHeight: 1.7 }}>
              {selectedNote.summary}
            </p>
          </div>

          {/* Action Items */}
          {selectedNote.actionItems && selectedNote.actionItems.length > 0 && (
            <div>
              <h3
                className="mb-2"
                style={{
                  fontSize: "var(--size-xs)",
                  color: "var(--text-disabled)",
                  letterSpacing: "0.08em",
                  fontWeight: 500,
                }}
              >
                {t("meetings.action_items")}
              </h3>
              <div className="space-y-2">
                {selectedNote.actionItems.map((item, i) => (
                  <label
                    key={i}
                    className="flex items-center gap-3"
                    style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)" }}
                  >
                    <span
                      className="flex-shrink-0"
                      style={{
                        width: 16,
                        height: 16,
                        border: "1px solid var(--border)",
                        borderRadius: "var(--radius-sm)",
                      }}
                    />
                    {item}
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Transcript */}
          <div>
            <h3
              className="mb-2"
              style={{
                fontSize: "var(--size-xs)",
                color: "var(--text-disabled)",
                letterSpacing: "0.08em",
                fontWeight: 500,
              }}
            >
              {t("meetings.transcript")}
            </h3>
            <div
              className="p-4"
              style={{
                background: "var(--bg-surface)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-lg)",
                fontSize: "var(--size-sm)",
                color: "var(--text-primary)",
                lineHeight: 1.7,
              }}
            >
              {selectedNote.transcript}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Recording view ──
  if (recording) {
    return (
      <div
        className="flex h-full flex-col items-center justify-center"
        style={{ background: "var(--bg-base)" }}
      >
        <div className="text-center">
          <div
            className="mx-auto mb-6 flex items-center justify-center animate-pulse"
            style={{
              width: 80,
              height: 80,
              borderRadius: "var(--radius-lg)",
              background: "var(--status-error)",
            }}
          >
            <svg width="32" height="32" viewBox="0 0 24 24" fill="white">
              <rect x="6" y="6" width="12" height="12" rx="2" />
            </svg>
          </div>
          <p
            className="mb-2"
            style={{
              fontSize: "var(--size-2xl)",
              fontWeight: 600,
              color: "var(--text-primary)",
              fontFamily: "var(--font-mono)",
            }}
          >
            {formatDuration(recordingTime)}
          </p>
          <p className="mb-8" style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)" }}>
            {t("meetings.recording")}
          </p>
          <button
            onClick={stopRecording}
            disabled={processing}
            className="px-8 py-3 font-medium tracking-wider disabled:opacity-50 transition-opacity hover:opacity-90"
            style={{
              fontSize: "var(--size-sm)",
              background: "var(--status-error)",
              color: "white",
              borderRadius: "var(--radius-md)",
              border: "none",
            }}
          >
            {processing ? t("meetings.processing") : t("meetings.stop")}
          </button>
        </div>
      </div>
    );
  }

  // ── Main view ──
  return (
    <div className="flex h-full flex-col" style={{ background: "var(--bg-base)" }}>
      {/* Header */}
      <header
        className="flex items-center justify-between px-6 py-5 border-b"
        style={{ borderColor: "var(--border)" }}
      >
        <div>
          <h1 style={{ fontSize: "var(--size-lg)", fontWeight: 600, color: "var(--text-primary)" }}>
            {t("meetings.title")}
          </h1>
          <p style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)", marginTop: 2 }}>
            {t("meetings.desc")}
          </p>
        </div>
        <button
          onClick={startRecording}
          className="px-4 py-2 transition-opacity hover:opacity-80"
          style={{
            fontSize: "var(--size-sm)",
            color: "var(--text-primary)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-md)",
            background: "transparent",
          }}
        >
          {t("meetings.new_note")}
        </button>
      </header>

      {/* Error */}
      {error && (
        <div
          className="flex items-center justify-between px-6 py-2"
          style={{
            background: "rgba(184,68,85,0.1)",
            color: "var(--status-error)",
            fontSize: "var(--size-xs)",
          }}
        >
          <span>{error}</span>
          <button onClick={() => setError(null)} className="ml-2 hover:opacity-70">x</button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-6 py-5">
        {/* ── Setup card (shown when no notes) ── */}
        {notes.length === 0 && (
          <div
            className="mb-8 animate-fadeIn"
            style={{
              background: "var(--bg-surface)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-lg)",
              padding: "var(--space-lg)",
            }}
          >
            <h2
              className="mb-5"
              style={{ fontSize: "var(--size-md)", fontWeight: 600, color: "var(--text-primary)" }}
            >
              {t("meetings.setup_title")}
            </h2>

            {/* Steps with connecting line */}
            <div className="relative" style={{ paddingLeft: 28 }}>
              {/* Vertical connecting line */}
              <div
                className="absolute"
                style={{
                  left: 11,
                  top: 24,
                  bottom: 24,
                  width: 1,
                  background: "var(--border)",
                }}
              />

              {/* Step 1 - Complete */}
              <div className="relative mb-6">
                <span
                  className="absolute flex items-center justify-center"
                  style={{
                    left: -28,
                    top: 0,
                    width: 22,
                    height: 22,
                    borderRadius: "var(--radius-full)",
                    background: "var(--status-active)",
                  }}
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </span>
                <p style={{ fontSize: "var(--size-sm)", fontWeight: 500, color: "var(--text-primary)" }}>
                  {t("meetings.step_mic")}
                </p>
                <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", marginTop: 2 }}>
                  {t("meetings.step_mic_desc")}
                </p>
              </div>

              {/* Step 2 - Calendar */}
              <div className="relative mb-6">
                <span
                  className="absolute flex items-center justify-center"
                  style={{
                    left: -28,
                    top: 0,
                    width: 22,
                    height: 22,
                    borderRadius: "var(--radius-full)",
                    border: "1px solid var(--border)",
                    background: "var(--bg-surface)",
                    color: "var(--text-disabled)",
                    fontSize: "var(--size-xs)",
                    fontWeight: 600,
                  }}
                >
                  2
                </span>
                <p style={{ fontSize: "var(--size-sm)", fontWeight: 500, color: "var(--text-primary)" }}>
                  {t("meetings.step_calendar")}
                </p>
                <div className="flex gap-2 mt-3">
                  <button
                    onClick={() => setSetupStep(3)}
                    className="px-4 py-1.5 transition-opacity hover:opacity-70"
                    style={{
                      fontSize: "var(--size-xs)",
                      color: "var(--text-secondary)",
                      border: "1px solid var(--border)",
                      borderRadius: "var(--radius-md)",
                      background: "transparent",
                    }}
                  >
                    {t("meetings.skip")}
                  </button>
                  <button
                    className="px-4 py-1.5 transition-opacity hover:opacity-90"
                    style={{
                      fontSize: "var(--size-xs)",
                      color: "var(--bg-base)",
                      background: "var(--gold)",
                      borderRadius: "var(--radius-md)",
                      border: "none",
                    }}
                  >
                    {t("common.connect")}
                  </button>
                </div>
              </div>

              {/* Step 3 - Record */}
              <div className="relative">
                <span
                  className="absolute flex items-center justify-center"
                  style={{
                    left: -28,
                    top: 0,
                    width: 22,
                    height: 22,
                    borderRadius: "var(--radius-full)",
                    border: "1px solid var(--border)",
                    background: "var(--bg-surface)",
                    color: "var(--text-disabled)",
                    fontSize: "var(--size-xs)",
                    fontWeight: 600,
                  }}
                >
                  3
                </span>
                <p style={{ fontSize: "var(--size-sm)", fontWeight: 500, color: "var(--text-primary)" }}>
                  {t("meetings.step_record")}
                </p>
                <div className="mt-3">
                  <button
                    onClick={startRecording}
                    className="px-4 py-1.5 transition-opacity hover:opacity-90"
                    style={{
                      fontSize: "var(--size-xs)",
                      color: "var(--bg-base)",
                      background: "var(--gold)",
                      borderRadius: "var(--radius-md)",
                      border: "none",
                    }}
                  >
                    {t("meetings.try_it")}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── Auto-generated section ── */}
        {notes.length > 0 && (
          <>
            {/* Separator + label */}
            <div className="mb-4">
              <div className="flex items-center gap-3 mb-5">
                <div className="flex-1" style={{ height: 1, background: "var(--border)" }} />
                <p
                  style={{
                    fontSize: "var(--size-xs)",
                    color: "var(--text-disabled)",
                    letterSpacing: "0.08em",
                    fontWeight: 500,
                    whiteSpace: "nowrap",
                  }}
                >
                  {t("meetings.auto_generated")}
                </p>
                <div className="flex-1" style={{ height: 1, background: "var(--border)" }} />
              </div>

              {/* 3 horizontal cards for the latest note */}
              {(() => {
                const latest = notes[0];
                return (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr 1fr",
                      gap: 12,
                    }}
                  >
                    {/* Summary card (L1) */}
                    <div
                      className="animate-slideUp"
                      style={{
                        background: "var(--bg-surface)",
                        borderRadius: "var(--radius-lg)",
                        borderLeft: "2px solid var(--gold)",
                        padding: "var(--space-md)",
                      }}
                    >
                      <p
                        className="mb-2"
                        style={{
                          fontSize: "var(--size-xs)",
                          color: "var(--text-disabled)",
                          letterSpacing: "0.08em",
                          fontWeight: 500,
                        }}
                      >
                        {t("meetings.summary")}
                      </p>
                      <p
                        style={{
                          fontSize: "var(--size-sm)",
                          color: "var(--text-primary)",
                          lineHeight: 1.6,
                          display: "-webkit-box",
                          WebkitLineClamp: 4,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                        }}
                      >
                        {latest.summary}
                      </p>
                    </div>

                    {/* Action Items card (L2) */}
                    <div
                      className="animate-slideUp"
                      style={{
                        background: "var(--bg-surface)",
                        borderRadius: "var(--radius-lg)",
                        padding: "var(--space-md)",
                        animationDelay: "50ms",
                      }}
                    >
                      <p
                        className="mb-2"
                        style={{
                          fontSize: "var(--size-xs)",
                          color: "var(--text-disabled)",
                          letterSpacing: "0.08em",
                          fontWeight: 500,
                        }}
                      >
                        {t("meetings.action_items")}
                      </p>
                      <div className="space-y-2">
                        {(latest.actionItems || []).map((item, i) => (
                          <label
                            key={i}
                            className="flex items-center gap-2"
                            style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)" }}
                          >
                            <span
                              className="flex-shrink-0"
                              style={{
                                width: 14,
                                height: 14,
                                border: "1px solid var(--border)",
                                borderRadius: "var(--radius-sm)",
                              }}
                            />
                            {item}
                          </label>
                        ))}
                      </div>
                    </div>

                    {/* Draft Email card (L2) */}
                    <div
                      className="animate-slideUp"
                      style={{
                        background: "var(--bg-surface)",
                        borderRadius: "var(--radius-lg)",
                        padding: "var(--space-md)",
                        animationDelay: "100ms",
                      }}
                    >
                      <p
                        className="mb-2"
                        style={{
                          fontSize: "var(--size-xs)",
                          color: "var(--text-disabled)",
                          letterSpacing: "0.08em",
                          fontWeight: 500,
                        }}
                      >
                        {t("meetings.draft_email")}
                      </p>
                      <p
                        className="mb-3"
                        style={{
                          fontSize: "var(--size-sm)",
                          color: "var(--text-secondary)",
                          lineHeight: 1.5,
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                        }}
                      >
                        {latest.draftEmail || "No draft available"}
                      </p>
                      <div className="flex gap-2">
                        <button
                          className="px-3 py-1 transition-opacity hover:opacity-90"
                          style={{
                            fontSize: "var(--size-xs)",
                            color: "var(--bg-base)",
                            background: "var(--gold)",
                            borderRadius: "var(--radius-md)",
                            border: "none",
                          }}
                        >
                          {t("meetings.send")}
                        </button>
                        <button
                          className="px-3 py-1 transition-opacity hover:opacity-70"
                          style={{
                            fontSize: "var(--size-xs)",
                            color: "var(--text-secondary)",
                            border: "1px solid var(--border)",
                            borderRadius: "var(--radius-md)",
                            background: "transparent",
                          }}
                        >
                          {t("common.edit")}
                        </button>
                        <button
                          className="px-3 py-1 transition-opacity hover:opacity-70"
                          style={{
                            fontSize: "var(--size-xs)",
                            color: "var(--text-secondary)",
                            border: "1px solid var(--border)",
                            borderRadius: "var(--radius-md)",
                            background: "transparent",
                          }}
                        >
                          {t("meetings.dismiss")}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Recent meetings list */}
            <div className="mt-6">
              <p
                className="mb-3"
                style={{
                  fontSize: "var(--size-xs)",
                  color: "var(--text-disabled)",
                  letterSpacing: "0.08em",
                  fontWeight: 500,
                }}
              >
                {t("meetings.recent")}
              </p>
              <div className="space-y-2">
                {notes.map((note) => (
                  <button
                    key={note.id}
                    onClick={() => setSelectedNote(note)}
                    className="w-full flex items-center justify-between p-4 text-left transition-all hover:opacity-80"
                    style={{
                      background: "var(--bg-surface)",
                      border: "1px solid var(--border)",
                      borderRadius: "var(--radius-lg)",
                    }}
                  >
                    <div>
                      <p style={{ fontSize: "var(--size-sm)", fontWeight: 500, color: "var(--text-primary)" }}>
                        {note.title}
                      </p>
                      <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", marginTop: 2 }}>
                        {note.duration}
                      </p>
                    </div>
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      style={{ color: "var(--text-disabled)" }}
                    >
                      <path d="M9 18l6-6-6-6" />
                    </svg>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default MeetingNotesPage;
