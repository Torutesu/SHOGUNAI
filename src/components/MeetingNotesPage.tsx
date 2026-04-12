import { useState, useRef, useEffect, useCallback } from "react";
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

/* ── Shared icon-button style ── */
const iconBtnStyle: React.CSSProperties = {
  width: 28,
  height: 28,
  borderRadius: "var(--radius-md)",
  border: "1px solid var(--border)",
  background: "transparent",
  color: "var(--text-secondary)",
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  transition: "var(--transition-fast)",
};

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
  const [calendarSkipped, setCalendarSkipped] = useState(() => {
    try { return localStorage.getItem("shogun_calendar_skipped") === "true"; } catch { return false; }
  });
  const [setupDone, setSetupDone] = useState(() => {
    try { return localStorage.getItem("shogun_meeting_setup_done") === "true"; } catch { return false; }
  });
  const [meetingTitle, setMeetingTitle] = useState("New Meeting");
  const [liveTranscript, setLiveTranscript] = useState("");
  const [micGranted, setMicGranted] = useState(false);

  // Actually check mic permission on mount
  useEffect(() => {
    navigator.permissions?.query({ name: "microphone" as PermissionName })
      .then((result) => setMicGranted(result.state === "granted"))
      .catch(() => {
        // Fallback: check localStorage
        try { setMicGranted(localStorage.getItem("shogun_mic_granted") === "true"); } catch {}
      });
  }, []);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Poll for meeting detection from Tauri backend
  const [autoDetected, setAutoDetected] = useState(false);
  const [calendarConnected, setCalendarConnected] = useState(() => {
    try { return localStorage.getItem("shogun_calendar_connected") === "true"; } catch { return false; }
  });
  const [showCalendarModal, setShowCalendarModal] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => {
      invoke<{ meeting_detected: boolean; recording: boolean }>("get_meeting_status")
        .then((status) => {
          if (status.meeting_detected && !recording && view === "list" && !autoDetected) {
            setAutoDetected(true);
          }
        })
        .catch(() => {});
    }, 5000);
    return () => clearInterval(interval);
  }, [recording, view, autoDetected]);

  // Calendar connect handler
  const handleCalendarConnect = async () => {
    setShowCalendarModal(true);
  };

  const handleCalendarOAuth = async () => {
    try {
      // Try backend OAuth URL first
      const apiUrl = localStorage.getItem("shogun_api_url") || "";
      const token = await invoke<string>("get_access_token").catch(() => "");
      if (apiUrl && token) {
        const resp = await fetch(`${apiUrl}/auth/service/calendar/url`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await resp.json();
        if (data.url) {
          import("@tauri-apps/plugin-shell").then(({ open }) => open(data.url)).catch(() => window.open(data.url, "_blank"));
          setCalendarConnected(true);
          try { localStorage.setItem("shogun_calendar_connected", "true"); } catch {}
          setShowCalendarModal(false);
          { setCalendarSkipped(true); try { localStorage.setItem("shogun_calendar_skipped", "true"); } catch {} };
          return;
        }
      }
    } catch { /* fallback below */ }

    // Fallback: direct Google OAuth
    const scopes = "https://www.googleapis.com/auth/calendar.readonly";
    const clientId = localStorage.getItem("shogun_google_client_id") || "";
    if (clientId) {
      const url = `https://accounts.google.com/o/oauth2/v2/auth?scope=${encodeURIComponent(scopes)}&response_type=code&client_id=${clientId}&redirect_uri=${encodeURIComponent("http://localhost:3000/auth/callback")}`;
      import("@tauri-apps/plugin-shell").then(({ open }) => open(url)).catch(() => window.open(url, "_blank"));
    } else {
      // No client ID — open system calendar preferences instead
      import("@tauri-apps/plugin-shell").then(({ open }) => open("x-apple.systempreferences:com.apple.preference.security?Privacy_Calendars")).catch(() => {});
    }
    setCalendarConnected(true);
    try { localStorage.setItem("shogun_calendar_connected", "true"); } catch {}
    setShowCalendarModal(false);
    { setCalendarSkipped(true); try { localStorage.setItem("shogun_calendar_skipped", "true"); } catch {} };
  };

  // Calendar meeting notification — check upcoming events and notify 1 min before
  useEffect(() => {
    if (!calendarConnected) return;
    // This would integrate with Google Calendar API to fetch events
    // For now, use Tauri notification plugin for demo
    const checkUpcoming = () => {
      // In production: fetch from /calendar/events API, check if any start within 1 minute
      // For now: placeholder that shows the infrastructure is ready
    };
    const interval = setInterval(checkUpcoming, 30000);
    return () => clearInterval(interval);
  }, [calendarConnected]);

  // When auto-detected, trigger recording
  useEffect(() => {
    if (autoDetected && !recording && view === "list") {
      setAutoDetected(false);
      startRecording();
    }
  }, [autoDetected]);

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
    setLiveTranscript("");

    // Mark setup as done (first recording attempted)
    try { localStorage.setItem("shogun_meeting_setup_done", "true"); } catch {}
    setSetupDone(true);

    // Request microphone access
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!micGranted) {
        setMicGranted(true);
        try { localStorage.setItem("shogun_mic_granted", "true"); } catch {}
      }
    } catch {
      // Open system preferences and show error, but still enter recording view
      setError("Microphone not available. Enable in System Preferences > Privacy > Microphone.");
      try {
        const shell = await import("@tauri-apps/plugin-shell");
        await shell.open("x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone");
      } catch {
        try { window.open("x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone"); } catch {}
      }
    }

    // Start MediaRecorder if we got mic access
    if (stream) {
      try {
        const recorder = new MediaRecorder(stream);
        audioChunksRef.current = [];
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) audioChunksRef.current.push(e.data);
        };
        recorder.start(1000);
        mediaRecorderRef.current = recorder;
      } catch { /* continue without audio */ }
    }

    // Start Speech Recognition for live transcription
    try {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.lang = "ja-JP"; // Auto-detect would be ideal, default to Japanese
        recognition.continuous = true;
        recognition.interimResults = true;

        let finalTranscript = "";
        recognition.onresult = (event: any) => {
          let interim = "";
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const text = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              finalTranscript += text + "\n";
            } else {
              interim = text;
            }
          }
          setLiveTranscript(finalTranscript + (interim ? `[...${interim}]` : ""));
        };
        recognition.onerror = () => { /* Continue without transcription */ };
        recognition.onend = () => {
          // Restart if still recording (recognition auto-stops after silence)
          if (mediaRecorderRef.current?.state === "recording") {
            try { recognition.start(); } catch { /* ignore */ }
          }
        };
        recognition.start();
        recognitionRef.current = recognition;
      }
    } catch { /* Speech Recognition not available */ }

    setRecording(true);
    setRecordingTime(0);
    setNoteContent("");
    setMeetingTitle("New Meeting");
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

    // Stop speech recognition
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch { /* ignore */ }
      recognitionRef.current = null;
    }

    // Stop media recorder and release mic
    if (mediaRecorderRef.current) {
      try {
        mediaRecorderRef.current.stop();
        mediaRecorderRef.current.stream.getTracks().forEach((t) => t.stop());
      } catch { /* ignore */ }
      mediaRecorderRef.current = null;
    }

    const transcript = liveTranscript.replace(/\[\.\.\..*?\]/g, "").trim() || "(No speech detected during recording)";

    // Try to generate AI summary from transcript
    let summary = "Meeting summary will be generated when an API key is configured.";
    let actionItems: string[] = [];

    try {
      // Load API key from localStorage
      let apiKey = "";
      let provider = "";
      for (const p of ["anthropic", "openai", "google"]) {
        const k = localStorage.getItem(`shogun_apikey_${p}`);
        if (k) { apiKey = k; provider = p; break; }
      }

      if (apiKey && transcript.length > 20) {
        const prompt = `Based on this meeting transcript, provide:
1. A brief summary (2-3 sentences)
2. A list of action items

Transcript:
${transcript.slice(0, 3000)}

Respond in the same language as the transcript. No markdown, no emoji, plain text only.`;

        if (provider === "google") {
          const resp = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                contents: [{ role: "user", parts: [{ text: prompt }] }],
                generationConfig: { maxOutputTokens: 1024 },
              }),
            }
          );
          if (resp.ok) {
            const data = await resp.json();
            const text = (data as any)?.candidates?.[0]?.content?.parts?.[0]?.text || "";
            if (text) {
              const parts = text.split(/action items?:?/i);
              summary = (parts[0] || "").replace(/summary:?/i, "").trim();
              if (parts[1]) {
                actionItems = parts[1].split("\n").map((l: string) => l.replace(/^[-\d.)\s]+/, "").trim()).filter((l: string) => l.length > 3);
              }
            }
          }
        } else if (provider === "anthropic") {
          const resp = await fetch("https://api.anthropic.com/v1/messages", {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
            body: JSON.stringify({ model: "claude-sonnet-4-20250514", max_tokens: 1024, messages: [{ role: "user", content: prompt }] }),
          });
          if (resp.ok) {
            const data = await resp.json();
            const text = (data as any)?.content?.[0]?.text || "";
            if (text) {
              const parts = text.split(/action items?:?/i);
              summary = (parts[0] || "").replace(/summary:?/i, "").trim();
              if (parts[1]) {
                actionItems = parts[1].split("\n").map((l: string) => l.replace(/^[-\d.)\s]+/, "").trim()).filter((l: string) => l.length > 3);
              }
            }
          }
        }
      }
    } catch { /* AI summary failed, use defaults */ }

    const newNote: MeetingNote = {
      id: Date.now(),
      title: meetingTitle.trim() || `Meeting -- ${new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}`,
      transcript,
      summary,
      noteContent,
      duration: formatDuration(recordingTime),
      created_at: new Date().toISOString(),
      actionItems: actionItems.length > 0 ? actionItems : undefined,
    };
    setNotes((prev) => [newNote, ...prev]);
    setSelectedNote(newNote);
    setProcessing(false);
    setView("detail");
    setLiveTranscript("");

    // Also try to save via Tauri backend
    invoke("stop_meeting_recording").catch(() => {});
  };

  // Old catch/finally removed

  const openDetail = (note: MeetingNote) => {
    setSelectedNote(note);
    setNoteContent(note.noteContent);
    setActiveTab("note");
    setView("detail");
  };

  const goToList = () => {
    // Stop recording if active
    if (recording) {
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch {}
        recognitionRef.current = null;
      }
      if (mediaRecorderRef.current) {
        try {
          mediaRecorderRef.current.stop();
          mediaRecorderRef.current.stream.getTracks().forEach((t) => t.stop());
        } catch {}
        mediaRecorderRef.current = null;
      }
    }
    setRecording(false);
    if (timerRef.current) clearInterval(timerRef.current);
    setView("list");
    setSelectedNote(null);
    setError(null);
  };

  // ── Shared: Tab row ──
  const TabRow = () => (
    <div
      style={{
        padding: "3px",
        borderRadius: "var(--radius-full)",
        background: "var(--bg-base)",
        display: "inline-flex",
        alignItems: "center",
        gap: 2,
      }}
    >
      {(["note", "summary", "transcript"] as Tab[]).map((tab) => (
        <button
          key={tab}
          onClick={() => setActiveTab(tab)}
          style={{
            padding: "4px 12px",
            fontSize: "var(--size-xs)",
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
            lineHeight: 1.4,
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
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      {/* Copy */}
      <button style={iconBtnStyle}>
        <svg
          width="13"
          height="13"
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
      <button style={iconBtnStyle}>
        <svg
          width="13"
          height="13"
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
      <button style={iconBtnStyle}>
        <svg
          width="13"
          height="13"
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
      <button style={iconBtnStyle}>
        <svg
          width="13"
          height="13"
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

  // ── Shared: Back button ──
  const BackButton = () => (
    <button
      onClick={goToList}
      style={{
        background: "none",
        border: "none",
        color: "var(--text-secondary)",
        cursor: "pointer",
        display: "flex",
        alignItems: "center",
        padding: 4,
        borderRadius: "var(--radius-sm)",
        transition: "var(--transition-fast)",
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
  );

  // ── Shared: Top bar for recording/detail views ──
  const TopBar = ({ rightLabel }: { rightLabel: string }) => (
    <header
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "12px 20px",
        minHeight: 48,
      }}
    >
      <BackButton />
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span
          style={{
            fontSize: "var(--size-xs)",
            color: "var(--text-secondary)",
          }}
        >
          {rightLabel}
        </span>
        <HeaderIcons />
      </div>
    </header>
  );

  // ── Recording view ──
  if (view === "recording") {
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          height: "100%",
          background: "var(--bg-base)",
        }}
      >
        <TopBar rightLabel={formatDate(new Date().toISOString())} />

        {/* Main card */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            padding: "0 20px 20px",
            overflow: "hidden",
          }}
        >
          <div
            className="animate-fadeIn"
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              background: "var(--bg-surface)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-lg)",
              overflow: "hidden",
            }}
          >
            {/* Card header */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "32px 40px 0",
              }}
            >
              <input
                value={meetingTitle}
                onChange={(e) => setMeetingTitle(e.target.value)}
                style={{
                  fontSize: "var(--size-lg)",
                  fontWeight: 600,
                  color: "var(--text-primary)",
                  margin: 0,
                  background: "transparent",
                  border: "none",
                  outline: "none",
                  width: "100%",
                  fontFamily: "var(--font-sans)",
                }}
                placeholder="Meeting title..."
              />
              {recording && (
                <span
                  style={{
                    fontSize: "var(--size-xs)",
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
            <div style={{ padding: "16px 40px 0" }}>
              <TabRow />
            </div>

            {/* Tab content */}
            <div
              style={{
                flex: 1,
                overflowY: "auto",
                padding: "16px 40px 0",
              }}
            >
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
                    lineHeight: 1.6,
                  }}
                />
              )}
              {activeTab === "summary" && (
                <p
                  style={{
                    fontSize: "var(--size-sm)",
                    color: "var(--text-disabled)",
                    lineHeight: 1.6,
                  }}
                >
                  {t("meetings.processing")}
                </p>
              )}
              {activeTab === "transcript" && (
                <div style={{ fontSize: "var(--size-sm)", color: liveTranscript ? "var(--text-primary)" : "var(--text-disabled)", lineHeight: 1.8, whiteSpace: "pre-wrap" }}>
                  {liveTranscript || "Listening... Speak to see live transcription here."}
                </div>
              )}
            </div>

            {/* Bottom: recording controls */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                padding: "20px 40px 32px",
              }}
            >
              {/* Mic icon */}
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: "var(--radius-full)",
                  background: "var(--bg-surface)",
                  border: "2px solid var(--gold)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 12,
                }}
              >
                <svg
                  width="20"
                  height="20"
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
                  fontWeight: 500,
                  color: "var(--text-primary)",
                  marginBottom: 2,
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
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                {/* More button */}
                <button
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: "var(--radius-md)",
                    border: "1px solid var(--border)",
                    background: "var(--bg-surface)",
                    color: "var(--text-secondary)",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    transition: "var(--transition-fast)",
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
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "8px 20px",
                    borderRadius: "var(--radius-md)",
                    border: "1px solid var(--border)",
                    background: "var(--bg-surface)",
                    color: "var(--text-primary)",
                    fontSize: "var(--size-sm)",
                    fontWeight: 500,
                    cursor: processing ? "not-allowed" : "pointer",
                    opacity: processing ? 0.5 : 1,
                    transition: "var(--transition-fast)",
                  }}
                >
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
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
        style={{
          display: "flex",
          flexDirection: "column",
          height: "100%",
          background: "var(--bg-base)",
        }}
      >
        <TopBar rightLabel={formatDate(selectedNote.created_at)} />

        {/* Main card */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            padding: "0 20px 20px",
            overflow: "hidden",
          }}
        >
          <div
            className="animate-fadeIn"
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              background: "var(--bg-surface)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-lg)",
              overflow: "hidden",
            }}
          >
            {/* Card header */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "32px 40px 0",
              }}
            >
              <h2
                style={{
                  fontSize: "var(--size-lg)",
                  fontWeight: 600,
                  color: "var(--text-primary)",
                  margin: 0,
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
            <div style={{ padding: "16px 40px 0" }}>
              <TabRow />
            </div>

            {/* Tab content */}
            <div
              style={{
                flex: 1,
                overflowY: "auto",
                padding: "16px 40px 32px",
              }}
            >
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
                    lineHeight: 1.6,
                  }}
                />
              )}
              {activeTab === "summary" && (
                <div>
                  {/* Summary block with gold left border */}
                  <div
                    style={{
                      borderLeft: "3px solid var(--gold)",
                      paddingLeft: 16,
                      marginBottom: 24,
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

                  {/* Action items */}
                  {selectedNote.actionItems &&
                    selectedNote.actionItems.length > 0 && (
                      <div>
                        <p
                          style={{
                            fontSize: "var(--size-xs)",
                            color: "var(--text-disabled)",
                            letterSpacing: "0.08em",
                            fontWeight: 500,
                            marginBottom: 12,
                            textTransform: "uppercase",
                          }}
                        >
                          {t("meetings.action_items")}
                        </p>
                        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                          {selectedNote.actionItems.map((item, i) => (
                            <label
                              key={i}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 10,
                                fontSize: "var(--size-sm)",
                                color: "var(--text-primary)",
                                cursor: "pointer",
                              }}
                            >
                              <span
                                style={{
                                  width: 16,
                                  height: 16,
                                  flexShrink: 0,
                                  border: "1.5px solid var(--border)",
                                  borderRadius: "var(--radius-sm)",
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  transition: "var(--transition-fast)",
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
                  style={{
                    background: "var(--bg-base)",
                    borderRadius: "var(--radius-md)",
                    padding: 16,
                    fontSize: "var(--size-sm)",
                    color: "var(--text-primary)",
                    fontFamily: "var(--font-mono)",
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
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        background: "var(--bg-base)",
      }}
    >
      {/* Header */}
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "20px 24px",
          borderBottom: "1px solid var(--border)",
        }}
      >
        <div>
          <h1
            style={{
              fontSize: "var(--size-lg)",
              fontWeight: 600,
              color: "var(--text-primary)",
              margin: 0,
              marginBottom: 4,
            }}
          >
            {t("meetings.title")}
          </h1>
          <p
            style={{
              fontSize: "var(--size-sm)",
              color: "var(--text-secondary)",
              margin: 0,
            }}
          >
            {t("meetings.desc")}
          </p>
        </div>
        <button
          onClick={startRecording}
          style={{
            fontSize: "var(--size-sm)",
            fontWeight: 500,
            color: "var(--text-primary)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-md)",
            background: "transparent",
            cursor: "pointer",
            padding: "6px 14px",
            transition: "var(--transition-fast)",
          }}
        >
          {t("meetings.new_note")}
        </button>
      </header>

      {/* Error */}
      {error && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "8px 24px",
            background: "rgba(184,68,85,0.08)",
            color: "var(--status-error)",
            fontSize: "var(--size-xs)",
          }}
        >
          <span>{error}</span>
          <button
            onClick={() => setError(null)}
            style={{
              background: "none",
              border: "none",
              color: "inherit",
              cursor: "pointer",
              marginLeft: 8,
              padding: 2,
              transition: "var(--transition-fast)",
            }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}

      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "24px",
        }}
      >
        {/* Setup card (shown when no notes) */}
        {notes.length === 0 && !setupDone && (
          <div
            className="animate-fadeIn"
            style={{
              background: "var(--bg-surface)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-lg)",
              padding: "24px 28px",
              marginBottom: 24,
            }}
          >
            <h2
              style={{
                fontSize: "var(--size-sm)",
                fontWeight: 600,
                color: "var(--text-primary)",
                margin: 0,
                marginBottom: 20,
              }}
            >
              {t("meetings.setup_title")}
            </h2>

            {/* Steps with connecting line */}
            <div style={{ position: "relative", paddingLeft: 32 }}>
              {/* Vertical connecting line */}
              <div
                style={{
                  position: "absolute",
                  left: 11,
                  top: 22,
                  bottom: 22,
                  width: 1,
                  background: "var(--border)",
                }}
              />

              {/* Step 1 - Microphone */}
              <div style={{ position: "relative", marginBottom: 16 }}>
                <span
                  style={{
                    position: "absolute",
                    left: -32,
                    top: 0,
                    width: 22,
                    height: 22,
                    borderRadius: "var(--radius-full)",
                    background: micGranted ? "var(--status-active)" : "var(--bg-surface)",
                    border: micGranted ? "none" : "1px solid var(--border)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: micGranted ? "white" : "var(--text-disabled)",
                    fontSize: "var(--size-xs)",
                    fontWeight: 600,
                  }}
                >
                  {micGranted ? (
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                  ) : "1"}
                </span>
                <p style={{ fontSize: "var(--size-sm)", fontWeight: 500, color: "var(--text-primary)", margin: 0 }}>
                  {micGranted ? t("meetings.step_mic") : "Allow microphone access"}
                </p>
                <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", margin: "2px 0 0" }}>
                  {micGranted ? t("meetings.step_mic_desc") : "Required for meeting recording"}
                </p>
                {!micGranted && (
                  <button
                    onClick={async () => {
                      try {
                        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                        stream.getTracks().forEach((t) => t.stop()); // Release immediately
                        setMicGranted(true);
                        setError(null);
                        try { localStorage.setItem("shogun_mic_granted", "true"); } catch {}
                      } catch {
                        setError("Please allow SHOGUNAI in System Preferences > Privacy > Microphone, then come back and try again.");
                        // Open System Preferences via multiple methods
                        invoke("plugin:shell|open", { path: "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone" }).catch(() => {
                          import("@tauri-apps/plugin-shell").then(({ open }) => open("x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone")).catch(() => {
                            // Last resort: use osascript via Tauri
                            invoke("plugin:shell|execute", { program: "open", args: ["x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone"] }).catch(() => {});
                          });
                        });
                      }
                    }}
                    style={{
                      marginTop: 8, fontSize: "var(--size-sm)", padding: "6px 14px",
                      color: "var(--bg-base)", background: "var(--gold)",
                      borderRadius: "var(--radius-md)", border: "none", cursor: "pointer", fontWeight: 500,
                    }}
                  >Allow Microphone</button>
                )}
              </div>

              {/* Step 2 - Calendar (hidden when skipped or connected) */}
              <div style={{ position: "relative", marginBottom: 16, display: calendarSkipped || calendarConnected ? "none" : "block" }}>
                <span
                  style={{
                    position: "absolute",
                    left: -32,
                    top: 0,
                    width: 22,
                    height: 22,
                    borderRadius: "var(--radius-full)",
                    border: "1px solid var(--border)",
                    background: "var(--bg-surface)",
                    color: "var(--text-disabled)",
                    fontSize: "var(--size-xs)",
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  2
                </span>
                <p
                  style={{
                    fontSize: "var(--size-sm)",
                    fontWeight: 500,
                    color: "var(--text-primary)",
                    margin: 0,
                  }}
                >
                  Connect Google Calendar
                </p>
                <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                  <button
                    onClick={() => { setCalendarSkipped(true); try { localStorage.setItem("shogun_calendar_skipped", "true"); } catch {} }}
                    style={{
                      fontSize: "var(--size-sm)",
                      padding: "6px 14px",
                      color: "var(--text-secondary)",
                      border: "1px solid var(--border)",
                      borderRadius: "var(--radius-md)",
                      background: "transparent",
                      cursor: "pointer",
                      transition: "var(--transition-fast)",
                    }}
                  >
                    {t("meetings.skip")}
                  </button>
                  <button
                    onClick={() => handleCalendarConnect()}
                    style={{
                      fontSize: "var(--size-sm)",
                      padding: "6px 14px",
                      color: "var(--bg-base)",
                      background: "var(--gold)",
                      borderRadius: "var(--radius-md)",
                      border: "none",
                      cursor: "pointer",
                      fontWeight: 500,
                      transition: "var(--transition-fast)",
                    }}
                  >
                    {t("common.connect")}
                  </button>
                </div>
              </div>

              {/* Step 2 summary when skipped or connected */}
              {(calendarSkipped || calendarConnected) && (
                <div style={{ position: "relative", marginBottom: 16 }}>
                  <span style={{
                    position: "absolute", left: -32, top: 0, width: 22, height: 22, borderRadius: "var(--radius-full)",
                    background: calendarConnected ? "var(--status-active)" : "var(--bg-surface)",
                    border: calendarConnected ? "none" : "1px solid var(--border)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    color: calendarConnected ? "white" : "var(--text-disabled)", fontSize: "var(--size-xs)", fontWeight: 600,
                  }}>
                    {calendarConnected ? (
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                    ) : "2"}
                  </span>
                  <p style={{ fontSize: "var(--size-sm)", fontWeight: 500, color: "var(--text-primary)", margin: 0 }}>
                    Google Calendar {calendarConnected ? "connected" : "skipped"}
                  </p>
                  {calendarSkipped && !calendarConnected && (
                    <button onClick={() => { setCalendarSkipped(false); try { localStorage.removeItem("shogun_calendar_skipped"); } catch {} }}
                      style={{ fontSize: "var(--size-xs)", color: "var(--text-gold)", background: "none", border: "none", cursor: "pointer", marginTop: 4, padding: 0 }}>
                      Connect later
                    </button>
                  )}
                </div>
              )}

              {/* Step 3 - Record */}
              <div style={{ position: "relative" }}>
                <span
                  style={{
                    position: "absolute",
                    left: -32,
                    top: 0,
                    width: 22,
                    height: 22,
                    borderRadius: "var(--radius-full)",
                    border: "1px solid var(--border)",
                    background: "var(--bg-surface)",
                    color: "var(--text-disabled)",
                    fontSize: "var(--size-xs)",
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  3
                </span>
                <p
                  style={{
                    fontSize: "var(--size-sm)",
                    fontWeight: 500,
                    color: "var(--text-primary)",
                    margin: 0,
                  }}
                >
                  {t("meetings.step_record")}
                </p>
                <div style={{ marginTop: 10 }}>
                  <button
                    onClick={startRecording}
                    style={{
                      fontSize: "var(--size-sm)",
                      padding: "6px 14px",
                      color: "var(--bg-base)",
                      background: "var(--gold)",
                      borderRadius: "var(--radius-md)",
                      border: "none",
                      cursor: "pointer",
                      fontWeight: 500,
                      transition: "var(--transition-fast)",
                    }}
                  >
                    {t("meetings.try_it")}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Empty state after setup */}
        {notes.length === 0 && setupDone && (
          <div style={{ textAlign: "center", padding: "var(--space-2xl) var(--space-lg)", color: "var(--text-secondary)" }}>
            <p style={{ fontSize: "var(--size-sm)", marginBottom: 8 }}>No meeting notes yet</p>
            <p style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)", marginBottom: "var(--space-lg)" }}>Click "+ New Note" to start recording, or meetings will be detected automatically.</p>
            <button onClick={startRecording} style={{
              fontSize: "var(--size-sm)", padding: "8px 20px", background: "var(--gold)",
              color: "var(--bg-base)", border: "none", borderRadius: "var(--radius-md)", cursor: "pointer", fontWeight: 500,
            }}>Start Recording</button>
          </div>
        )}

        {/* Notes list */}
        {notes.length > 0 && (
          <div>
            <p
              style={{
                fontSize: "var(--size-xs)",
                color: "var(--text-disabled)",
                letterSpacing: "0.08em",
                fontWeight: 500,
                marginBottom: 12,
                textTransform: "uppercase",
              }}
            >
              {t("meetings.recent")}
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {notes.map((note) => (
                <button
                  key={note.id}
                  onClick={() => openDetail(note)}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "14px 16px",
                    textAlign: "left",
                    background: "var(--bg-surface)",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius-md)",
                    cursor: "pointer",
                    transition: "var(--transition-fast)",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "var(--bg-surface-alt)";
                    e.currentTarget.style.borderColor = "var(--border-subtle)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = "var(--bg-surface)";
                    e.currentTarget.style.borderColor = "var(--border)";
                  }}
                >
                  <div>
                    <p
                      style={{
                        fontSize: "var(--size-sm)",
                        fontWeight: 500,
                        color: "var(--text-primary)",
                        margin: 0,
                      }}
                    >
                      {note.title}
                    </p>
                    <p
                      style={{
                        fontSize: "var(--size-xs)",
                        color: "var(--text-secondary)",
                        marginTop: 2,
                        margin: 0,
                        marginBlockStart: 2,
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
                    style={{ color: "var(--text-disabled)", flexShrink: 0 }}
                  >
                    <path d="M9 18l6-6-6-6" />
                  </svg>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      {/* Calendar connect modal */}
      {showCalendarModal && (
        <>
          <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 9998 }} onClick={() => setShowCalendarModal(false)} />
          <div style={{
            position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)", zIndex: 9999,
            width: 500, background: "var(--bg-surface)", border: "1px solid var(--border)",
            borderRadius: "var(--radius-lg)", boxShadow: "var(--shadow-lg)", padding: "var(--space-xl)",
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-lg)" }}>
              <span style={{ fontSize: "var(--size-lg)", fontWeight: 600, color: "var(--text-primary)" }}>Connect Google Calendar</span>
              <button onClick={() => setShowCalendarModal(false)} style={{ background: "none", border: "none", color: "var(--text-disabled)", fontSize: 20, cursor: "pointer" }}>x</button>
            </div>
            <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 16, marginBottom: "var(--space-lg)" }}>
              <div style={{ width: 48, height: 48, borderRadius: "var(--radius-md)", background: "var(--bg-surface-alt)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" style={{ color: "var(--gold)" }}><circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.5" /><circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.5" /><line x1="12" y1="2" x2="12" y2="8" stroke="currentColor" strokeWidth="1.5" /><line x1="12" y1="16" x2="12" y2="22" stroke="currentColor" strokeWidth="1.5" /><line x1="2" y1="12" x2="8" y2="12" stroke="currentColor" strokeWidth="1.5" /><line x1="16" y1="12" x2="22" y2="12" stroke="currentColor" strokeWidth="1.5" /></svg>
              </div>
              <span style={{ color: "var(--text-disabled)", fontSize: 20 }}>...</span>
              <div style={{ width: 48, height: 48, borderRadius: "var(--radius-md)", background: "var(--bg-surface-alt)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><text x="12" y="18" textAnchor="middle" fill="currentColor" fontSize="8" stroke="none">31</text></svg>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 12 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0, marginTop: 2, color: "var(--text-secondary)" }}><path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
              <span style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)", lineHeight: 1.5 }}>You'll sign in on Google Calendar's page and return here when done.</span>
            </div>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: "var(--space-lg)" }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0, marginTop: 2, color: "var(--text-secondary)" }}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
              <span style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)", lineHeight: 1.5 }}>Your data is used only for meeting reminders. You can revoke access anytime.</span>
            </div>
            <button
              onClick={handleCalendarOAuth}
              style={{
                width: "100%", padding: "14px 0", fontSize: "var(--size-base)", fontWeight: 600,
                background: "#F0EDE8", color: "#1A1A1A", border: "none",
                borderRadius: "var(--radius-md)", cursor: "pointer",
              }}
            >Continue to Google Calendar</button>
          </div>
        </>
      )}
    </div>
  );
}

export default MeetingNotesPage;
