import { useState, useEffect, useCallback, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { LanguageToggle } from "./i18n";
import Sidebar from "./components/Sidebar";
import ChatPage from "./components/ChatPage";
import SearchBar from "./components/SearchBar";
import CaptureList from "./components/CaptureList";
import CaptureDetail from "./components/CaptureDetail";
import MeetingNotesPage from "./components/MeetingNotesPage";
import AgentsPage from "./components/AgentsPage";
import SettingsPage from "./components/SettingsPage";
import OnboardingScreen from "./components/OnboardingScreen";
import AuthScreen from "./components/AuthScreen";

type Page = "auth" | "chat" | "search" | "meetings" | "agents" | "settings" | "detail" | "onboarding";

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

function App() {
  const [page, setPage] = useState<Page>("chat");
  const [authState, setAuthState] = useState<AuthState | null>(null);
  const [query, setQuery] = useState("");
  const [captures, setCaptures] = useState<Capture[]>([]);
  const [selectedCapture, setSelectedCapture] = useState<Capture | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [captureCount, setCaptureCount] = useState(0);
  const [accessibilityGranted, setAccessibilityGranted] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const PAGE_SIZE = 50;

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
      invoke<boolean>("check_accessibility").then((granted) => {
        setAccessibilityGranted(granted);
        setPage(granted ? "chat" : "onboarding");
        setInitialized(true);
      }).catch(() => {
        setPage("onboarding");
        setInitialized(true);
      });
    }

    // Global shortcuts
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

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.metaKey && e.key === "k") {
        e.preventDefault();
        setPage("search");
        setTimeout(() => searchInputRef.current?.focus(), 50);
      }
      if (e.metaKey && e.key === ",") {
        e.preventDefault();
        setPage("settings");
      }
      if (e.key === "Escape") {
        if (page === "detail") {
          setPage("search");
          setSelectedCapture(null);
        } else if (page === "settings" || page === "agents" || page === "meetings") {
          setPage("chat");
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [page]);

  // Search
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

  const handleLoadMore = useCallback(() => {
    if (query.trim()) {
      search(query, true);
    } else {
      loadRecent(true);
    }
  }, [query, search, loadRecent]);

  useEffect(() => {
    if (page !== "search") return;
    if (query.trim()) {
      const timer = setTimeout(() => search(query), 200);
      return () => clearTimeout(timer);
    } else {
      loadRecent();
    }
  }, [query, search, loadRecent, page]);

  // Poll status
  useEffect(() => {
    if (!initialized) return;
    const refresh = () => {
      invoke<boolean>("get_capture_status").then(setIsCapturing).catch(() => {});
      invoke<number>("get_capture_count").then(setCaptureCount).catch(() => {});
    };
    refresh();
    const interval = setInterval(refresh, 3000);
    return () => clearInterval(interval);
  }, [initialized]);

  const handleAuth = (state: AuthState) => {
    setAuthState(state);
    invoke<boolean>("check_accessibility").then((granted) => {
      setAccessibilityGranted(granted);
      setPage(granted ? "chat" : "onboarding");
      setInitialized(true);
    });
  };

  const handleSignOut = async () => {
    await invoke("sign_out");
    setAuthState({ is_authenticated: false, user_id: null, email: null });
    setPage("auth");
  };

  // Auth screen (no sidebar)
  if (page === "auth" || !authState?.is_authenticated) {
    return (
      <>
        <AuthScreen onAuth={handleAuth} />
        <LanguageToggle />
      </>
    );
  }

  // Onboarding (no sidebar)
  if (page === "onboarding") {
    return (
      <>
        <OnboardingScreen
          onContinue={() => {
            setPage("chat");
            setInitialized(true);
            invoke<boolean>("check_accessibility").then(setAccessibilityGranted);
          }}
        />
        <LanguageToggle />
      </>
    );
  }

  // Main app with sidebar
  return (
    <div className="flex h-full" style={{ background: "var(--bg-primary)" }}>
      <Sidebar
        currentPage={page as "chat" | "search" | "meetings" | "agents" | "settings"}
        onNavigate={(p) => {
          setPage(p);
          setSelectedCapture(null);
        }}
        captureCount={captureCount}
        isCapturing={isCapturing}
        email={authState.email}
        onSignOut={handleSignOut}
      />

      <main className="flex-1 flex flex-col overflow-hidden">
        {page === "chat" && <ChatPage />}

        {page === "search" && !selectedCapture && (
          <>
            <SearchBar query={query} onQueryChange={setQuery} inputRef={searchInputRef} />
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

        {page === "meetings" && <MeetingNotesPage />}

        {page === "agents" && <AgentsPage onBack={() => setPage("chat")} />}

        {page === "settings" && (
          <SettingsPage
            onBack={() => setPage("chat")}
            email={authState.email}
            onSignOut={handleSignOut}
          />
        )}
      </main>
      <LanguageToggle />
    </div>
  );
}

export default App;
