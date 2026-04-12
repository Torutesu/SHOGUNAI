import { useState, useRef, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useI18n } from "../i18n";

// ── Types & Interfaces ──

interface TranscriptSegment {
  id: string;
  text: string;
  startTime: number;
  endTime: number;
}

interface NoteBlock {
  id: string;
  type: "user" | "ai";
  content: string;
  sourceSegmentIds?: string[];
  recipeId?: string;
  createdAt: string;
}

interface Recipe {
  id: string;
  name: string;
  nameJa?: string;
  prompt: string;
  icon?: string;
  isBuiltin?: boolean;
  createdAt: string;
}

interface MeetingNote {
  id: number;
  title: string;
  transcript: string;
  transcriptSegments: TranscriptSegment[];
  summary: string;
  noteContent: string;
  noteBlocks: NoteBlock[];
  duration: string;
  created_at: string;
  actionItems?: string[];
  enhancedAt?: string;
  activeRecipeId?: string;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  citations?: { noteId: number; segmentId: string; noteTitle: string }[];
}

type View = "list" | "recording" | "detail" | "chat";
type Tab = "note" | "enhanced" | "summary" | "transcript";

// ── Constants ──

const BUILTIN_RECIPES: Recipe[] = [
  { id: "recipe_prd", name: "Convert to PRD", nameJa: "PRDに変換", prompt: "Transform these meeting notes into a Product Requirements Document with sections: Problem Statement, Goals, User Stories, Requirements, Success Metrics. Keep it concise and actionable.", icon: "📋", isBuiltin: true, createdAt: "" },
  { id: "recipe_decisions", name: "Extract Decisions", nameJa: "決定事項を抽出", prompt: "List all decisions made during this meeting. For each decision include: the decision itself, who made it, any conditions or caveats, and next steps. Format as a numbered list.", icon: "✅", isBuiltin: true, createdAt: "" },
  { id: "recipe_coaching", name: "Coaching Notes", nameJa: "コーチングノート", prompt: "Rewrite from a coaching perspective. Identify: key themes discussed, emotions/energy observed, commitments made, questions to explore next session, and growth areas. Use supportive, non-judgmental language.", icon: "🎯", isBuiltin: true, createdAt: "" },
  { id: "recipe_email", name: "Follow-up Email", nameJa: "フォローアップメール", prompt: "Draft a follow-up email summarizing the meeting outcomes. Include: brief recap, action items with owners, next meeting date/agenda if mentioned, and a professional closing. Keep tone appropriate for the context.", icon: "✉️", isBuiltin: true, createdAt: "" },
];

// ── Persistence Helpers ──

