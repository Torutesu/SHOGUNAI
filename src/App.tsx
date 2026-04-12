import { useState, useEffect, useCallback, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { LanguageToggle } from "./i18n";
import Sidebar, { type Page as SidebarPage } from "./components/Sidebar";
import HomePage from "./components/HomePage";
import type { Message } from "./hooks/useChat";
import SearchBar, { type SearchMode } from "./components/SearchBar";
import CaptureList from "./components/CaptureList";
import CaptureDetail from "./components/CaptureDetail";
import MeetingNotesPage from "./components/MeetingNotesPage";
import AgentsPage from "./components/AgentsPage";
import MemoryPage from "./components/MemoryPage";
import RoutinesPage from "./components/RoutinesPage";
import SettingsPage from "./components/SettingsPage";
import CommandPalette from "./components/CommandPalette";
import OnboardingScreen from "./components/OnboardingScreen";
import AuthScreen from "./components/AuthScreen";

type Page = "auth" | "thread" | "search" | "agents" | "memory" | "meetings" | "routines" | "settings" | "detail" | "onboarding";

interface Capture {
  id: number;
  app_name: string;
  window_title: string;
  content: string;
  captured_at: string;
}

interface AuthState {
  is_authenticated: boolean;
  user_id: string | null;
  email: string | null;
}

interface Thread {
  id: string;
  title: string;
  messages: Message[];
  starred?: boolean;
}

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function App() {
  const [page, setPage] = useState<Page>("thread");
  const [authState, setAuthState] = useState<AuthState | null>(null);
  const [query, setQuery] = useState("");
  const [captures, setCaptures] = useState<Capture[]>([]);
  const [selectedCapture, setSelectedCapture] = useState<Capture | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [searchMode, setSearchMode] = useState<SearchMode>("local");
  const [showSettings, setShowSettings] = useState(false);
  const [settingsInitialSection, setSettingsInitialSection] = useState<string | undefined>();
  const [sidebarVisible, setSidebarVisible] = useState(true);
  const [pageKey, setPageKey] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const PAGE_SIZE = 50;

  // Thread management
  const [threads, setThreads] = useState<Thread[]>(() => {
    try {
      const saved = localStorage.getItem("shogun_threads");
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });
  const [activeThreadId, setActiveThreadId] = useState<string>(() => {
    try {
      return localStorage.getItem("shogun_active_thread") || "";
    } catch {
      return "";
    }
  });

  // Persist threads to localStorage
  useEffect(() => {
    try {
      localStorage.setItem("shogun_threads", JSON.stringify(threads));
    } catch {}
  }, [threads]);

  useEffect(() => {
    try {
      localStorage.setItem("shogun_active_thread", activeThreadId);
    } catch {}
  }, [activeThreadId]);

  const activeThread = threads.find((t) => t.id === activeThreadId);

  const createNewThread = useCallback(() => {
    const id = generateId();
    const newThread: Thread = { id, title: "New Chat", messages: [] };
    setThreads((prev) => [newThread, ...prev]);
    setActiveThreadId(id);
    return id;
  }, []);

  const handleNewThread = useCallback(() => {
    createNewThread();
    setPage("thread");
  }, [createNewThread]);

  const handleSelectThread = useCallback((id: string) => {
    setActiveThreadId(id);
    setPage("thread");
  }, []);

  const handleDeleteThread = useCallback((id: string) => {
    setThreads((prev) => prev.filter((t) => t.id !== id));
    // If we deleted the active thread, switch to another or create new
    if (id === activeThreadId) {
      setThreads((prev) => {
        if (prev.length > 0) {
          setActiveThreadId(prev[0].id);
        } else {
          const newId = generateId();
          setActiveThreadId(newId);
          return [{ id: newId, title: "New Chat", messages: [] }];
        }
        return prev;
      });
    }
  }, [activeThreadId]);

  const handleMessagesChange = useCallback((newMessages: Message[]) => {
    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThreadId ? { ...t, messages: newMessages } : t,
      ),
    );
  }, [activeThreadId]);

  const handleTitleChange = useCallback((title: string) => {
    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThreadId ? { ...t, title } : t,
      ),
    );
  }, [activeThreadId]);

  const handleToggleStar = useCallback(() => {
    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThreadId ? { ...t, starred: !t.starred } : t,
      ),
    );
  }, [activeThreadId]);

  // Ensure there's always an active thread when on thread page
  useEffect(() => {
    if (page === "thread" && !activeThread) {
      createNewThread();
    }
  }, [page, activeThread, createNewThread]);

  // Initialize
  useEffect(() => {
    invoke<AuthState>("try_restore_session")
      .then((state) => {
        setAuthState(state);
        if (state.is_authenticated) {
          checkAccessibility();
        } else {
          invoke<{ api_url: string | null }>("get_auth_state").then((s) => {
            if (s.api_url) {
              setPage("auth");
            } else {
              setAuthState({ is_authenticated: true, user_id: "local", email: null });
              checkAccessibility();
            }
          });
        }
      })
      .catch(() => {
        setAuthState({ is_authenticated: true, user_id: "local", email: null });
        checkAccessibility();
      });

    function checkAccessibility() {
      invoke<boolean>("check_accessibility")
        .then((granted) => {
          setPage(granted ? "thread" : "onboarding");
          setInitialized(true);
        })
        .catch(() => {
          setPage("onboarding");
          setInitialized(true);
        });
    }

    // Global shortcut
    import("@tauri-apps/plugin-global-shortcut")
      .then(({ register }) => {
        import("@tauri-apps/api/webviewWindow").then(({ getCurrentWebviewWindow }) => {
          register("CommandOrControl+Shift+S", async () => {
            const win = getCurrentWebviewWindow();
            await win.show();
            await win.setFocus();
          }).catch(() => {});
        });
      })
      .catch(() => {});
  }, []);

  // Page history for back/forward
  const pageHistoryRef = useRef<Page[]>(["thread"]);
  const historyIndexRef = useRef(0);
  // Track page history for ⌘[/⌘] navigation
  useEffect(() => {
    const h = pageHistoryRef.current;
    if (h[historyIndexRef.current] !== page) {
      const trimmed = h.slice(0, historyIndexRef.current + 1);
      trimmed.push(page);
      pageHistoryRef.current = trimmed;
      historyIndexRef.current = trimmed.length - 1;
    }
  }, [page]);

  // Keyboard shortcuts — all configurable
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const meta = e.metaKey || e.ctrlKey;

      // ⌘K or ⌘Space — Search / Command Palette
      if (meta && (e.key === "k" || e.key === " ")) {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
        return;
      }

      // ⌘, — Settings
      if (meta && e.key === ",") {
        e.preventDefault();
        setShowSettings(true);
        return;
      }

      // ⌘N — New Chat
      if (meta && e.key === "n") {
        e.preventDefault();
        handleNewThread();
        return;
      }

      // ⌘S — Toggle Sidebar
      if (meta && e.key === "s") {
        e.preventDefault();
        setSidebarVisible((v) => !v);
        return;
      }

      // ⌘[ — Go Back
      if (meta && e.key === "[") {
        e.preventDefault();
        if (historyIndexRef.current > 0) {
          historyIndexRef.current -= 1;
          setPage(pageHistoryRef.current[historyIndexRef.current]);
        }
        return;
      }

      // ⌘] — Go Forward
      if (meta && e.key === "]") {
        e.preventDefault();
        if (historyIndexRef.current < pageHistoryRef.current.length - 1) {
          historyIndexRef.current += 1;
          setPage(pageHistoryRef.current[historyIndexRef.current]);
        }
        return;
      }

      // Escape — close overlays / go back
      if (e.key === "Escape") {
        if (showSettings) {
          setShowSettings(false);
        } else if (commandPaletteOpen) {
          setCommandPaletteOpen(false);
        } else if (page === "detail") {
          setPage("search");
          setSelectedCapture(null);
        } else if (page === "agents" || page === "meetings" || page === "memory" || page === "routines") {
          setPage("thread");
        }
        return;
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [page, commandPaletteOpen, showSettings, handleNewThread]);

  // Check if semantic search is available (API URL configured + authenticated)
  const apiUrl = import.meta.env.VITE_API_URL || "";
  const semanticAvailable = !!apiUrl && !!authState?.is_authenticated && authState?.user_id !== "local";
  const searchAbortRef = useRef<AbortController | null>(null);

  // Semantic search via cloud API
  const searchSemantic = useCallback(async (q: string, append = false) => {
    if (!apiUrl) return;
    searchAbortRef.current?.abort();
    searchAbortRef.current = new AbortController();
    setSearchLoading(true);
    try {
      const token = await invoke<string>("get_access_token").catch(() => "");
      const offset = append ? captures.length : 0;
      const resp = await fetch(
        `${apiUrl}/search?q=${encodeURIComponent(q)}&mode=semantic&limit=${PAGE_SIZE}&offset=${offset}`,
        { headers: { Authorization: `Bearer ${token}` }, signal: searchAbortRef.current.signal },
      );
      if (!resp.ok) throw new Error(`Search API error: ${resp.status}`);
      const data = await resp.json();
      const results: Capture[] = (data.results ?? []).map((r: any) => ({
        id: r.id ?? r.local_id ?? 0,
        app_name: r.app_name ?? "",
        window_title: r.window_title ?? "",
        content: r.content ?? "",
        captured_at: r.captured_at ?? "",
      }));
      if (append) {
        setCaptures((prev) => [...prev, ...results]);
      } else {
        setCaptures(results);
      }
      setHasMore(results.length >= PAGE_SIZE);
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      console.error("Semantic search failed, falling back to local:", e);
      search(q, append);
    } finally {
      setSearchLoading(false);
    }
  }, [apiUrl, captures.length]);

  // Local text search
  const search = useCallback(async (q: string, append = false) => {
    setSearchLoading(true);
    try {
      const offset = append ? captures.length : 0;
      const results = await invoke<Capture[]>("search_captures", { query: q, limit: PAGE_SIZE, offset });
      if (append) {
        setCaptures((prev) => [...prev, ...results]);
      } else {
        setCaptures(results);
      }
      setHasMore(results.length >= PAGE_SIZE);
    } catch (e) {
      console.error("Search failed:", e);
    } finally {
      setSearchLoading(false);
    }
  }, [captures.length]);

  // Hybrid search: local first, then merge semantic results
  const searchHybrid = useCallback(async (q: string, append = false) => {
    searchAbortRef.current?.abort();
    searchAbortRef.current = new AbortController();
    const signal = searchAbortRef.current.signal;
    setSearchLoading(true);
    try {
      const offset = append ? captures.length : 0;
      // Start both searches in parallel
      const [localResults, semanticResp] = await Promise.allSettled([
        invoke<Capture[]>("search_captures", { query: q, limit: PAGE_SIZE, offset }),
        (async () => {
          if (!apiUrl) return [];
          const token = await invoke<string>("get_access_token").catch(() => "");
          const resp = await fetch(
            `${apiUrl}/search?q=${encodeURIComponent(q)}&mode=semantic&limit=${PAGE_SIZE}&offset=${offset}`,
            { headers: { Authorization: `Bearer ${token}` }, signal },
          );
          if (!resp.ok) return [];
          const data = await resp.json();
          return (data.results ?? []).map((r: any) => ({
            id: r.id ?? r.local_id ?? 0,
            app_name: r.app_name ?? "",
            window_title: r.window_title ?? "",
            content: r.content ?? "",
            captured_at: r.captured_at ?? "",
          }));
        })(),
      ]);

      const local = localResults.status === "fulfilled" ? localResults.value : [];
      const semantic = semanticResp.status === "fulfilled" ? semanticResp.value : [];

      // Merge: local first, then semantic results not already present
      const seenIds = new Set(local.map((c: Capture) => c.id));
      const merged = [...local, ...semantic.filter((c: Capture) => !seenIds.has(c.id))];

      if (append) {
        setCaptures((prev) => [...prev, ...merged]);
      } else {
        setCaptures(merged);
      }
      setHasMore(merged.length >= PAGE_SIZE);
    } catch (e) {
      console.error("Hybrid search failed:", e);
    } finally {
      setSearchLoading(false);
    }
  }, [apiUrl, captures.length]);

  const loadRecent = useCallback(async (append = false) => {
    setSearchLoading(true);
    try {
      const offset = append ? captures.length : 0;
      const results = await invoke<Capture[]>("get_recent_captures", { limit: PAGE_SIZE, offset });
      if (append) {
        setCaptures((prev) => [...prev, ...results]);
      } else {
        setCaptures(results);
      }
      setHasMore(results.length >= PAGE_SIZE);
    } catch (e) {
      console.error("Load recent failed:", e);
    } finally {
      setSearchLoading(false);
    }
  }, [captures.length]);

  // Dispatch search based on mode
  const dispatchSearch = useCallback((q: string, append = false) => {
    if (searchMode === "semantic") return searchSemantic(q, append);
    if (searchMode === "hybrid") return searchHybrid(q, append);
    return search(q, append);
  }, [searchMode, search, searchSemantic, searchHybrid]);

  const handleLoadMore = useCallback(() => {
    if (query.trim()) {
      dispatchSearch(query, true);
    } else {
      loadRecent(true);
    }
  }, [query, dispatchSearch, loadRecent]);

  useEffect(() => {
    if (page !== "search") return;
    if (query.trim()) {
      const timer = setTimeout(() => dispatchSearch(query), 200);
      return () => clearTimeout(timer);
    } else {
      loadRecent();
    }
  }, [query, dispatchSearch, loadRecent, page, searchMode]);

  // Poll status
  useEffect(() => {
    if (!initialized) return;
    const refresh = () => {
      invoke<boolean>("get_capture_status").then(setIsCapturing).catch(() => {});
    };
    refresh();
    const interval = setInterval(refresh, 3000);
    return () => clearInterval(interval);
  }, [initialized]);

  const handleAuth = (state: AuthState) => {
    setAuthState(state);
    invoke<boolean>("check_accessibility")
      .then((granted) => {
        setPage(granted ? "thread" : "onboarding");
        setInitialized(true);
      })
      .catch(() => {
        setPage("onboarding");
        setInitialized(true);
      });
  };

  const handleSignOut = async () => {
    try { await invoke("sign_out"); } catch { /* ignore */ }
    setAuthState({ is_authenticated: false, user_id: null, email: null });
    setPage("auth");
  };

  // Auth screen
  if (page === "auth" || !authState?.is_authenticated) {
    return (
      <>
        <AuthScreen onAuth={handleAuth} />
        <LanguageToggle />
      </>
    );
  }

  // Onboarding
  if (page === "onboarding") {
    return (
      <>
        <OnboardingScreen
          onContinue={() => {
            setPage("thread");
            setInitialized(true);
            invoke<boolean>("check_accessibility").catch(() => {});
          }}
        />
        <LanguageToggle />
      </>
    );
  }

  // Build thread list for sidebar (most recent first, max 20)
  const sidebarThreads = threads
    .filter((t) => t.messages.length > 0)
    .slice(0, 20)
    .map((t) => ({ id: t.id, title: t.title, starred: t.starred }));

  // Main app
  return (
    <div className="flex h-full" style={{ background: "var(--bg-base)" }}>
      {/* Sidebar with animated collapse */}
      <div
        className="sidebar-transition"
        style={{
          width: sidebarVisible ? 240 : 0,
          minWidth: sidebarVisible ? 240 : 0,
          opacity: sidebarVisible ? 1 : 0,
          overflow: "hidden",
        }}
      >
      <Sidebar
        currentPage={page as SidebarPage}
        onNavigate={(p) => {
          setPage(p);
          setSelectedCapture(null);
          setPageKey((k) => k + 1);
        }}
        isCapturing={isCapturing}
        email={authState.email}
        onSignOut={handleSignOut}
        threads={sidebarThreads}
        activeThreadId={activeThreadId}
        onSelectThread={handleSelectThread}
        onNewThread={handleNewThread}
        onDeleteThread={handleDeleteThread}
        onOpenSettings={() => setShowSettings(true)}
        onOpenSearch={() => setCommandPaletteOpen(true)}
      />
      </div>

      <main className="flex-1 flex flex-col overflow-hidden">
        {page === "thread" && activeThread && (
          <HomePage
            messages={activeThread.messages}
            onMessagesChange={handleMessagesChange}
            threadTitle={activeThread.title}
            onTitleChange={handleTitleChange}
            onOpenSettings={() => setShowSettings(true)}
            onOpenSettingsSection={(section) => {
              setSettingsInitialSection(section);
              setShowSettings(true);
            }}
            threads={sidebarThreads}
            onSelectThread={handleSelectThread}
            starred={activeThread.starred || false}
            onToggleStar={handleToggleStar}
          />
        )}

        {page === "search" && !selectedCapture && (
          <>
            <SearchBar
              query={query}
              onQueryChange={setQuery}
              inputRef={searchInputRef}
              searchMode={searchMode}
              onSearchModeChange={setSearchMode}
              semanticAvailable={semanticAvailable}
            />
            <CaptureList
              captures={captures}
              query={query}
              hasMore={hasMore}
              loading={searchLoading}
              onLoadMore={handleLoadMore}
              onSelect={(c) => {
                setSelectedCapture(c);
                setPage("detail");
              }}
            />
          </>
        )}

        {page === "detail" && selectedCapture && (
          <CaptureDetail
            capture={selectedCapture}
            onClose={() => {
              setPage("search");
              setSelectedCapture(null);
            }}
            onDelete={(id) => {
              setCaptures((prev) => prev.filter((c) => c.id !== id));
              setSelectedCapture(null);
              setPage("search");
            }}
          />
        )}

        {page === "agents" && <div key="agents" className="page-enter h-full"><AgentsPage onBack={() => setPage("thread")} /></div>}
        {page === "memory" && <div key="memory" className="page-enter h-full"><MemoryPage /></div>}
        {page === "meetings" && <MeetingNotesPage key={`meetings-${pageKey}`} />}
        {page === "routines" && <div key="routines" className="page-enter h-full"><RoutinesPage /></div>}

      </main>

      {/* Settings modal overlay */}
      {showSettings && (
        <SettingsPage
          onClose={() => { setShowSettings(false); setSettingsInitialSection(undefined); }}
          email={authState.email}
          onSignOut={handleSignOut}
          initialSection={settingsInitialSection}
        />
      )}

      {/* Command Palette overlay */}
      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        onNavigate={(p: string) => {
          setPage(p as Page);
          setCommandPaletteOpen(false);
        }}
        onNewThread={handleNewThread}
        currentThreadTitle={activeThread?.title}
      />

      <LanguageToggle />
    </div>
  );
}

export default App;
