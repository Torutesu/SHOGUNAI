import { useState, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useI18n } from "../i18n";

interface MeetingNote {
  id: number;
  title: string;
  transcript: string;
  summary: string;
  noteContent: string;
  duration: string;
  created_at: string;
  actionItems?: string[];
}

type View = "list" | "recording" | "detail";
type Tab = "note" | "summary" | "transcript";

function MeetingNotesPage() {
  const { t } = useI18n();
  const [view, setView] = useState<View>("list");
  const [activeTab, setActiveTab] = useState<Tab>("note");
  const [noteContent, setNoteContent] = useState("");
  const [recording, setRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [notes, setNotes] = useState<MeetingNote[]>([]);
  const [selectedNote, setSelectedNote] = useState<MeetingNote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [_setupStep, setSetupStep] = useState(2);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const formatDuration = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  const startRecording = async () => {
    setError(null);
    invoke("start_meeting_recording").catch(() => {});
    setRecording(true);
    setRecordingTime(0);
    setNoteContent("");
    setActiveTab("note");
    setView("recording");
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
        noteContent,
        duration: formatDuration(recordingTime),
        created_at: new Date().toISOString(),
        actionItems: [
          "Review project timeline",
          "Send follow-up to stakeholders",
          "Update task board",
        ],
      };
      setNotes((prev) => [newNote, ...prev]);
      setSelectedNote(newNote);
    } catch {
      const newNote: MeetingNote = {
        id: Date.now(),
        title: `Meeting -- ${new Date().toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
        })}`,
        transcript:
          "(Transcription will be available once Whisper integration is complete)",
        summary: "(Summary will be generated from the transcript)",
        noteContent,
        duration: formatDuration(recordingTime),
        created_at: new Date().toISOString(),
        actionItems: [],
      };
      setNotes((prev) => [newNote, ...prev]);
      setSelectedNote(newNote);
    } finally {
      setProcessing(false);
      setView("detail");
    }
  };

  const openDetail = (note: MeetingNote) => {
    setSelectedNote(note);
    setNoteContent(note.noteContent);
    setActiveTab("note");
    setView("detail");
  };

  const goToList = () => {
    setView("list");
    setSelectedNote(null);
    setRecording(false);
    if (timerRef.current) clearInterval(timerRef.current);
  };

  // ── Shared: Tab row ──
  const TabRow = () => (
    <div
      className="flex items-center gap-1"
      style={{
        padding: "var(--space-xs)",
        borderRadius: "var(--radius-full)",
        background: "var(--bg-base)",
        display: "inline-flex",
      }}
    >
      {(["note", "summary", "transcript"] as Tab[]).map((tab) => (
        <button
          key={tab}
          onClick={() => setActiveTab(tab)}
          style={{
            padding: "6px 16px",
            fontSize: "var(--size-sm)",
            fontWeight: 500,
            borderRadius: "var(--radius-full)",
            border: "none",
            cursor: "pointer",
            transition: "var(--transition-fast)",
            background:
              activeTab === tab ? "var(--bg-surface-alt)" : "transparent",
            color:
              activeTab === tab
                ? "var(--text-primary)"
                : "var(--text-secondary)",
          }}
        >
          {tab === "note"
            ? t("meetings.note_tab")
            : tab === "summary"
              ? t("meetings.summary_tab")
              : t("meetings.transcript_tab")}
        </button>
      ))}
    </div>
  );

  // ── Shared: Header icons ──
  const HeaderIcons = () => (
    <div className="flex items-center gap-2">
      {/* Copy */}
      <button
        className="flex items-center justify-center transition-opacity hover:opacity-70"
        style={{
          width: 32,
          height: 32,
          borderRadius: "var(--radius-md)",
          border: "1px solid var(--border)",
          background: "transparent",
          color: "var(--text-secondary)",
          cursor: "pointer",
        }}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="9" y="9" width="13" height="13" rx="2" />
          <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
        </svg>
      </button>
      {/* Share */}
      <button
        className="flex items-center justify-center transition-opacity hover:opacity-70"
        style={{
          width: 32,
          height: 32,
          borderRadius: "var(--radius-md)",
          border: "1px solid var(--border)",
          background: "transparent",
          color: "var(--text-secondary)",
          cursor: "pointer",
        }}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8" />
          <polyline points="16 6 12 2 8 6" />
          <line x1="12" y1="2" x2="12" y2="15" />
        </svg>
      </button>
      {/* History */}
      <button
        className="flex items-center justify-center transition-opacity hover:opacity-70"
        style={{
          width: 32,
          height: 32,
          borderRadius: "var(--radius-md)",
          border: "1px solid var(--border)",
          background: "transparent",
          color: "var(--text-secondary)",
          cursor: "pointer",
        }}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
      </button>
      {/* More */}
      <button
        className="flex items-center justify-center transition-opacity hover:opacity-70"
        style={{
          width: 32,
          height: 32,
          borderRadius: "var(--radius-md)",
          border: "1px solid var(--border)",
          background: "transparent",
          color: "var(--text-secondary)",
          cursor: "pointer",
        }}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="currentColor"
        >
          <circle cx="12" cy="5" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="12" cy="19" r="2" />
        </svg>
      </button>
    </div>
  );

  // ── Recording view ──
  if (view === "recording") {
    return (
      <div
        className="flex h-full flex-col"
        style={{ background: "var(--bg-base)" }}
      >
        {/* Top bar */}
        <header
          className="flex items-center justify-between px-5 py-4"
          style={{ minHeight: 56 }}
        >
          <button
            onClick={goToList}
            className="flex items-center gap-2 transition-opacity hover:opacity-70"
            style={{
              background: "none",
              border: "none",
              color: "var(--text-secondary)",
              fontSize: "var(--size-sm)",
              cursor: "pointer",
            }}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M19 12H5" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
          </button>
          <div className="flex items-center gap-3">
            <span
              style={{
                fontSize: "var(--size-sm)",
                color: "var(--text-secondary)",
              }}
            >
              {formatDate(new Date().toISOString())}
            </span>
            <HeaderIcons />
          </div>
        </header>

        {/* Main card */}
        <div className="flex-1 flex flex-col px-5 pb-5 overflow-hidden">
          <div
            className="flex-1 flex flex-col animate-fadeIn"
            style={{
              background: "var(--bg-surface)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-lg)",
              overflow: "hidden",
            }}
          >
            {/* Card header */}
            <div
              className="flex items-center justify-between px-6 pt-5 pb-3"
            >
              <h2
                style={{
                  fontSize: "var(--size-lg)",
                  fontWeight: 600,
                  color: "var(--text-primary)",
                }}
              >
                {t("meetings.new_meeting")}
              </h2>
              {recording && (
                <span
                  style={{
                    fontSize: "var(--size-sm)",
                    color: "var(--status-error)",
                    fontFamily: "var(--font-mono)",
                    fontWeight: 500,
                  }}
                >
                  {formatDuration(recordingTime)}
                </span>
              )}
            </div>

            {/* Tab row */}
            <div className="px-6 pb-4">
              <TabRow />
            </div>

            {/* Tab content */}
            <div className="flex-1 overflow-y-auto px-6">
              {activeTab === "note" && (
                <textarea
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder={t("meetings.write_placeholder")}
                  style={{
                    width: "100%",
                    height: "100%",
                    minHeight: 200,
                    background: "transparent",
                    border: "none",
                    outline: "none",
                    resize: "none",
                    fontSize: "var(--size-base)",
                    color: "var(--text-primary)",
                    fontFamily: "var(--font-sans)",
                    lineHeight: 1.7,
                  }}
                />
              )}
              {activeTab === "summary" && (
                <p
                  style={{
                    fontSize: "var(--size-sm)",
                    color: "var(--text-disabled)",
                    lineHeight: 1.7,
                    paddingTop: "var(--space-sm)",
                  }}
                >
                  {t("meetings.processing")}
                </p>
              )}
              {activeTab === "transcript" && (
                <p
                  style={{
                    fontSize: "var(--size-sm)",
                    color: "var(--text-disabled)",
                    lineHeight: 1.7,
                    paddingTop: "var(--space-sm)",
                  }}
                >
                  {t("meetings.recording")}
                </p>
              )}
            </div>

            {/* Bottom: recording controls */}
            <div
              className="flex flex-col items-center pb-6 pt-4"
              style={{ borderTop: "1px solid var(--border)" }}
            >
              {/* Mic icon */}
              <div
                className="flex items-center justify-center mb-3"
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: "var(--radius-full)",
                  background: "var(--bg-surface)",
                  border: "2px solid var(--gold)",
                }}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="var(--gold)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" />
                  <path d="M19 10v2a7 7 0 01-14 0v-2" />
                  <line x1="12" y1="19" x2="12" y2="23" />
                  <line x1="8" y1="23" x2="16" y2="23" />
                </svg>
              </div>
              <p
                style={{
                  fontSize: "var(--size-sm)",
                  fontWeight: 600,
                  color: "var(--text-primary)",
                  marginBottom: 4,
                }}
              >
                {t("meetings.start_talking")}
              </p>
              <p
                style={{
                  fontSize: "var(--size-xs)",
                  color: "var(--text-secondary)",
                  marginBottom: 16,
                }}
              >
                {t("meetings.start_talking_desc")}
              </p>

              {/* Control bar */}
              <div className="flex items-center gap-3">
                {/* More button */}
                <button
                  className="flex items-center justify-center transition-opacity hover:opacity-70"
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: "var(--radius-md)",
                    border: "1px solid var(--border)",
                    background: "var(--bg-surface)",
                    color: "var(--text-secondary)",
                    cursor: "pointer",
                  }}
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                  >
                    <circle cx="5" cy="12" r="2" />
                    <circle cx="12" cy="12" r="2" />
                    <circle cx="19" cy="12" r="2" />
                  </svg>
                </button>
                {/* Stop button */}
                <button
                  onClick={stopRecording}
                  disabled={processing}
                  className="flex items-center gap-2 px-5 py-2 transition-opacity hover:opacity-90 disabled:opacity-50"
                  style={{
                    borderRadius: "var(--radius-md)",
                    border: "1px solid var(--border)",
                    background: "var(--bg-surface)",
                    color: "var(--text-primary)",
                    fontSize: "var(--size-sm)",
                    fontWeight: 500,
                    cursor: "pointer",
                  }}
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                    <rect x="4" y="4" width="16" height="16" rx="2" />
                  </svg>
                  {processing
                    ? t("meetings.processing")
                    : t("meetings.stop_short")}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Detail view ──
  if (view === "detail" && selectedNote) {
    return (
      <div
        className="flex h-full flex-col"
        style={{ background: "var(--bg-base)" }}
      >
        {/* Top bar */}
        <header
          className="flex items-center justify-between px-5 py-4"
          style={{ minHeight: 56 }}
        >
          <button
            onClick={goToList}
            className="flex items-center gap-2 transition-opacity hover:opacity-70"
            style={{
              background: "none",
              border: "none",
              color: "var(--text-secondary)",
              fontSize: "var(--size-sm)",
              cursor: "pointer",
            }}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M19 12H5" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
          </button>
          <div className="flex items-center gap-3">
            <span
              style={{
                fontSize: "var(--size-sm)",
                color: "var(--text-secondary)",
              }}
            >
              {formatDate(selectedNote.created_at)}
            </span>
            <HeaderIcons />
          </div>
        </header>

        {/* Main card */}
        <div className="flex-1 flex flex-col px-5 pb-5 overflow-hidden">
          <div
            className="flex-1 flex flex-col animate-fadeIn"
            style={{
              background: "var(--bg-surface)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-lg)",
              overflow: "hidden",
            }}
          >
            {/* Card header */}
            <div className="flex items-center justify-between px-6 pt-5 pb-3">
              <h2
                style={{
                  fontSize: "var(--size-lg)",
                  fontWeight: 600,
                  color: "var(--text-primary)",
                }}
              >
                {selectedNote.title}
              </h2>
              <span
                style={{
                  fontSize: "var(--size-xs)",
                  color: "var(--text-secondary)",
                }}
              >
                {selectedNote.duration}
              </span>
            </div>

            {/* Tab row */}
            <div className="px-6 pb-4">
              <TabRow />
            </div>

            {/* Tab content */}
            <div className="flex-1 overflow-y-auto px-6 pb-6">
              {activeTab === "note" && (
                <textarea
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder={t("meetings.write_placeholder")}
                  style={{
                    width: "100%",
                    height: "100%",
                    minHeight: 200,
                    background: "transparent",
                    border: "none",
                    outline: "none",
                    resize: "none",
                    fontSize: "var(--size-base)",
                    color: "var(--text-primary)",
                    fontFamily: "var(--font-sans)",
                    lineHeight: 1.7,
                  }}
                />
              )}
              {activeTab === "summary" && (
                <div>
                  <div
                    style={{
                      borderLeft: "2px solid var(--gold)",
                      paddingLeft: "var(--space-md)",
                      marginBottom: "var(--space-lg)",
                    }}
                  >
                    <p
                      style={{
                        fontSize: "var(--size-sm)",
                        color: "var(--text-primary)",
                        lineHeight: 1.7,
                      }}
                    >
                      {selectedNote.summary}
                    </p>
                  </div>
                  {selectedNote.actionItems &&
                    selectedNote.actionItems.length > 0 && (
                      <div>
                        <p
                          className="mb-3"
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
                          {selectedNote.actionItems.map((item, i) => (
                            <label
                              key={i}
                              className="flex items-center gap-3"
                              style={{
                                fontSize: "var(--size-sm)",
                                color: "var(--text-primary)",
                              }}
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
                </div>
              )}
              {activeTab === "transcript" && (
                <div
                  className="p-4"
                  style={{
                    background: "var(--bg-base)",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius-lg)",
                    fontSize: "var(--size-sm)",
                    color: "var(--text-primary)",
                    lineHeight: 1.7,
                  }}
                >
                  {selectedNote.transcript}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── List view ──
  return (
    <div
      className="flex h-full flex-col"
      style={{ background: "var(--bg-base)" }}
    >
      {/* Header */}
      <header
        className="flex items-center justify-between px-6 py-5 border-b"
        style={{ borderColor: "var(--border)" }}
      >
        <div>
          <h1
            style={{
              fontSize: "var(--size-lg)",
              fontWeight: 600,
              color: "var(--text-primary)",
            }}
          >
            {t("meetings.title")}
          </h1>
          <p
            style={{
              fontSize: "var(--size-sm)",
              color: "var(--text-secondary)",
              marginTop: 2,
            }}
          >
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
            cursor: "pointer",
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
          <button
            onClick={() => setError(null)}
            className="ml-2 hover:opacity-70"
            style={{ background: "none", border: "none", color: "inherit", cursor: "pointer" }}
          >
            x
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-6 py-5">
        {/* Setup card (shown when no notes) */}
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
              style={{
                fontSize: "var(--size-md)",
                fontWeight: 600,
                color: "var(--text-primary)",
              }}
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
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="white"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </span>
                <p
                  style={{
                    fontSize: "var(--size-sm)",
                    fontWeight: 500,
                    color: "var(--text-primary)",
                  }}
                >
                  {t("meetings.step_mic")}
                </p>
                <p
                  style={{
                    fontSize: "var(--size-xs)",
                    color: "var(--text-secondary)",
                    marginTop: 2,
                  }}
                >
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
                <p
                  style={{
                    fontSize: "var(--size-sm)",
                    fontWeight: 500,
                    color: "var(--text-primary)",
                  }}
                >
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
                      cursor: "pointer",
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
                      cursor: "pointer",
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
                <p
                  style={{
                    fontSize: "var(--size-sm)",
                    fontWeight: 500,
                    color: "var(--text-primary)",
                  }}
                >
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
                      cursor: "pointer",
                    }}
                  >
                    {t("meetings.try_it")}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Notes list */}
        {notes.length > 0 && (
          <div>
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
                  onClick={() => openDetail(note)}
                  className="w-full flex items-center justify-between p-4 text-left transition-all hover:opacity-80"
                  style={{
                    background: "var(--bg-surface)",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius-lg)",
                    cursor: "pointer",
                  }}
                >
                  <div>
                    <p
                      style={{
                        fontSize: "var(--size-sm)",
                        fontWeight: 500,
                        color: "var(--text-primary)",
                      }}
                    >
                      {note.title}
                    </p>
                    <p
                      style={{
                        fontSize: "var(--size-xs)",
                        color: "var(--text-secondary)",
                        marginTop: 2,
                      }}
                    >
                      {formatDate(note.created_at)} &middot; {note.duration}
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
        )}
      </div>
    </div>
  );
}

export default MeetingNotesPage;
