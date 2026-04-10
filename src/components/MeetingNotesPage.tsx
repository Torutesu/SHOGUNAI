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
}

function MeetingNotesPage() {
  const { t } = useI18n();
  const [recording, setRecording] = useState(false);
  const [notes, setNotes] = useState<MeetingNote[]>([]);
  const [selectedNote, setSelectedNote] = useState<MeetingNote | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startRecording = async () => {
    setError(null);
    try {
      await invoke("start_meeting_recording");
      setRecording(true);
      setRecordingTime(0);
      timerRef.current = setInterval(() => {
        setRecordingTime((t) => t + 1);
      }, 1000);
    } catch (e) {
      setError(t("meetings.error"));
    }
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
        title: `Meeting — ${new Date().toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
        })}`,
        transcript: result.transcript,
        summary: result.summary,
        duration: formatDuration(recordingTime),
        created_at: new Date().toISOString(),
      };
      setNotes((prev) => [newNote, ...prev]);
    } catch {
      // Backend not yet implemented — save with placeholder
      const newNote: MeetingNote = {
        id: Date.now(),
        title: `Meeting — ${new Date().toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
        })}`,
        transcript: "(Transcription will be available once Whisper integration is complete)",
        summary: "(Summary will be generated from the transcript)",
        duration: formatDuration(recordingTime),
        created_at: new Date().toISOString(),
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

  if (selectedNote) {
    return (
      <div className="flex h-full flex-col">
        <header
          className="flex items-center gap-3 px-6 py-4 border-b"
          style={{ borderColor: "var(--border)" }}
        >
          <button
            onClick={() => setSelectedNote(null)}
            className="text-xs px-2 py-1"
            style={{ color: "var(--text-secondary)", border: "1px solid var(--border)" }}
          >
            {t("common.back")}
          </button>
          <h2 className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
            {selectedNote.title}
          </h2>
          <span className="text-xs ml-auto" style={{ color: "var(--text-secondary)" }}>
            {selectedNote.duration}
          </span>
        </header>
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div>
            <h3
              className="text-xs font-bold tracking-wider mb-2"
              style={{ color: "var(--accent)" }}
            >
              {t("meetings.summary")}
            </h3>
            <p className="text-sm leading-relaxed" style={{ color: "var(--text-primary)" }}>
              {selectedNote.summary}
            </p>
          </div>
          <div>
            <h3
              className="text-xs font-bold tracking-wider mb-2"
              style={{ color: "var(--accent)" }}
            >
              {t("meetings.transcript")}
            </h3>
            <div
              className="p-4 text-sm leading-relaxed"
              style={{
                background: "var(--bg-secondary)",
                border: "1px solid var(--border)",
                color: "var(--text-primary)",
              }}
            >
              {selectedNote.transcript}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 flex flex-col items-center justify-center px-8">
        {recording ? (
          <div className="text-center">
            <div
              className="mx-auto mb-4 flex h-20 w-20 items-center justify-center animate-pulse"
              style={{ background: "#ff4444" }}
            >
              <svg width="32" height="32" viewBox="0 0 24 24" fill="white">
                <rect x="6" y="6" width="12" height="12" />
              </svg>
            </div>
            <p
              className="text-3xl font-bold mb-2"
              style={{ color: "var(--text-primary)", fontFamily: "monospace" }}
            >
              {formatDuration(recordingTime)}
            </p>
            <p className="text-sm mb-6" style={{ color: "var(--text-secondary)" }}>
              {t("meetings.recording")}
            </p>
            <button
              onClick={stopRecording}
              disabled={processing}
              className="px-8 py-3 text-sm font-medium tracking-wider disabled:opacity-50"
              style={{ background: "#ff4444", color: "white" }}
            >
              {processing ? t("meetings.processing") : t("meetings.stop")}
            </button>
          </div>
        ) : (
          <div className="text-center">
            <div
              className="mx-auto mb-4 flex h-20 w-20 items-center justify-center"
              style={{ border: "2px solid var(--accent)" }}
            >
              <svg
                width="32"
                height="32"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                style={{ color: "var(--accent)" }}
              >
                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v4M8 23h8" />
              </svg>
            </div>
            <h2
              className="text-xl font-bold mb-2"
              style={{ color: "var(--text-primary)" }}
            >
              {t("meetings.title")}
            </h2>
            <p className="text-sm mb-1 max-w-sm" style={{ color: "var(--text-secondary)" }}>
              {t("meetings.desc")}
            </p>
            <p
              className="text-xs mb-6 px-2 py-1 inline-block"
              style={{ background: "var(--bg-secondary)", color: "var(--accent)" }}
            >
              {t("meetings.beta_label")}
            </p>

            {error && (
              <div
                className="mb-4 p-3 text-xs text-left max-w-sm mx-auto"
                style={{ background: "rgba(255,68,68,0.1)", color: "#ff4444", border: "1px solid rgba(255,68,68,0.3)" }}
              >
                {error}
              </div>
            )}

            <button
              onClick={startRecording}
              className="px-8 py-3 text-sm font-medium tracking-wider transition-opacity hover:opacity-90"
              style={{ background: "var(--accent)", color: "var(--bg-primary)" }}
            >
              {t("meetings.start")}
            </button>
          </div>
        )}
      </div>

      {notes.length > 0 && (
        <div className="border-t px-6 py-4" style={{ borderColor: "var(--border)" }}>
          <p
            className="text-xs font-bold tracking-wider mb-3"
            style={{ color: "var(--accent)" }}
          >
            {t("meetings.recent")}
          </p>
          <div className="space-y-2 max-h-40 overflow-y-auto">
            {notes.map((note) => (
              <button
                key={note.id}
                onClick={() => setSelectedNote(note)}
                className="w-full flex items-center justify-between p-3 text-left transition-opacity hover:opacity-80"
                style={{ background: "var(--bg-secondary)", border: "1px solid var(--border)" }}
              >
                <div>
                  <p className="text-sm" style={{ color: "var(--text-primary)" }}>
                    {note.title}
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
                    {note.duration}
                  </p>
                </div>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: "var(--text-secondary)" }}>
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default MeetingNotesPage;