const loadNotes = (): MeetingNote[] => {
  try {
    const raw = localStorage.getItem("shogun_meeting_notes");
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
};

const saveNotes = (notes: MeetingNote[]) => {
  try { localStorage.setItem("shogun_meeting_notes", JSON.stringify(notes)); } catch {}
};

const loadRecipes = (): Recipe[] => {
  try {
    const raw = localStorage.getItem("shogun_recipes");
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
};

const saveRecipes = (recipes: Recipe[]) => {
  try { localStorage.setItem("shogun_recipes", JSON.stringify(recipes)); } catch {}
};

// ── AI Response Parser ──

function parseEnhancedResponse(response: string): NoteBlock[] {
  const blocks: NoteBlock[] = [];
  const lines = response.split("\n");
  let currentType: "user" | "ai" | null = null;
  let currentContent = "";
  let currentSegmentIds: string[] = [];

  for (const line of lines) {
    const userMatch = line.match(/^\[USER\]\s*(.*)/);
    const aiMatch = line.match(/^\[AI\](?:\[\[([^\]]*)\]\])?\s*(.*)/);

    if (userMatch) {
      if (currentType && currentContent.trim()) {
        blocks.push({
          id: `block_${Date.now()}_${blocks.length}`,
          type: currentType,
          content: currentContent.trim(),
          sourceSegmentIds: currentType === "ai" ? currentSegmentIds : undefined,
          createdAt: new Date().toISOString(),
        });
      }
      currentType = "user";
      currentContent = userMatch[1];
      currentSegmentIds = [];
    } else if (aiMatch) {
      if (currentType && currentContent.trim()) {
        blocks.push({
          id: `block_${Date.now()}_${blocks.length}`,
          type: currentType,
          content: currentContent.trim(),
          sourceSegmentIds: currentType === "ai" ? currentSegmentIds : undefined,
          createdAt: new Date().toISOString(),
        });
      }
      currentType = "ai";
      currentSegmentIds = aiMatch[1] ? aiMatch[1].split(",").map(s => s.trim()) : [];
      currentContent = aiMatch[2];
    } else {
      currentContent += "\n" + line;
    }
  }

  if (currentType && currentContent.trim()) {
    blocks.push({
      id: `block_${Date.now()}_${blocks.length}`,
      type: currentType,
      content: currentContent.trim(),
      sourceSegmentIds: currentType === "ai" ? currentSegmentIds : undefined,
      createdAt: new Date().toISOString(),
    });
  }

  // Fallback: if parsing produced no blocks, create a single AI block with raw response
  if (blocks.length === 0 && response.trim()) {
    blocks.push({
      id: `block_${Date.now()}_0`,
      type: "ai",
      content: response.trim(),
      createdAt: new Date().toISOString(),
    });
  }

  return blocks;
}

// ── Shared Styles ──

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

// ── Main Component ──

function MeetingNotesPage() {
  const { t } = useI18n();

  // Core state
  const [view, setView] = useState<View>("list");
  const [activeTab, setActiveTab] = useState<Tab>("note");
  const [noteContent, setNoteContent] = useState("");
  const [recording, setRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [notes, setNotes] = useState<MeetingNote[]>(loadNotes);
  const [selectedNote, setSelectedNote] = useState<MeetingNote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");

  // Setup state
  const [calendarSkipped, setCalendarSkipped] = useState(() => {
    try { return localStorage.getItem("shogun_calendar_skipped") === "true"; } catch { return false; }
  });
  const [setupDone, setSetupDone] = useState(() => {
    try { return localStorage.getItem("shogun_meeting_setup_done") === "true"; } catch { return false; }
  });
  const [micGranted, setMicGranted] = useState(false);
  const [calendarConnected, setCalendarConnected] = useState(() => {
    try { return localStorage.getItem("shogun_calendar_connected") === "true"; } catch { return false; }
  });
  const [showCalendarModal, setShowCalendarModal] = useState(false);
  const [headerCopied, setHeaderCopied] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [meetingTitle, setMeetingTitle] = useState("New Meeting");

  // Enhanced notes state
  const [enhancing, setEnhancing] = useState(false);
  const [highlightedSegments, setHighlightedSegments] = useState<string[]>([]);

  // Recipe state
  const [showRecipeDropdown, setShowRecipeDropdown] = useState(false);
  const [showRecipeModal, setShowRecipeModal] = useState(false);
  const [customRecipes, setCustomRecipes] = useState<Recipe[]>(loadRecipes);
  const [newRecipeName, setNewRecipeName] = useState("");
  const [newRecipePrompt, setNewRecipePrompt] = useState("");

  // Cross-meeting chat state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatProcessing, setChatProcessing] = useState(false);

  // Recording inline transcript toggle (default hidden like Granola)
  const [showInlineTranscript, setShowInlineTranscript] = useState(false);

  // Meeting detection state
  const [autoDetected, setAutoDetected] = useState(false);

  // Refs
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const segmentsRef = useRef<TranscriptSegment[]>([]);
  const recordingTimeRef = useRef(0);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Check mic permission on mount
  useEffect(() => {
    navigator.permissions?.query({ name: "microphone" as PermissionName })
      .then((result) => setMicGranted(result.state === "granted"))
      .catch(() => {
        try { setMicGranted(localStorage.getItem("shogun_mic_granted") === "true"); } catch {}
      });
  }, []);

  // Persist notes
  useEffect(() => {
    saveNotes(notes);
  }, [notes]);

  // Poll for meeting detection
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

  // Auto-start recording when meeting detected
  useEffect(() => {
    if (autoDetected && !recording && view === "list") {
      setAutoDetected(false);
      startRecording();
    }
  }, [autoDetected]);

  // Calendar upcoming event check
  useEffect(() => {
    if (!calendarConnected) return;
    const interval = setInterval(() => { /* placeholder for calendar event polling */ }, 30000);
    return () => clearInterval(interval);
  }, [calendarConnected]);

  // Clear highlight after 3 seconds
  useEffect(() => {
    if (highlightedSegments.length > 0) {
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = setTimeout(() => setHighlightedSegments([]), 3000);
    }
  }, [highlightedSegments]);

  // ── Helpers ──

  const formatDuration = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  // ── AI Provider Call ──

  const callAI = async (prompt: string): Promise<string> => {
    let apiKey = "";
    let provider = "";
    for (const p of ["anthropic", "openai", "google"]) {
      const k = localStorage.getItem(`shogun_apikey_${p}`);
      if (k) { apiKey = k; provider = p; break; }
    }
    if (!apiKey) return "";

    if (provider === "google") {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { maxOutputTokens: 4096 },
          }),
        }
      );
      if (resp.ok) {
        const data = await resp.json();
        return (data as any)?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      }
    } else if (provider === "anthropic") {
      const resp = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
        body: JSON.stringify({ model: "claude-sonnet-4-20250514", max_tokens: 4096, messages: [{ role: "user", content: prompt }] }),
      });
      if (resp.ok) {
        const data = await resp.json();
        return (data as any)?.content?.[0]?.text || "";
      }
    } else if (provider === "openai") {
      const resp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` },
        body: JSON.stringify({ model: "gpt-4o", max_tokens: 4096, messages: [{ role: "user", content: prompt }] }),
      });
      if (resp.ok) {
        const data = await resp.json();
        return (data as any)?.choices?.[0]?.message?.content || "";
      }
    }
    return "";
  };

  // ── Recording ──

  const startRecording = async () => {
    setError(null);
    setLiveTranscript("");
    segmentsRef.current = [];
    recordingTimeRef.current = 0;

    try { localStorage.setItem("shogun_meeting_setup_done", "true"); } catch {}
    setSetupDone(true);

    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!micGranted) {
        setMicGranted(true);
        try { localStorage.setItem("shogun_mic_granted", "true"); } catch {}
      }
    } catch {
      setError("Microphone not available. Enable in System Preferences > Privacy & Security > Microphone.");
      const prefUrl = "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone";
      try { await invoke("plugin:shell|open", { path: prefUrl }); } catch {
        try { const s = await import("@tauri-apps/plugin-shell"); await s.open(prefUrl); } catch {
          try { await invoke("plugin:shell|execute", { program: "open", args: [prefUrl] }); } catch {
            window.open(prefUrl);
          }
        }
      }
    }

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

    // Start Speech Recognition with segment collection
    try {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.lang = "ja-JP";
        recognition.continuous = true;
        recognition.interimResults = true;

        let finalTranscript = "";
        recognition.onresult = (event: any) => {
          let interim = "";
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const text = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              const segId = `seg_${Date.now()}_${segmentsRef.current.length}`;
              segmentsRef.current.push({
                id: segId,
                text,
                startTime: recordingTimeRef.current,
                endTime: recordingTimeRef.current,
              });
              finalTranscript += text + "\n";
            } else {
              interim = text;
            }
          }
          setLiveTranscript(finalTranscript + (interim ? `[...${interim}]` : ""));
        };
        recognition.onerror = () => {};
        recognition.onend = () => {
          if (mediaRecorderRef.current?.state === "recording") {
            try { recognition.start(); } catch {}
          }
        };
        recognition.start();
        recognitionRef.current = recognition;
      }
    } catch {}

    setRecording(true);
    setRecordingTime(0);
    setNoteContent("");
    setActiveTab("note");
    setView("recording");
    timerRef.current = setInterval(() => {
      setRecordingTime((prev) => {
        recordingTimeRef.current = prev + 1;
        return prev + 1;
      });
    }, 1000);
  };

  const stopRecording = async () => {
    setRecording(false);
    if (timerRef.current) clearInterval(timerRef.current);
    setProcessing(true);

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

    const transcript = liveTranscript.replace(/\[\.\.\..*?\]/g, "").trim() || "(No speech detected during recording)";
    const segments = segmentsRef.current;

    // Generate summary + action items
    let summary = "Meeting summary will be generated when an API key is configured.";
    let actionItems: string[] = [];

    try {
      if (transcript.length > 20) {
        const summaryPrompt = `Based on this meeting transcript, provide:
1. A brief summary (2-3 sentences)
2. A list of action items

Transcript:
${transcript.slice(0, 3000)}

Respond in the same language as the transcript. No markdown, no emoji, plain text only.`;

        const text = await callAI(summaryPrompt);
        if (text) {
          const parts = text.split(/action items?:?/i);
          summary = (parts[0] || "").replace(/summary:?/i, "").trim();
          if (parts[1]) {
            actionItems = parts[1].split("\n").map((l: string) => l.replace(/^[-\d.)\s]+/, "").trim()).filter((l: string) => l.length > 3);
          }
        }
      }
    } catch {}

    // Generate enhanced notes (Human-in-the-loop)
    let noteBlocks: NoteBlock[] = [];
    let enhancedAt: string | undefined;

    if (noteContent.trim() && segments.length > 0) {
      try {
        const enhancePrompt = `You are enhancing a user's meeting notes using the transcript for context.

USER'S NOTES:
${noteContent}

TRANSCRIPT:
${segments.map(s => `[${formatTime(s.startTime)}][${s.id}] ${s.text}`).join('\n')}

INSTRUCTIONS:
- Keep ALL user's original text verbatim
- Between/after user's paragraphs, add relevant context from transcript
- For each AI addition, cite segment IDs: [[seg_id1,seg_id2]]
- Mark: [USER] for user text, [AI] for your additions
- Match user's language
- Only expand on what the user chose to note — no generic summaries

OUTPUT FORMAT:
[USER] exact user paragraph
[AI][[seg_001,seg_003]] contextual expansion from transcript`;

        const enhancedText = await callAI(enhancePrompt);
        if (enhancedText) {
          noteBlocks = parseEnhancedResponse(enhancedText);
          enhancedAt = new Date().toISOString();
        }
      } catch {}
    }

    // If no enhanced blocks, create user-only blocks from noteContent
    if (noteBlocks.length === 0 && noteContent.trim()) {
      noteBlocks = noteContent.split("\n\n").filter(p => p.trim()).map((p, i) => ({
        id: `block_${Date.now()}_${i}`,
        type: "user" as const,
        content: p.trim(),
        createdAt: new Date().toISOString(),
      }));
    }

    const newNote: MeetingNote = {
      id: Date.now(),
      title: `Meeting -- ${new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}`,
      transcript,
      transcriptSegments: segments,
      summary,
      noteContent,
      noteBlocks,
      duration: formatDuration(recordingTime),
      created_at: new Date().toISOString(),
      actionItems: actionItems.length > 0 ? actionItems : undefined,
      enhancedAt,
    };

    setNotes((prev) => [newNote, ...prev]);
    setSelectedNote(newNote);
    setProcessing(false);
    setActiveTab(enhancedAt ? "enhanced" : "note");
    setView("detail");
    setLiveTranscript("");

    invoke("stop_meeting_recording").catch(() => {});
  };

  // ── Enhancement / Recipe ──

  const enhanceNote = async (note: MeetingNote) => {
    if (!note.noteContent.trim() || note.transcriptSegments.length === 0) return;
    setEnhancing(true);

    try {
      const prompt = `You are enhancing a user's meeting notes using the transcript for context.

USER'S NOTES:
${note.noteContent}

TRANSCRIPT:
${note.transcriptSegments.map(s => `[${formatTime(s.startTime)}][${s.id}] ${s.text}`).join('\n')}

INSTRUCTIONS:
- Keep ALL user's original text verbatim
- Between/after user's paragraphs, add relevant context from transcript
- For each AI addition, cite segment IDs: [[seg_id1,seg_id2]]
- Mark: [USER] for user text, [AI] for your additions
- Match user's language
- Only expand on what the user chose to note — no generic summaries

OUTPUT FORMAT:
[USER] exact user paragraph
[AI][[seg_001,seg_003]] contextual expansion from transcript`;

      const result = await callAI(prompt);
      if (result) {
        const blocks = parseEnhancedResponse(result);
        const updated = { ...note, noteBlocks: blocks, enhancedAt: new Date().toISOString() };
        setSelectedNote(updated);
        setNotes(prev => prev.map(n => n.id === note.id ? updated : n));
        setActiveTab("enhanced");
      }
    } catch {}

    setEnhancing(false);
  };

  const applyRecipe = async (recipe: Recipe, note: MeetingNote) => {
    setEnhancing(true);
    setShowRecipeDropdown(false);

    try {
      const prompt = `${recipe.prompt}

MEETING NOTES:
${note.noteContent || note.noteBlocks.map(b => b.content).join('\n')}

TRANSCRIPT:
${note.transcript.slice(0, 4000)}

Respond in the same language as the notes/transcript. Format output with [USER] and [AI] prefixes.
For AI sections, cite relevant transcript segments if possible: [AI][[seg_id]] content

OUTPUT FORMAT:
[AI] transformed content based on recipe instructions`;

      const result = await callAI(prompt);
      if (result) {
        const blocks = parseEnhancedResponse(result);
        const updated = { ...note, noteBlocks: blocks, activeRecipeId: recipe.id, enhancedAt: new Date().toISOString() };
        setSelectedNote(updated);
        setNotes(prev => prev.map(n => n.id === note.id ? updated : n));
        setActiveTab("enhanced");
      }
    } catch {}

    setEnhancing(false);
  };

  const saveCustomRecipe = () => {
    if (!newRecipeName.trim() || !newRecipePrompt.trim()) return;
    const recipe: Recipe = {
      id: `recipe_custom_${Date.now()}`,
      name: newRecipeName.trim(),
      prompt: newRecipePrompt.trim(),
      isBuiltin: false,
      createdAt: new Date().toISOString(),
    };
    const updated = [...customRecipes, recipe];
    setCustomRecipes(updated);
    saveRecipes(updated);
    setNewRecipeName("");
    setNewRecipePrompt("");
    setShowRecipeModal(false);
  };

  // ── Cross-meeting Chat ──

  const sendChatMessage = async () => {
    if (!chatInput.trim() || chatProcessing) return;
    const userMsg: ChatMessage = { role: "user", content: chatInput.trim() };
    setChatMessages(prev => [...prev, userMsg]);
    setChatInput("");
    setChatProcessing(true);

    try {
      const meetingContext = notes.slice(0, 20).map((note, i) => {
        const isRecent = i < 5;
        return `---
Meeting: ${note.title} (${note.created_at})
Duration: ${note.duration}
Notes: ${note.noteContent || note.noteBlocks.map(b => b.content).join('\n')}
${isRecent ? `Transcript:\n${note.transcript.slice(0, 2000)}` : `Summary: ${note.summary}`}
---`;
      }).join("\n\n");

      const prompt = `You have access to the following meeting notes. Answer the user's question with specific citations.

MEETINGS:
${meetingContext}

When citing, use format [Meeting Title] so the user can find the source.
If you reference a specific part of a transcript, mention the meeting title.
Respond in the same language as the question.

USER QUESTION: ${userMsg.content}`;

      const result = await callAI(prompt);
      if (result) {
        const citations: ChatMessage["citations"] = [];
        const citationRegex = /\[([^\]]+)\]/g;
        let match;
        while ((match = citationRegex.exec(result)) !== null) {
          const title = match[1];
          const found = notes.find(n => n.title.includes(title) || title.includes(n.title.split(" -- ")[0]));
          if (found) {
            citations.push({ noteId: found.id, segmentId: "", noteTitle: found.title });
          }
        }

        const assistantMsg: ChatMessage = { role: "assistant", content: result, citations: citations.length > 0 ? citations : undefined };
        setChatMessages(prev => [...prev, assistantMsg]);
      }
    } catch {}

    setChatProcessing(false);
  };

  // ── Source Jump (Zoom In) ──

  const jumpToSource = (segmentIds: string[]) => {
    setActiveTab("transcript");
    setHighlightedSegments(segmentIds);
    setTimeout(() => {
      const firstId = segmentIds[0];
      if (firstId) {
        document.getElementById(`transcript-${firstId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 100);
  };

  // ── Navigation ──

  const openDetail = (note: MeetingNote) => {
    setSelectedNote(note);
    setNoteContent(note.noteContent);
    setActiveTab(note.enhancedAt ? "enhanced" : "note");
    setView("detail");
  };

  const goToList = () => {
    setView("list");
    setSelectedNote(null);
    setRecording(false);
    if (timerRef.current) clearInterval(timerRef.current);
  };

  // ── Calendar ──

  const handleCalendarConnect = async () => { setShowCalendarModal(true); };

  const handleCalendarOAuth = async () => {
    try {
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
          setCalendarSkipped(true);
          try { localStorage.setItem("shogun_calendar_skipped", "true"); } catch {}
          return;
        }
      }
    } catch {}

    const scopes = "https://www.googleapis.com/auth/calendar.readonly";
    const clientId = localStorage.getItem("shogun_google_client_id") || "";
    if (clientId) {
      const url = `https://accounts.google.com/o/oauth2/v2/auth?scope=${encodeURIComponent(scopes)}&response_type=code&client_id=${clientId}&redirect_uri=${encodeURIComponent("http://localhost:3000/auth/callback")}`;
      import("@tauri-apps/plugin-shell").then(({ open }) => open(url)).catch(() => window.open(url, "_blank"));
    } else {
      import("@tauri-apps/plugin-shell").then(({ open }) => open("x-apple.systempreferences:com.apple.preference.security?Privacy_Calendars")).catch(() => {});
    }
    setCalendarConnected(true);
    try { localStorage.setItem("shogun_calendar_connected", "true"); } catch {}
    setShowCalendarModal(false);
    setCalendarSkipped(true);
    try { localStorage.setItem("shogun_calendar_skipped", "true"); } catch {}
  };

  // ── Sub-components ──

  const TabRow = ({ showEnhanced = false }: { showEnhanced?: boolean }) => {
    const tabs: Tab[] = showEnhanced ? ["note", "enhanced", "summary", "transcript"] : ["note", "summary", "transcript"];
    return (
      <div style={{ padding: "3px", borderRadius: "var(--radius-full)", background: "var(--bg-base)", display: "inline-flex", alignItems: "center", gap: 2 }}>
        {tabs.map((tab) => (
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
              background: activeTab === tab ? "var(--bg-surface-alt)" : "transparent",
              color: activeTab === tab ? "var(--text-primary)" : "var(--text-secondary)",
              lineHeight: 1.4,
            }}
          >
            {tab === "note" ? t("meetings.note_tab")
              : tab === "enhanced" ? t("meetings.enhanced_tab")
              : tab === "summary" ? t("meetings.summary_tab")
              : t("meetings.transcript_tab")}
          </button>
        ))}
      </div>
    );
  };

  const handleCopyNote = () => {
    const text = view === "recording"
      ? `${meetingTitle}\n\n${noteContent}\n\nTranscript:\n${liveTranscript}`
      : selectedNote ? `${selectedNote.title}\n\n${selectedNote.noteContent}\n\nSummary:\n${selectedNote.summary}\n\nTranscript:\n${selectedNote.transcript}` : "";
    navigator.clipboard.writeText(text).then(() => { setHeaderCopied(true); setTimeout(() => setHeaderCopied(false), 2000); }).catch(() => {});
  };

  const handleExportNote = () => {
    const note = selectedNote || { title: meetingTitle, noteContent, summary: "", transcript: liveTranscript, duration: formatDuration(recordingTime) };
    const md = `${note.title}\n\nNotes:\n${note.noteContent}\n\nSummary:\n${(note as any).summary || ""}\n\nTranscript:\n${(note as any).transcript || liveTranscript}`;
    navigator.clipboard.writeText(md).catch(() => {});
    setShowMoreMenu(false);
  };

  const handleDeleteNote = () => {
    if (selectedNote) { setNotes((prev) => prev.filter((n) => n.id !== selectedNote.id)); }
    setShowMoreMenu(false);
    goToList();
  };

  const hoverBtn = (e: React.MouseEvent, enter: boolean) => {
    (e.currentTarget as HTMLElement).style.background = enter ? "var(--bg-surface-alt)" : "transparent";
  };

  const HeaderIcons = () => (
    <div style={{ display: "flex", alignItems: "center", gap: 6, position: "relative" }}>
      <button onClick={handleCopyNote} title={headerCopied ? "Copied!" : "Copy"} style={{ ...iconBtnStyle, color: headerCopied ? "var(--gold)" : "var(--text-secondary)" }}
        onMouseEnter={(e) => hoverBtn(e, true)} onMouseLeave={(e) => hoverBtn(e, false)}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
        </svg>
      </button>
      <button onClick={() => { handleCopyNote(); }} title="Share" style={iconBtnStyle}
        onMouseEnter={(e) => hoverBtn(e, true)} onMouseLeave={(e) => hoverBtn(e, false)}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8" /><polyline points="16 6 12 2 8 6" /><line x1="12" y1="2" x2="12" y2="15" />
        </svg>
      </button>
      <button onClick={goToList} title="All notes" style={iconBtnStyle}
        onMouseEnter={(e) => hoverBtn(e, true)} onMouseLeave={(e) => hoverBtn(e, false)}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
        </svg>
      </button>
      <button onClick={() => setShowMoreMenu((v) => !v)} title="More" style={iconBtnStyle}
        onMouseEnter={(e) => hoverBtn(e, true)} onMouseLeave={(e) => hoverBtn(e, false)}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
          <circle cx="12" cy="5" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="12" cy="19" r="2" />
        </svg>
      </button>
      {showMoreMenu && (
        <>
          <div style={{ position: "fixed", inset: 0, zIndex: 98 }} onClick={() => setShowMoreMenu(false)} />
          <div style={{ position: "absolute", right: 0, top: 36, zIndex: 99, width: 200, background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: "var(--radius-md)", boxShadow: "var(--shadow-lg)", padding: "4px 0" }}>
            <button onClick={handleExportNote} style={{ width: "100%", textAlign: "left", padding: "10px 16px", fontSize: "var(--size-sm)", color: "var(--text-primary)", background: "transparent", border: "none", cursor: "pointer", fontFamily: "var(--font-sans)" }}
              onMouseEnter={(e) => hoverBtn(e, true)} onMouseLeave={(e) => hoverBtn(e, false)}>Export as text</button>
            <button onClick={handleDeleteNote} style={{ width: "100%", textAlign: "left", padding: "10px 16px", fontSize: "var(--size-sm)", color: "var(--status-error)", background: "transparent", border: "none", cursor: "pointer", fontFamily: "var(--font-sans)" }}
              onMouseEnter={(e) => hoverBtn(e, true)} onMouseLeave={(e) => hoverBtn(e, false)}>Delete note</button>
          </div>
        </>
      )}
    </div>
  );

  const BackButton = ({ onClick }: { onClick?: () => void }) => (
    <button
      onClick={onClick || goToList}
      style={{ background: "none", border: "none", color: "var(--text-secondary)", cursor: "pointer", display: "flex", alignItems: "center", padding: 4, borderRadius: "var(--radius-sm)", transition: "var(--transition-fast)" }}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M19 12H5" /><polyline points="12 19 5 12 12 5" />
      </svg>
    </button>
  );

  const TopBar = ({ rightLabel }: { rightLabel: string }) => (
    <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 20px", minHeight: 48 }}>
      <BackButton />
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>{rightLabel}</span>
        <HeaderIcons />
      </div>
    </header>
  );

  // ── NoteBlock Renderer ──

  const NoteBlockRenderer = ({ blocks, segments }: { blocks: NoteBlock[]; segments: TranscriptSegment[] }) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {blocks.map((block) => (
        <div key={block.id} style={block.type === "user" ? {
          color: "var(--text-primary)",
          fontSize: "var(--size-base)",
          lineHeight: 1.7,
        } : {
          color: "var(--text-secondary)",
          fontSize: "var(--size-sm)",
          lineHeight: 1.7,
          borderLeft: "2px solid var(--gold)",
          paddingLeft: 12,
          fontStyle: "italic",
        }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
            <div style={{ flex: 1, whiteSpace: "pre-wrap" }}>{block.content}</div>
            {block.type === "ai" && block.sourceSegmentIds && block.sourceSegmentIds.length > 0 && (
              <button
                onClick={() => jumpToSource(block.sourceSegmentIds!)}
                title={t("meetings.view_source")}
                style={{
                  flexShrink: 0,
                  background: "none",
                  border: "none",
                  color: "var(--gold)",
                  cursor: "pointer",
                  padding: 2,
                  opacity: 0.7,
                  transition: "var(--transition-fast)",
                }}
                onMouseEnter={(e) => { e.currentTarget.style.opacity = "1"; }}
                onMouseLeave={(e) => { e.currentTarget.style.opacity = "0.7"; }}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </button>
            )}
          </div>
          {block.type === "ai" && (
            <span style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)", marginTop: 2, display: "block" }}>
              {t("meetings.ai_added")}
            </span>
          )}
        </div>
      ))}
    </div>
  );

  // ── Recipe Dropdown ──

  const RecipeDropdown = ({ note }: { note: MeetingNote }) => {
    const allRecipes = [...BUILTIN_RECIPES, ...customRecipes];
    if (!showRecipeDropdown) return null;
    return (
      <div style={{
        position: "absolute", top: "100%", right: 0, marginTop: 4, zIndex: 100,
        background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: "var(--radius-md)",
        boxShadow: "var(--shadow-md)", minWidth: 200, overflow: "hidden",
      }}>
        {allRecipes.map(recipe => (
          <button
            key={recipe.id}
            onClick={() => applyRecipe(recipe, note)}
            style={{
              width: "100%", padding: "10px 14px", textAlign: "left",
              background: "transparent", border: "none", cursor: "pointer",
              fontSize: "var(--size-sm)", color: "var(--text-primary)",
              display: "flex", alignItems: "center", gap: 8,
              transition: "var(--transition-fast)",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-surface-alt)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
          >
            {recipe.icon && <span>{recipe.icon}</span>}
            <span>{recipe.name}</span>
          </button>
        ))}
        <div style={{ borderTop: "1px solid var(--border)" }}>
          <button
            onClick={() => { setShowRecipeDropdown(false); setShowRecipeModal(true); }}
            style={{
              width: "100%", padding: "10px 14px", textAlign: "left",
              background: "transparent", border: "none", cursor: "pointer",
              fontSize: "var(--size-sm)", color: "var(--gold)",
              transition: "var(--transition-fast)",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-surface-alt)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
          >
            + {t("meetings.new_recipe")}
          </button>
        </div>
      </div>
    );
  };

  // ══════════════════════════════════════════════════════════════
  // ── VIEWS ──
  // ══════════════════════════════════════════════════════════════

  // ── Cross-meeting Chat View ──
  if (view === "chat") {
    return (
      <div style={{ display: "flex", flexDirection: "column", height: "100%", background: "var(--bg-base)" }}>
        <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 20px", minHeight: 48, borderBottom: "1px solid var(--border)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <BackButton onClick={goToList} />
            <span style={{ fontSize: "var(--size-sm)", fontWeight: 600, color: "var(--text-primary)" }}>{t("meetings.cross_chat")}</span>
          </div>
          <span style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)" }}>{notes.length} meetings</span>
        </header>

        {/* Messages */}
        <div style={{ flex: 1, overflowY: "auto", padding: "20px 24px", display: "flex", flexDirection: "column", gap: 16 }}>
          {chatMessages.length === 0 && (
            <div style={{ textAlign: "center", padding: "var(--space-2xl) 0", color: "var(--text-disabled)" }}>
              <p style={{ fontSize: "var(--size-sm)", marginBottom: 4 }}>{t("meetings.cross_chat")}</p>
              <p style={{ fontSize: "var(--size-xs)" }}>Ask questions across {notes.length} meetings</p>
            </div>
          )}
          {chatMessages.map((msg, i) => (
            <div key={i} style={{
              alignSelf: msg.role === "user" ? "flex-end" : "flex-start",
              maxWidth: "80%",
              padding: "10px 14px",
              borderRadius: "var(--radius-md)",
              background: msg.role === "user" ? "var(--gold)" : "var(--bg-surface)",
              color: msg.role === "user" ? "var(--bg-base)" : "var(--text-primary)",
              fontSize: "var(--size-sm)",
              lineHeight: 1.6,
              border: msg.role === "assistant" ? "1px solid var(--border)" : "none",
            }}>
              <div style={{ whiteSpace: "pre-wrap" }}>{msg.content}</div>
              {msg.citations && msg.citations.length > 0 && (
                <div style={{ marginTop: 8, display: "flex", flexWrap: "wrap", gap: 4 }}>
                  {msg.citations.map((c, ci) => (
                    <button
                      key={ci}
                      onClick={() => {
                        const note = notes.find(n => n.id === c.noteId);
                        if (note) openDetail(note);
                      }}
                      style={{
                        fontSize: "var(--size-xs)", padding: "2px 8px", background: "var(--bg-surface-alt)",
                        border: "1px solid var(--border)", borderRadius: "var(--radius-sm)",
                        color: "var(--gold)", cursor: "pointer",
                      }}
                    >
                      {c.noteTitle}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
          {chatProcessing && (
            <div style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)", fontStyle: "italic" }}>Thinking...</div>
          )}
        </div>

        {/* Input */}
        <div style={{ padding: "12px 20px", borderTop: "1px solid var(--border)", display: "flex", gap: 8 }}>
          <input
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendChatMessage(); } }}
            placeholder={t("meetings.chat_placeholder")}
            style={{
              flex: 1, padding: "10px 14px", background: "var(--bg-input)", border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--size-sm)", outline: "none",
            }}
          />
          <button
            onClick={sendChatMessage}
            disabled={chatProcessing || !chatInput.trim()}
            style={{
              padding: "10px 16px", background: "var(--gold)", color: "var(--bg-base)",
              border: "none", borderRadius: "var(--radius-md)", cursor: "pointer",
              fontWeight: 500, fontSize: "var(--size-sm)", opacity: chatProcessing || !chatInput.trim() ? 0.5 : 1,
            }}
          >
            {t("meetings.send")}
          </button>
        </div>
      </div>
    );
  }

  // ── Recording View ──
  if (view === "recording") {
    return (
      <div style={{ display: "flex", flexDirection: "column", height: "100%", background: "var(--bg-base)" }}>
        {/* Minimal top-left: back button */}
        <div style={{ padding: "12px 20px", display: "flex", alignItems: "center", gap: 8 }}>
          <BackButton />
        </div>

        {/* Main content area — centered, max-width like Granola */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", maxWidth: 720, width: "100%", margin: "0 auto", padding: "0 24px" }}>
          {/* Title */}
          <h2 style={{ fontSize: "var(--size-xl)", fontWeight: 600, color: "var(--text-primary)", margin: "0 0 12px", lineHeight: 1.3 }}>
            {t("meetings.new_meeting")}
          </h2>

          {/* Metadata pills */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 24 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "4px 10px", fontSize: "var(--size-xs)", color: "var(--text-secondary)", border: "1px solid var(--border)", borderRadius: "var(--radius-full)" }}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
              Today
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "4px 10px", fontSize: "var(--size-xs)", color: "var(--text-secondary)", border: "1px solid var(--border)", borderRadius: "var(--radius-full)" }}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
              Me
            </span>
            {recording && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "4px 10px", fontSize: "var(--size-xs)", color: "var(--status-error)", fontFamily: "var(--font-mono)", fontWeight: 500 }}>
                {formatDuration(recordingTime)}
              </span>
            )}
          </div>

          {/* Note area — full height, clean */}
          <div style={{ flex: 1, overflowY: "auto" }}>
            <textarea
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder={t("meetings.write_placeholder")}
              autoFocus
              style={{ width: "100%", height: "100%", minHeight: 200, background: "transparent", border: "none", outline: "none", resize: "none", fontSize: "var(--size-base)", color: "var(--text-primary)", fontFamily: "var(--font-sans)", lineHeight: 1.7 }}
            />
          </div>

          {/* Generate notes button — above toolbar */}
          <div style={{ display: "flex", justifyContent: "center", padding: "12px 0" }}>
            <button
              onClick={stopRecording}
              disabled={processing}
              style={{
                display: "inline-flex", alignItems: "center", gap: 6, padding: "10px 24px",
                background: "var(--gold)", color: "var(--bg-base)", border: "none",
                borderRadius: "var(--radius-full)", fontSize: "var(--size-sm)", fontWeight: 600,
                cursor: processing ? "not-allowed" : "pointer", opacity: processing ? 0.6 : 1,
                transition: "var(--transition-fast)", boxShadow: "0 2px 8px rgba(201,168,76,0.3)",
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
              </svg>
              {processing ? t("meetings.processing") : "Generate notes"}
            </button>
          </div>
        </div>

        {/* Bottom toolbar — full width, dark bar */}
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "10px 20px", margin: "0 20px 16px",
          background: "var(--bg-surface)", border: "1px solid var(--border)",
          borderRadius: "var(--radius-lg)",
        }}>
          {/* Left: mic + resume/recording status */}
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div className={recording ? "animate-pulse" : ""} style={{ display: "flex", alignItems: "center", gap: 2 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--gold)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" /><path d="M19 10v2a7 7 0 01-14 0v-2" />
              </svg>
            </div>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="var(--text-disabled)" strokeWidth="2"><path d="M18 15l-6-6-6 6"/></svg>
            <span style={{ fontSize: "var(--size-xs)", color: "var(--gold)", fontWeight: 500 }}>
              {recording ? t("meetings.recording") : "Resume"}
            </span>
          </div>

          {/* Center: transcript toggle / chat-like input area */}
          <button
            onClick={() => setShowInlineTranscript(!showInlineTranscript)}
            style={{
              flex: "0 1 300px", padding: "6px 14px", textAlign: "left",
              background: showInlineTranscript ? "rgba(201,168,76,0.08)" : "var(--bg-base)",
              border: showInlineTranscript ? "1px solid var(--gold-dim)" : "1px solid var(--border)",
              borderRadius: "var(--radius-md)", cursor: "pointer",
              fontSize: "var(--size-xs)", color: "var(--text-disabled)",
              transition: "var(--transition-fast)",
            }}
          >
            {showInlineTranscript ? "Hide transcript" : "Show transcript..."}
          </button>

          {/* Right: action shortcut */}
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "4px 10px", fontSize: "var(--size-xs)", color: "var(--text-secondary)", background: "var(--bg-base)", border: "1px solid var(--border)", borderRadius: "var(--radius-md)" }}>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="var(--gold)" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M9 12l2 2 4-4" /></svg>
              {t("meetings.draft_email")}
            </span>
          </div>
        </div>

        {/* Inline transcript overlay (slides up from bottom when toggled) */}
        {showInlineTranscript && liveTranscript && (
          <div style={{
            position: "absolute", bottom: 80, left: 20, right: 20,
            maxHeight: "40%", overflowY: "auto",
            background: "var(--bg-surface)", border: "1px solid var(--border)",
            borderRadius: "var(--radius-lg)", padding: "16px 24px",
            boxShadow: "var(--shadow-lg)",
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <span style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)", fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.06em" }}>Live Transcript</span>
              <button onClick={() => setShowInlineTranscript(false)} style={{ background: "none", border: "none", color: "var(--text-disabled)", cursor: "pointer", padding: 2 }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
              </button>
            </div>
            <div style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)", lineHeight: 1.8, whiteSpace: "pre-wrap" }}>
              {liveTranscript}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── Detail View ──
  if (view === "detail" && selectedNote) {
    const hasEnhanced = selectedNote.noteBlocks.length > 0;
    return (
      <div style={{ display: "flex", flexDirection: "column", height: "100%", background: "var(--bg-base)" }}>
        <TopBar rightLabel={formatDate(selectedNote.created_at)} />

        <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "0 20px 20px", overflow: "hidden" }}>
          <div className="animate-fadeIn" style={{ flex: 1, display: "flex", flexDirection: "column", background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: "var(--radius-lg)", overflow: "hidden" }}>
            {/* Card header */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "32px 40px 0" }}>
              <h2 style={{ fontSize: "var(--size-lg)", fontWeight: 600, color: "var(--text-primary)", margin: 0 }}>
                {selectedNote.title}
              </h2>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>{selectedNote.duration}</span>
                {/* Recipe button */}
                <div style={{ position: "relative" }}>
                  <button
                    onClick={() => setShowRecipeDropdown(!showRecipeDropdown)}
                    style={{ ...iconBtnStyle, color: "var(--gold)", borderColor: "var(--gold)" }}
                    title={t("meetings.recipes")}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 2L2 7l10 5 10-5-10-5z" /><path d="M2 17l10 5 10-5" /><path d="M2 12l10 5 10-5" />
                    </svg>
                  </button>
                  <RecipeDropdown note={selectedNote} />
                </div>
                {/* Enhance button */}
                {!selectedNote.enhancedAt && selectedNote.noteContent.trim() && (
                  <button
                    onClick={() => enhanceNote(selectedNote)}
                    disabled={enhancing}
                    style={{ fontSize: "var(--size-xs)", padding: "4px 10px", background: "var(--gold)", color: "var(--bg-base)", border: "none", borderRadius: "var(--radius-md)", cursor: enhancing ? "not-allowed" : "pointer", fontWeight: 500, opacity: enhancing ? 0.6 : 1 }}
                  >
                    {enhancing ? t("meetings.enhancing") : t("meetings.enhance_notes")}
                  </button>
                )}
                {selectedNote.enhancedAt && (
                  <button
                    onClick={() => enhanceNote(selectedNote)}
                    disabled={enhancing}
                    style={{ fontSize: "var(--size-xs)", padding: "4px 10px", background: "transparent", color: "var(--gold)", border: "1px solid var(--gold)", borderRadius: "var(--radius-md)", cursor: enhancing ? "not-allowed" : "pointer", fontWeight: 500, opacity: enhancing ? 0.6 : 1 }}
                  >
                    {enhancing ? t("meetings.enhancing") : t("meetings.re_enhance")}
                  </button>
                )}
              </div>
            </div>

            {/* Tab row */}
            <div style={{ padding: "16px 40px 0" }}>
              <TabRow showEnhanced={hasEnhanced} />
            </div>

            {/* Tab content */}
            <div style={{ flex: 1, overflowY: "auto", padding: "16px 40px 32px" }}>
              {activeTab === "note" && (
                <textarea
                  value={noteContent}
                  onChange={(e) => {
                    setNoteContent(e.target.value);
                    const updated = { ...selectedNote, noteContent: e.target.value };
                    setSelectedNote(updated);
                    setNotes(prev => prev.map(n => n.id === selectedNote.id ? updated : n));
                  }}
                  placeholder={t("meetings.write_placeholder")}
                  style={{ width: "100%", height: "100%", minHeight: 200, background: "transparent", border: "none", outline: "none", resize: "none", fontSize: "var(--size-base)", color: "var(--text-primary)", fontFamily: "var(--font-sans)", lineHeight: 1.6 }}
                />
              )}

              {activeTab === "enhanced" && (
                <div>
                  {enhancing && (
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16, color: "var(--gold)", fontSize: "var(--size-sm)" }}>
                      <div className="animate-pulse" style={{ width: 8, height: 8, borderRadius: "var(--radius-full)", background: "var(--gold)" }} />
                      {t("meetings.enhancing")}
                    </div>
                  )}
                  {selectedNote.noteBlocks.length > 0 ? (
                    <NoteBlockRenderer blocks={selectedNote.noteBlocks} segments={selectedNote.transcriptSegments} />
                  ) : (
                    <p style={{ fontSize: "var(--size-sm)", color: "var(--text-disabled)", lineHeight: 1.6 }}>
                      {t("meetings.no_user_notes")}
                    </p>
                  )}
                </div>
              )}

              {activeTab === "summary" && (
                <div>
                  <div style={{ borderLeft: "3px solid var(--gold)", paddingLeft: 16, marginBottom: 24 }}>
                    <p style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)", lineHeight: 1.7 }}>
                      {selectedNote.summary}
                    </p>
                  </div>
                  {selectedNote.actionItems && selectedNote.actionItems.length > 0 && (
                    <div>
                      <p style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)", letterSpacing: "0.08em", fontWeight: 500, marginBottom: 12, textTransform: "uppercase" }}>
                        {t("meetings.action_items")}
                      </p>
                      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        {selectedNote.actionItems.map((item, i) => (
                          <label key={i} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: "var(--size-sm)", color: "var(--text-primary)", cursor: "pointer" }}>
                            <span style={{ width: 16, height: 16, flexShrink: 0, border: "1.5px solid var(--border)", borderRadius: "var(--radius-sm)", display: "flex", alignItems: "center", justifyContent: "center", transition: "var(--transition-fast)" }} />
                            {item}
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === "transcript" && (
                <div style={{ background: "var(--bg-base)", borderRadius: "var(--radius-md)", padding: 16 }}>
                  {selectedNote.transcriptSegments.length > 0 ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      {selectedNote.transcriptSegments.map((seg) => (
                        <p
                          key={seg.id}
                          id={`transcript-${seg.id}`}
                          style={{
                            fontSize: "var(--size-sm)",
                            color: "var(--text-primary)",
                            fontFamily: "var(--font-mono)",
                            lineHeight: 1.7,
                            padding: "4px 8px",
                            borderRadius: "var(--radius-sm)",
                            background: highlightedSegments.includes(seg.id) ? "rgba(201,168,76,0.15)" : "transparent",
                            transition: "background 0.3s ease",
                            margin: 0,
                          }}
                        >
                          <span style={{ color: "var(--text-disabled)", fontSize: "var(--size-xs)", marginRight: 8, fontFamily: "var(--font-mono)" }}>
                            {formatTime(seg.startTime)}
                          </span>
                          {seg.text}
                        </p>
                      ))}
                    </div>
                  ) : (
                    <div style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)", fontFamily: "var(--font-mono)", lineHeight: 1.7, whiteSpace: "pre-wrap" }}>
                      {selectedNote.transcript}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Click outside to close recipe dropdown */}
        {showRecipeDropdown && (
          <div style={{ position: "fixed", inset: 0, zIndex: 50 }} onClick={() => setShowRecipeDropdown(false)} />
        )}
      </div>
    );
  }

  // ── List View ──
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", background: "var(--bg-base)" }}>
      {/* Header */}
      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "20px 24px", borderBottom: "1px solid var(--border)" }}>
        <div>
          <h1 style={{ fontSize: "var(--size-lg)", fontWeight: 600, color: "var(--text-primary)", margin: 0, marginBottom: 4 }}>
            {t("meetings.title")}
          </h1>
          <p style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)", margin: 0 }}>
            {t("meetings.desc")}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {notes.length > 0 && (
            <button
              onClick={() => setView("chat")}
              style={{ fontSize: "var(--size-sm)", fontWeight: 500, color: "var(--gold)", border: "1px solid var(--gold)", borderRadius: "var(--radius-md)", background: "transparent", cursor: "pointer", padding: "6px 14px", transition: "var(--transition-fast)" }}
            >
              {t("meetings.cross_chat")}
            </button>
          )}
          <button
            onClick={startRecording}
            style={{ fontSize: "var(--size-sm)", fontWeight: 500, color: "var(--text-primary)", border: "1px solid var(--border)", borderRadius: "var(--radius-md)", background: "transparent", cursor: "pointer", padding: "6px 14px", transition: "var(--transition-fast)" }}
          >
            {t("meetings.new_note")}
          </button>
        </div>
      </header>

      {/* Error */}
      {error && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 24px", background: "rgba(184,68,85,0.08)", color: "var(--status-error)", fontSize: "var(--size-xs)" }}>
          <span>{error}</span>
          <button onClick={() => setError(null)} style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", marginLeft: 8, padding: 2, transition: "var(--transition-fast)" }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </div>
      )}

      <div style={{ flex: 1, overflowY: "auto", padding: "24px" }}>
        {/* Setup card */}
        {notes.length === 0 && !setupDone && (
          <div className="animate-fadeIn" style={{ background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: "var(--radius-lg)", padding: "24px 28px", marginBottom: 24 }}>
            <h2 style={{ fontSize: "var(--size-sm)", fontWeight: 600, color: "var(--text-primary)", margin: 0, marginBottom: 20 }}>
              {t("meetings.setup_title")}
            </h2>

            <div style={{ position: "relative", paddingLeft: 32 }}>
              <div style={{ position: "absolute", left: 11, top: 22, bottom: 22, width: 1, background: "var(--border)" }} />

              {/* Step 1 - Microphone */}
              <div style={{ position: "relative", marginBottom: 16 }}>
                <span style={{ position: "absolute", left: -32, top: 0, width: 22, height: 22, borderRadius: "var(--radius-full)", background: micGranted ? "var(--status-active)" : "var(--bg-surface)", border: micGranted ? "none" : "1px solid var(--border)", display: "flex", alignItems: "center", justifyContent: "center", color: micGranted ? "white" : "var(--text-disabled)", fontSize: "var(--size-xs)", fontWeight: 600 }}>
                  {micGranted ? <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg> : "1"}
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
                        stream.getTracks().forEach((track) => track.stop());
                        setMicGranted(true);
                        setError(null);
                        try { localStorage.setItem("shogun_mic_granted", "true"); } catch {}
                      } catch (err) {
                        console.error("Mic permission error:", err);
                        setError("Please allow SHOGUNAI in System Preferences > Privacy & Security > Microphone, then click Allow Microphone again.");
                        // Open System Preferences - try multiple approaches
                        const prefUrl = "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone";
                        try { await invoke("plugin:shell|open", { path: prefUrl }); } catch {
                          try { const s = await import("@tauri-apps/plugin-shell"); await s.open(prefUrl); } catch {
                            try { await invoke("plugin:shell|execute", { program: "open", args: [prefUrl] }); } catch {
                              window.open(prefUrl);
                            }
                          }
                        }
                      }
                    }}
                    style={{ marginTop: 8, fontSize: "var(--size-sm)", padding: "6px 14px", color: "var(--bg-base)", background: "var(--gold)", borderRadius: "var(--radius-md)", border: "none", cursor: "pointer", fontWeight: 500 }}
                  >Allow Microphone</button>
                )}
              </div>

              {/* Step 2 - Calendar */}
              <div style={{ position: "relative", marginBottom: 16, display: calendarSkipped || calendarConnected ? "none" : "block" }}>
                <span style={{ position: "absolute", left: -32, top: 0, width: 22, height: 22, borderRadius: "var(--radius-full)", border: "1px solid var(--border)", background: "var(--bg-surface)", color: "var(--text-disabled)", fontSize: "var(--size-xs)", fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center" }}>2</span>
                <p style={{ fontSize: "var(--size-sm)", fontWeight: 500, color: "var(--text-primary)", margin: 0 }}>Connect Google Calendar</p>
                <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                  <button onClick={() => { setCalendarSkipped(true); try { localStorage.setItem("shogun_calendar_skipped", "true"); } catch {} }} style={{ fontSize: "var(--size-sm)", padding: "6px 14px", color: "var(--text-secondary)", border: "1px solid var(--border)", borderRadius: "var(--radius-md)", background: "transparent", cursor: "pointer", transition: "var(--transition-fast)" }}>{t("meetings.skip")}</button>
                  <button onClick={handleCalendarConnect} style={{ fontSize: "var(--size-sm)", padding: "6px 14px", color: "var(--bg-base)", background: "var(--gold)", borderRadius: "var(--radius-md)", border: "none", cursor: "pointer", fontWeight: 500, transition: "var(--transition-fast)" }}>Connect</button>
                </div>
              </div>

              {(calendarSkipped || calendarConnected) && (
                <div style={{ position: "relative", marginBottom: 16 }}>
                  <span style={{ position: "absolute", left: -32, top: 0, width: 22, height: 22, borderRadius: "var(--radius-full)", background: calendarConnected ? "var(--status-active)" : "var(--bg-surface)", border: calendarConnected ? "none" : "1px solid var(--border)", display: "flex", alignItems: "center", justifyContent: "center", color: calendarConnected ? "white" : "var(--text-disabled)", fontSize: "var(--size-xs)", fontWeight: 600 }}>
                    {calendarConnected ? <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg> : "2"}
                  </span>
                  <p style={{ fontSize: "var(--size-sm)", fontWeight: 500, color: "var(--text-primary)", margin: 0 }}>Google Calendar {calendarConnected ? "connected" : "skipped"}</p>
                </div>
              )}

              {/* Step 3 - Record */}
              <div style={{ position: "relative" }}>
                <span style={{ position: "absolute", left: -32, top: 0, width: 22, height: 22, borderRadius: "var(--radius-full)", border: "1px solid var(--border)", background: "var(--bg-surface)", color: "var(--text-disabled)", fontSize: "var(--size-xs)", fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center" }}>3</span>
                <p style={{ fontSize: "var(--size-sm)", fontWeight: 500, color: "var(--text-primary)", margin: 0 }}>{t("meetings.step_record")}</p>
                <div style={{ marginTop: 10 }}>
                  <button onClick={startRecording} style={{ fontSize: "var(--size-sm)", padding: "6px 14px", color: "var(--bg-base)", background: "var(--gold)", borderRadius: "var(--radius-md)", border: "none", cursor: "pointer", fontWeight: 500, transition: "var(--transition-fast)" }}>{t("meetings.try_it")}</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Empty state after setup */}
        {notes.length === 0 && setupDone && (
          <div style={{ textAlign: "center", padding: "var(--space-2xl) var(--space-lg)", color: "var(--text-secondary)" }}>
            <p style={{ fontSize: "var(--size-sm)", marginBottom: 8 }}>{t("meetings.no_notes_yet")}</p>
            <p style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)", marginBottom: "var(--space-lg)" }}>Click "+ New Note" to start recording, or meetings will be detected automatically.</p>
            <button onClick={startRecording} style={{ fontSize: "var(--size-sm)", padding: "8px 20px", background: "var(--gold)", color: "var(--bg-base)", border: "none", borderRadius: "var(--radius-md)", cursor: "pointer", fontWeight: 500 }}>Start Recording</button>
          </div>
        )}

        {/* Notes list */}
        {notes.length > 0 && (
          <div>
            <p style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)", letterSpacing: "0.08em", fontWeight: 500, marginBottom: 12, textTransform: "uppercase" }}>
              {t("meetings.recent")}
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {notes.map((note) => (
                <button
                  key={note.id}
                  onClick={() => openDetail(note)}
                  style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", textAlign: "left", background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: "var(--radius-md)", cursor: "pointer", transition: "var(--transition-fast)" }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-surface-alt)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = "var(--bg-surface)"; }}
                >
                  <div>
                    <p style={{ fontSize: "var(--size-sm)", fontWeight: 500, color: "var(--text-primary)", margin: 0 }}>{note.title}</p>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
                      <span style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>{formatDate(note.created_at)} &middot; {note.duration}</span>
                      {note.enhancedAt && (
                        <span style={{ fontSize: "var(--size-xs)", color: "var(--gold)", fontWeight: 500 }}>Enhanced</span>
                      )}
                    </div>
                  </div>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: "var(--text-disabled)", flexShrink: 0 }}>
                    <path d="M9 18l6-6-6-6" />
                  </svg>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Calendar modal */}
      {showCalendarModal && (
        <>
          <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 9998 }} onClick={() => setShowCalendarModal(false)} />
          <div style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)", zIndex: 9999, width: 500, background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: "var(--radius-lg)", boxShadow: "var(--shadow-lg)", padding: "var(--space-xl)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-lg)" }}>
              <span style={{ fontSize: "var(--size-lg)", fontWeight: 600, color: "var(--text-primary)" }}>Connect Google Calendar</span>
              <button onClick={() => setShowCalendarModal(false)} style={{ background: "none", border: "none", color: "var(--text-disabled)", fontSize: 20, cursor: "pointer" }}>x</button>
            </div>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 12 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0, marginTop: 2, color: "var(--text-secondary)" }}><path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
              <span style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)", lineHeight: 1.5 }}>You'll sign in on Google Calendar's page and return here when done.</span>
            </div>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 24 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0, marginTop: 2, color: "var(--text-secondary)" }}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
              <span style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)", lineHeight: 1.5 }}>Your data is used only for meeting reminders. We never store your calendar data.</span>
            </div>
            <button onClick={handleCalendarOAuth} style={{ width: "100%", padding: "12px", background: "white", color: "#1a1a1a", border: "none", borderRadius: "var(--radius-md)", fontSize: "var(--size-sm)", fontWeight: 600, cursor: "pointer" }}>
              Continue to Google Calendar
            </button>
          </div>
        </>
      )}

      {/* New Recipe modal */}
      {showRecipeModal && (
        <>
          <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 9998 }} onClick={() => setShowRecipeModal(false)} />
          <div style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)", zIndex: 9999, width: 500, background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: "var(--radius-lg)", boxShadow: "var(--shadow-lg)", padding: "var(--space-xl)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-lg)" }}>
              <span style={{ fontSize: "var(--size-lg)", fontWeight: 600, color: "var(--text-primary)" }}>{t("meetings.new_recipe")}</span>
              <button onClick={() => setShowRecipeModal(false)} style={{ background: "none", border: "none", color: "var(--text-disabled)", fontSize: 20, cursor: "pointer" }}>x</button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div>
                <label style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", display: "block", marginBottom: 4 }}>{t("meetings.recipe_name")}</label>
                <input
                  value={newRecipeName}
                  onChange={(e) => setNewRecipeName(e.target.value)}
                  placeholder="e.g., Sprint Retro Summary"
                  style={{ width: "100%", padding: "10px 14px", background: "var(--bg-input)", border: "1px solid var(--border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--size-sm)", outline: "none" }}
                />
              </div>
              <div>
                <label style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", display: "block", marginBottom: 4 }}>{t("meetings.recipe_prompt")}</label>
                <textarea
                  value={newRecipePrompt}
                  onChange={(e) => setNewRecipePrompt(e.target.value)}
                  placeholder="Describe how the meeting notes should be transformed..."
                  rows={4}
                  style={{ width: "100%", padding: "10px 14px", background: "var(--bg-input)", border: "1px solid var(--border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--size-sm)", outline: "none", resize: "vertical", fontFamily: "var(--font-sans)" }}
                />
              </div>
              <button
                onClick={saveCustomRecipe}
                disabled={!newRecipeName.trim() || !newRecipePrompt.trim()}
                style={{ width: "100%", padding: "10px", background: "var(--gold)", color: "var(--bg-base)", border: "none", borderRadius: "var(--radius-md)", fontSize: "var(--size-sm)", fontWeight: 600, cursor: "pointer", opacity: !newRecipeName.trim() || !newRecipePrompt.trim() ? 0.5 : 1 }}
              >
                {t("meetings.recipe_save")}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default MeetingNotesPage;
