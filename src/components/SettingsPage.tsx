import { useState, useEffect, type CSSProperties, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open as shellOpen } from "@tauri-apps/plugin-shell";
import { useI18n } from "../i18n";

/* ── Types ── */

interface ApiKeyConfig {
  provider: string;
  key: string;
  enabled: boolean;
}

interface Settings {
  capture_interval_secs: number;
  excluded_apps: string[];
  api_keys: ApiKeyConfig[];
  auto_start_capture: boolean;
  max_content_length: number;
  data_retention_days: number | null;
}

type SectionId =
  | "general"
  | "system"
  | "appearance"
  | "privacy"
  | "data"
  | "shogunai"
  | "meetings"
  | "chat"
  | "integrations"
  | "shortcuts"
  | "subscription"
  | "support";

/* ── Nav config with SVG icons ── */

const NAV_ITEMS: { id: SectionId; label: string; icon: string }[] = [
  { id: "general", label: "General", icon: "M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" },
  { id: "system", label: "System", icon: "M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 00.12-.61l-1.92-3.32a.488.488 0 00-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 00-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.07.62-.07.94s.02.64.07.94l-2.03 1.58a.49.49 0 00-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z" },
  { id: "appearance", label: "Appearance", icon: "M12 3c-4.97 0-9 4.03-9 9s4.03 9 9 9c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-1 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8zm-5.5 9c-.83 0-1.5-.67-1.5-1.5S5.67 9 6.5 9 8 9.67 8 10.5 7.33 12 6.5 12zm3-4C8.67 8 8 7.33 8 6.5S8.67 5 9.5 5s1.5.67 1.5 1.5S10.33 8 9.5 8zm5 0c-.83 0-1.5-.67-1.5-1.5S13.67 5 14.5 5s1.5.67 1.5 1.5S15.33 8 14.5 8zm3 4c-.83 0-1.5-.67-1.5-1.5S16.67 9 17.5 9s1.5.67 1.5 1.5-.67 1.5-1.5 1.5z" },
  { id: "privacy", label: "Privacy Controls", icon: "M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm0 10.99h7c-.53 4.12-3.28 7.79-7 8.94V12H5V6.3l7-3.11v8.8z" },
  { id: "data", label: "Data Controls", icon: "M2 20h20v-4H2v4zm2-3h2v2H4v-2zM2 4v4h20V4H2zm4 3H4V5h2v2zm-4 7h20v-4H2v4zm2-3h2v2H4v-2z" },
  { id: "shogunai", label: "SHOGUN AI", icon: "M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z" },
  { id: "meetings", label: "Meetings", icon: "M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z" },
  { id: "chat", label: "Chat", icon: "M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12z" },
  { id: "integrations", label: "Integrations", icon: "M13 13v8h8v-8h-8zM3 21h8v-8H3v8zM3 3v8h8V3H3zm13.66-1.31L11 7.34 16.66 13l5.66-5.66-5.66-5.65z" },
  { id: "shortcuts", label: "Keyboard Shortcuts", icon: "M20 5H4c-1.1 0-1.99.9-1.99 2L2 17c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm-9 3h2v2h-2V8zm0 3h2v2h-2v-2zM8 8h2v2H8V8zm0 3h2v2H8v-2zm-1 2H5v-2h2v2zm0-3H5V8h2v2zm9 7H8v-2h8v2zm0-4h-2v-2h2v2zm0-3h-2V8h2v2zm3 3h-2v-2h2v2zm0-3h-2V8h2v2z" },
  { id: "subscription", label: "Subscription", icon: "M20 4H4c-1.11 0-1.99.89-1.99 2L2 18c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V6c0-1.11-.89-2-2-2zm0 14H4v-6h16v6zm0-10H4V6h16v2z" },
  { id: "support", label: "Support", icon: "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17h-2v-2h2v2zm2.07-7.75l-.9.92C13.45 12.9 13 13.5 13 15h-2v-.5c0-1.1.45-2.1 1.17-2.83l1.24-1.26c.37-.36.59-.86.59-1.41 0-1.1-.9-2-2-2s-2 .9-2 2H8c0-2.21 1.79-4 4-4s4 1.79 4 4c0 .88-.36 1.68-.93 2.25z" },
];

/* ── Shared styles ── */

const inputStyle: CSSProperties = {
  width: "100%",
  background: "var(--bg-input)",
  border: "1px solid var(--border)",
  borderRadius: "var(--radius-md)",
  color: "var(--text-primary)",
  fontSize: "var(--size-sm)",
  padding: "8px 12px",
  outline: "none",
  fontFamily: "var(--font-sans)",
};

const selectStyle: CSSProperties = {
  background: "var(--bg-surface)",
  border: "1px solid var(--border)",
  borderRadius: "var(--radius-md)",
  color: "var(--text-primary)",
  fontSize: "var(--size-sm)",
  padding: "6px 24px 6px 10px",
  outline: "none",
  cursor: "pointer",
  fontFamily: "var(--font-sans)",
  appearance: "none",
  backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M0 0l5 6 5-6z' fill='%238A8580'/%3E%3C/svg%3E")`,
  backgroundRepeat: "no-repeat",
  backgroundPosition: "right 8px center",
};

const deleteButtonStyle: CSSProperties = {
  background: "none",
  border: "1px solid var(--status-error)",
  borderRadius: "var(--radius-md)",
  color: "var(--status-error)",
  fontSize: "var(--size-xs)",
  fontWeight: 600,
  padding: "6px 16px",
  cursor: "pointer",
  transition: "var(--transition-fast)",
};

const cardStyle: CSSProperties = {
  background: "var(--bg-surface)",
  border: "1px solid var(--border)",
  borderRadius: "var(--radius-md)",
  padding: "var(--space-md)",
};

/* ── Main Component ── */

function SettingsPage({
  onClose,
  email,
  onSignOut,
  initialSection,
}: {
  onClose: () => void;
  email?: string | null;
  onSignOut?: () => void;
  initialSection?: string;
}) {
  const { t, locale, setLocale } = useI18n();
  const [activeSection, setActiveSection] = useState<SectionId>((initialSection as SectionId) || "general");
  const [settings, setSettings] = useState<Settings | null>(null);
  const [newApp, setNewApp] = useState("");
  const [connectedServices, setConnectedServices] = useState<Record<string, boolean>>({});
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  /* ── localStorage helpers ── */
  const lsGet = (key: string, fallback: string) => {
    try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
  };
  const lsSet = (key: string, value: string) => {
    try { localStorage.setItem(key, value); } catch { /* ignore */ }
  };
  const lsBool = (key: string, fallback: boolean) => {
    try { const v = localStorage.getItem(key); return v === null ? fallback : v === "true"; } catch { return fallback; }
  };

  // General
  const [displayName, setDisplayName] = useState(() => lsGet("shogun_display_name", ""));
  const [aliases, setAliases] = useState(() => lsGet("shogun_aliases", ""));

  // System
  const [launchOnStartup, setLaunchOnStartup] = useState(() => lsBool("shogun_launch_startup", true));
  const [notifications, setNotifications] = useState(() => lsBool("shogun_notifications", true));
  const [notificationSound, setNotificationSound] = useState(() => lsBool("shogun_notification_sound", true));
  const [timeFormat, setTimeFormat] = useState(() => lsGet("shogun_time_format", "12"));
  const [showAppIn, setShowAppIn] = useState(() => lsGet("shogun_show_app_in", "dock_and_status"));

  // Appearance
  const [colorMode, setColorMode] = useState<"light" | "dark" | "system">(() => lsGet("shogun_color_mode", "dark") as "light" | "dark" | "system");
  const [extraWideChat, setExtraWideChat] = useState(() => lsBool("shogun_extra_wide_chat", false));
  const [fontSize, setFontSize] = useState(() => lsGet("shogun_font_size", "normal"));
  const [codeBlockWrapping, setCodeBlockWrapping] = useState(() => lsBool("shogun_code_block_wrapping", false));

  // Privacy
  const [privacyTab, setPrivacyTab] = useState<"apps" | "websites">("apps");
  const [privacySearch, setPrivacySearch] = useState("");

  // SHOGUN AI
  const [shogunAiEnabled, setShogunAiEnabled] = useState(() => lsBool("shogun_ai_enabled", true));
  const [globalShortcut, setGlobalShortcut] = useState(() => lsGet("shogun_global_shortcut", "tap_option"));
  const [showSeeInAction, setShowSeeInAction] = useState(false);

  // Meetings
  const [meetingNotifications, setMeetingNotifications] = useState(() => lsGet("shogun_meeting_notifications", "confirmed"));
  const [meetingLanguage, setMeetingLanguage] = useState(() => lsGet("shogun_meeting_language", "en"));
  const [meetingReminders, setMeetingReminders] = useState(() => lsBool("shogun_meeting_reminders", true));
  const [reminderTime, setReminderTime] = useState(() => lsGet("shogun_reminder_time", "5"));
  const [excludeNoGuests, setExcludeNoGuests] = useState(() => lsBool("shogun_exclude_no_guests", false));
  const [meetingAppAlerts, setMeetingAppAlerts] = useState(() => lsBool("shogun_meeting_app_alerts", true));
  const [autoStartRecording, setAutoStartRecording] = useState(() => lsBool("shogun_auto_start_recording", false));
  const [autoStopTimeout, setAutoStopTimeout] = useState(() => lsGet("shogun_auto_stop_timeout", "30"));

  // Chat
  const [customInstructions, setCustomInstructions] = useState(() => lsGet("shogun_custom_instructions", ""));
  const [savedInstructions, setSavedInstructions] = useState(() => lsGet("shogun_custom_instructions", ""));
  const [assistantNotes, setAssistantNotes] = useState(() => lsGet("shogun_assistant_notes", ""));

  // Subscription
  const [billingCycle, setBillingCycle] = useState<"monthly" | "annual">("annual");
  const [referralCode, setReferralCode] = useState("");

  // Data controls
  const [deleteFeedback, setDeleteFeedback] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  // Chat feedback
  const [chatSaveFeedback, setChatSaveFeedback] = useState("");

  const apiUrl = import.meta.env.VITE_API_URL || "";

  useEffect(() => {
    invoke<Settings>("get_settings").then(setSettings).catch(console.error);

    if (apiUrl) {
      invoke<string>("get_access_token")
        .then((token) => {
          if (!token) return;
          ["gmail", "calendar", "slack"].forEach((service) => {
            fetch(`${apiUrl}/auth/service/${service}/status`, {
              headers: { Authorization: `Bearer ${token}` },
            })
              .then((r) => r.json())
              .then((data) => {
                setConnectedServices((prev) => ({ ...prev, [service]: data.connected }));
              })
              .catch(() => {});
          });
        })
        .catch(() => {});
    }
  }, [apiUrl]);

  /* ── Persist General ── */
  useEffect(() => { lsSet("shogun_display_name", displayName); }, [displayName]);
  useEffect(() => { lsSet("shogun_aliases", aliases); }, [aliases]);

  /* ── Persist System settings + invoke autostart ── */
  useEffect(() => {
    lsSet("shogun_launch_startup", String(launchOnStartup));
    if (launchOnStartup) invoke("plugin:autostart|enable").catch(() => {});
    else invoke("plugin:autostart|disable").catch(() => {});
  }, [launchOnStartup]);
  useEffect(() => { lsSet("shogun_notifications", String(notifications)); }, [notifications]);
  useEffect(() => { lsSet("shogun_notification_sound", String(notificationSound)); }, [notificationSound]);
  useEffect(() => { lsSet("shogun_time_format", timeFormat); }, [timeFormat]);
  useEffect(() => { lsSet("shogun_show_app_in", showAppIn); }, [showAppIn]);

  /* ── Persist Appearance + apply font size ── */
  useEffect(() => {
    lsSet("shogun_color_mode", colorMode);
    const root = document.documentElement;
    const effectiveMode = colorMode === "system"
      ? (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark")
      : colorMode;
    if (effectiveMode === "light") {
      root.style.setProperty("--bg-base", "#F5F5F0");
      root.style.setProperty("--bg-surface", "#FFFFFF");
      root.style.setProperty("--bg-surface-alt", "#F0EDE8");
      root.style.setProperty("--bg-input", "#F8F8F6");
      root.style.setProperty("--border", "#E0DDD8");
      root.style.setProperty("--border-subtle", "#EAE7E2");
      root.style.setProperty("--text-primary", "#1A1A1A");
      root.style.setProperty("--text-secondary", "#6B6560");
      root.style.setProperty("--text-disabled", "#B0ADA8");
      root.style.setProperty("--shadow-sm", "0 1px 3px rgba(0,0,0,0.08)");
      root.style.setProperty("--shadow-md", "0 4px 16px rgba(0,0,0,0.1)");
      root.style.setProperty("--shadow-lg", "0 12px 40px rgba(0,0,0,0.12)");
    } else {
      root.style.setProperty("--bg-base", "#0A0A0A");
      root.style.setProperty("--bg-surface", "#111111");
      root.style.setProperty("--bg-surface-alt", "#1A1A1A");
      root.style.setProperty("--bg-input", "#161616");
      root.style.setProperty("--border", "#2A2A2A");
      root.style.setProperty("--border-subtle", "#1F1F1F");
      root.style.setProperty("--text-primary", "#F0EDE8");
      root.style.setProperty("--text-secondary", "#8A8580");
      root.style.setProperty("--text-disabled", "#3D3B38");
      root.style.setProperty("--shadow-sm", "0 1px 3px rgba(0,0,0,0.6)");
      root.style.setProperty("--shadow-md", "0 4px 16px rgba(0,0,0,0.7)");
      root.style.setProperty("--shadow-lg", "0 12px 40px rgba(0,0,0,0.8)");
    }
  }, [colorMode]);
  useEffect(() => { lsSet("shogun_extra_wide_chat", String(extraWideChat)); }, [extraWideChat]);
  useEffect(() => {
    lsSet("shogun_font_size", fontSize);
    const root = document.documentElement.style;
    if (fontSize === "small") {
      root.setProperty("--size-xs", "10px");
      root.setProperty("--size-sm", "12px");
      root.setProperty("--size-base", "14px");
      root.setProperty("--size-md", "16px");
      root.setProperty("--size-lg", "19px");
      root.setProperty("--size-xl", "25px");
    } else if (fontSize === "large") {
      root.setProperty("--size-xs", "13px");
      root.setProperty("--size-sm", "15px");
      root.setProperty("--size-base", "17px");
      root.setProperty("--size-md", "19px");
      root.setProperty("--size-lg", "24px");
      root.setProperty("--size-xl", "32px");
    } else {
      root.setProperty("--size-xs", "11px");
      root.setProperty("--size-sm", "13px");
      root.setProperty("--size-base", "15px");
      root.setProperty("--size-md", "17px");
      root.setProperty("--size-lg", "21px");
      root.setProperty("--size-xl", "28px");
    }
  }, [fontSize]);
  useEffect(() => { lsSet("shogun_code_block_wrapping", String(codeBlockWrapping)); }, [codeBlockWrapping]);

  /* ── Persist SHOGUN AI ── */
  useEffect(() => { lsSet("shogun_ai_enabled", String(shogunAiEnabled)); }, [shogunAiEnabled]);
  useEffect(() => { lsSet("shogun_global_shortcut", globalShortcut); }, [globalShortcut]);

  /* ── Persist Meetings ── */
  useEffect(() => { lsSet("shogun_meeting_notifications", meetingNotifications); }, [meetingNotifications]);
  useEffect(() => { lsSet("shogun_meeting_language", meetingLanguage); }, [meetingLanguage]);
  useEffect(() => { lsSet("shogun_meeting_reminders", String(meetingReminders)); }, [meetingReminders]);
  useEffect(() => { lsSet("shogun_reminder_time", reminderTime); }, [reminderTime]);
  useEffect(() => { lsSet("shogun_exclude_no_guests", String(excludeNoGuests)); }, [excludeNoGuests]);
  useEffect(() => { lsSet("shogun_meeting_app_alerts", String(meetingAppAlerts)); }, [meetingAppAlerts]);
  useEffect(() => { lsSet("shogun_auto_start_recording", String(autoStartRecording)); }, [autoStartRecording]);
  useEffect(() => { lsSet("shogun_auto_stop_timeout", autoStopTimeout); }, [autoStopTimeout]);

  /* ── Persist Assistant Notes ── */
  useEffect(() => { lsSet("shogun_assistant_notes", assistantNotes); }, [assistantNotes]);

  const handleAddApp = async () => {
    if (!newApp.trim() || !settings) return;
    try {
      await invoke("add_excluded_app", { app: newApp.trim() });
    } catch (e) {
      console.error("add_excluded_app failed:", e);
    }
    setSettings({
      ...settings,
      excluded_apps: [...settings.excluded_apps, newApp.trim()],
    });
    setNewApp("");
  };

  const handleRemoveApp = async (app: string) => {
    if (!settings) return;
    try {
      await invoke("remove_excluded_app", { app });
    } catch (e) {
      console.error("remove_excluded_app failed:", e);
    }
    setSettings({
      ...settings,
      excluded_apps: settings.excluded_apps.filter((a) => a !== app),
    });
  };

  if (!settings) return null;

  const hasUnsavedInstructions = customInstructions !== savedInstructions;

  /* ── Section renderers ── */

  const renderGeneral = () => (
    <div className="animate-fadeIn" style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
      <div>
        <label style={labelStyle}>What should SHOGUN call you?</label>
        <input
          type="text"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="Your name"
          style={inputStyle}
        />
      </div>
      <div>
        <label style={labelStyle}>Aliases</label>
        <input
          type="text"
          value={aliases}
          onChange={(e) => setAliases(e.target.value)}
          placeholder="Comma-separated aliases"
          style={inputStyle}
        />
        <p style={descStyle}>Other names SHOGUN should recognize as you.</p>
      </div>
      <div>
        <label style={labelStyle}>Email</label>
        <div style={{ position: "relative" }}>
          <input
            type="text"
            value={email || ""}
            readOnly
            style={{ ...inputStyle, paddingRight: 36 }}
          />
          <span style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", color: "var(--text-secondary)", fontSize: "var(--size-sm)", cursor: "pointer" }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34a.9959.9959 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" /></svg>
          </span>
        </div>
      </div>
      <div style={{ borderTop: "1px solid var(--border)", paddingTop: "var(--space-md)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>App version: v0.1.0</span>
        {onSignOut && (
          <button
            onClick={onSignOut}
            style={{
              background: "none",
              border: "1px solid var(--status-error)",
              borderRadius: "var(--radius-md)",
              color: "var(--status-error)",
              fontSize: "var(--size-xs)",
              fontWeight: 600,
              padding: "6px 16px",
              cursor: "pointer",
            }}
          >
            {t("settings.signout")}
          </button>
        )}
      </div>
    </div>
  );

  const renderSystem = () => (
    <div className="animate-fadeIn" style={{ display: "flex", flexDirection: "column", gap: 0 }}>
      <SettingRow label="Launch SHOGUN on startup">
        <Toggle value={launchOnStartup} onChange={setLaunchOnStartup} />
      </SettingRow>
      <SettingRow label="Notifications">
        <Toggle value={notifications} onChange={setNotifications} />
      </SettingRow>
      <SettingRow label="Notification Sound">
        <Toggle value={notificationSound} onChange={setNotificationSound} />
      </SettingRow>
      <SettingRow label="Time Format">
        <select value={timeFormat} onChange={(e) => setTimeFormat(e.target.value)} style={selectStyle}>
          <option value="12">12-hour</option>
          <option value="24">24-hour</option>
        </select>
      </SettingRow>
      <SettingRow label="Show App In">
        <select value={showAppIn} onChange={(e) => setShowAppIn(e.target.value)} style={selectStyle}>
          <option value="dock_and_status">Dock and Status Bar</option>
          <option value="status_only">Status Bar Only</option>
        </select>
      </SettingRow>
    </div>
  );

  const renderAppearance = () => (
    <div className="animate-fadeIn" style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
      <div>
        <label style={labelStyle}>Color Mode</label>
        <div style={{ display: "flex", gap: "var(--space-sm)", marginTop: "var(--space-sm)" }}>
          {(["light", "dark", "system"] as const).map((mode) => {
            const isSelected = colorMode === mode;
            return (
              <button
                key={mode}
                onClick={() => setColorMode(mode)}
                style={{
                  flex: 1,
                  padding: "var(--space-md) var(--space-sm)",
                  background: mode === "light" ? "#F5F5F5" : mode === "dark" ? "var(--bg-base)" : "linear-gradient(135deg, #F5F5F5 50%, var(--bg-base) 50%)",
                  border: isSelected ? "2px solid var(--gold)" : "1px solid var(--border)",
                  borderRadius: "var(--radius-md)",
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "var(--space-sm)",
                  transition: "var(--transition-fast)",
                }}
              >
                <div style={{ width: 32, height: 20, borderRadius: "var(--radius-sm)", background: mode === "light" ? "#E0E0E0" : mode === "dark" ? "var(--bg-surface-alt)" : "linear-gradient(135deg, #E0E0E0 50%, var(--bg-surface-alt) 50%)", border: "1px solid var(--border)" }} />
                <span style={{ fontSize: "var(--size-xs)", color: mode === "light" ? "#333" : "var(--text-secondary)", textTransform: "capitalize" }}>
                  {mode === "system" ? "Match System" : mode}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <SettingRow label="Extra Wide Chat">
        <Toggle value={extraWideChat} onChange={setExtraWideChat} />
      </SettingRow>
      <SettingRow label="Font Size">
        <select value={fontSize} onChange={(e) => setFontSize(e.target.value)} style={selectStyle}>
          <option value="small">Small</option>
          <option value="normal">Normal</option>
          <option value="large">Large</option>
        </select>
      </SettingRow>
      <SettingRow label="Code Block Wrapping">
        <Toggle value={codeBlockWrapping} onChange={setCodeBlockWrapping} />
      </SettingRow>
      <SettingRow label={t("settings.language")}>
        <select value={locale} onChange={(e) => setLocale(e.target.value as "en" | "ja")} style={selectStyle}>
          <option value="en">English</option>
          <option value="ja">Japanese</option>
        </select>
      </SettingRow>
    </div>
  );

  const renderPrivacy = () => (
    <div className="animate-fadeIn" style={{ display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
      <div style={cardStyle}>
        <p style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)", lineHeight: 1.6 }}>
          SHOGUN captures your screen activity to build a persistent Work Memory. All data is stored locally on your device. You can exclude specific apps and websites below.{" "}
          <span style={{ color: "var(--text-gold)", cursor: "pointer" }}>Learn more</span>
        </p>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: "var(--space-xs)", background: "var(--bg-surface-alt)", borderRadius: "var(--radius-full)", padding: 2 }}>
        {(["apps", "websites"] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setPrivacyTab(tab)}
            style={{
              flex: 1,
              padding: "6px 12px",
              borderRadius: "var(--radius-full)",
              border: "none",
              background: privacyTab === tab ? "var(--bg-surface)" : "transparent",
              color: privacyTab === tab ? "var(--text-primary)" : "var(--text-secondary)",
              fontSize: "var(--size-xs)",
              fontWeight: 500,
              cursor: "pointer",
              transition: "var(--transition-fast)",
            }}
          >
            Exclude {tab === "apps" ? "Apps" : "Websites"} ({tab === "apps" ? settings.excluded_apps.length : 0})
          </button>
        ))}
      </div>

      {/* Search */}
      <input
        type="text"
        value={privacySearch}
        onChange={(e) => setPrivacySearch(e.target.value)}
        placeholder={privacyTab === "apps" ? "Search applications..." : "Search websites..."}
        style={inputStyle}
      />

      {/* App list with toggles */}
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        {privacyTab === "apps" && settings.excluded_apps.length === 0 && !privacySearch && (
          <div style={{ padding: "16px 12px", textAlign: "center" }}>
            <span style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>No excluded apps. Add one below.</span>
          </div>
        )}
        {(privacyTab === "apps" ? settings.excluded_apps : [])
          .filter((item) => !privacySearch || item.toLowerCase().includes(privacySearch.toLowerCase()))
          .map((item) => (
            <div
              key={item}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "10px 12px",
                borderBottom: "1px solid var(--border-subtle)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
                <div style={{ width: 28, height: 28, borderRadius: "var(--radius-sm)", background: "var(--bg-surface-alt)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <span style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>{item.charAt(0).toUpperCase()}</span>
                </div>
                <span style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)" }}>{item}</span>
              </div>
              <button
                onClick={() => handleRemoveApp(item)}
                style={{
                  background: "none",
                  border: "1px solid var(--status-error)",
                  borderRadius: "var(--radius-md)",
                  color: "var(--status-error)",
                  fontSize: "var(--size-xs)",
                  padding: "4px 10px",
                  cursor: "pointer",
                }}
              >
                Remove
              </button>
            </div>
          ))}
      </div>

      {/* Add app manually */}
      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
        <input
          type="text"
          value={newApp}
          onChange={(e) => setNewApp(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleAddApp()}
          placeholder={t("settings.app_placeholder")}
          style={{ ...inputStyle, flex: 1 }}
        />
        <button onClick={handleAddApp} style={{ ...deleteButtonStyle, borderColor: "var(--gold)", color: "var(--gold)" }}>
          {t("settings.add")}
        </button>
      </div>
      <button
        onClick={() => {}}
        style={{ background: "none", border: "none", color: "var(--text-gold)", fontSize: "var(--size-xs)", cursor: "pointer", textAlign: "left", padding: 0 }}
      >
        Can't find your app? Select it manually
      </button>
    </div>
  );

  const renderData = () => (
    <div className="animate-fadeIn" style={{ display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
      <label style={labelStyle}>Manage Context Collected</label>
      {[
        { label: "Delete Last Hour of Context", action: "Delete", key: "hour", days: 0 },
        { label: "Delete Last Day of Context", action: "Delete", key: "day", days: 1 },
        { label: "Delete Last Week of Context", action: "Delete", key: "week", days: 7 },
        { label: "Delete All Context", action: "Delete", key: "all", days: 0 },
      ].map((item) => (
        <div key={item.label} style={{ ...cardStyle, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)" }}>{item.label}</span>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
            {deleteConfirm === item.key && (
              <span style={{ fontSize: "var(--size-xs)", color: "var(--status-error)" }}>Are you sure?</span>
            )}
            {deleteConfirm === item.key && (
              <button
                onClick={() => setDeleteConfirm(null)}
                style={{ background: "none", border: "1px solid var(--border)", borderRadius: "var(--radius-md)", color: "var(--text-secondary)", fontSize: "var(--size-xs)", fontWeight: 600, padding: "6px 12px", cursor: "pointer" }}
              >
                Cancel
              </button>
            )}
            <button
              onClick={async () => {
                if (deleteConfirm !== item.key) {
                  setDeleteConfirm(item.key);
                  return;
                }
                setDeleteConfirm(null);
                try {
                  await invoke("cleanup_old_captures", { days: item.days });
                  setDeleteFeedback(`Success: ${item.label}`);
                } catch (e) {
                  console.error("cleanup_old_captures failed:", e);
                  setDeleteFeedback(`Failed to delete. Please try again.`);
                }
                setTimeout(() => setDeleteFeedback(""), 3000);
              }}
              style={deleteButtonStyle}
            >
              {deleteConfirm === item.key ? "Confirm" : item.action}
            </button>
          </div>
        </div>
      ))}
      {deleteFeedback && (
        <span style={{ fontSize: "var(--size-xs)", color: "var(--text-gold)" }}>{deleteFeedback}</span>
      )}

      <div style={{ borderTop: "1px solid var(--border)", paddingTop: "var(--space-lg)", marginTop: "var(--space-sm)" }}>
        <label style={labelStyle}>Manage your Account</label>
        <div style={{ ...cardStyle, display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "var(--space-sm)" }}>
          <span style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)" }}>Delete Your Account</span>
          <button style={deleteButtonStyle}>Delete</button>
        </div>
      </div>
    </div>
  );

  const renderShogunAi = () => (
    <div className="animate-fadeIn" style={{ display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
      <p style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)", lineHeight: 1.6 }}>
        Chat with anything on your screen — apps, meetings, or selected text.
      </p>
      <button
        onClick={() => setShowSeeInAction(!showSeeInAction)}
        style={{ background: "none", border: "none", color: "var(--text-gold)", fontSize: "var(--size-sm)", cursor: "pointer", textAlign: "left", padding: 0, display: "flex", alignItems: "center", gap: 6 }}
      >
        <span style={{ transform: showSeeInAction ? "rotate(90deg)" : "rotate(0deg)", transition: "var(--transition-fast)", display: "inline-block" }}>&#9654;</span>
        See in action
      </button>
      {showSeeInAction && (
        <div style={cardStyle}>
          <div style={{ display: "flex", gap: "var(--space-sm)", marginBottom: "var(--space-sm)" }}>
            {["Any app", "Ongoing meeting", "Selected text"].map((tab) => (
              <span key={tab} style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", padding: "4px 8px", background: "var(--bg-surface-alt)", borderRadius: "var(--radius-sm)", cursor: "pointer" }}>
                {tab}
              </span>
            ))}
          </div>
          <div style={{ height: 80, background: "var(--bg-surface-alt)", borderRadius: "var(--radius-sm)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)" }}>Demo preview</span>
          </div>
        </div>
      )}
      <SettingRow label="Enable SHOGUN AI">
        <Toggle value={shogunAiEnabled} onChange={setShogunAiEnabled} />
      </SettingRow>
      <SettingRow label="Global Shortcut">
        <select value={globalShortcut} onChange={(e) => setGlobalShortcut(e.target.value)} style={selectStyle}>
          <option value="tap_option">Tap Option twice</option>
          <option value="custom">Custom</option>
        </select>
      </SettingRow>

      <div style={{ borderTop: "1px solid var(--border)", paddingTop: "var(--space-md)", marginTop: "var(--space-sm)" }}>
        <p style={{ fontSize: "var(--size-sm)", fontWeight: 600, color: "var(--text-primary)", marginBottom: "var(--space-sm)" }}>API Keys (BYOK)</p>
        <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", marginBottom: "var(--space-md)", lineHeight: 1.5 }}>
          Bring your own API key. SHOGUN charges $0 for AI usage. Your key is stored securely in the macOS Keychain.
        </p>
        {[
          { id: "anthropic", name: "Anthropic (Claude)", placeholder: "sk-ant-..." },
          { id: "openai", name: "OpenAI (GPT / DALL-E)", placeholder: "sk-..." },
          { id: "google", name: "Google (Gemini)", placeholder: "AI...", hint: "Deep Research機能に必要" },
        ].map((provider) => {
          const existing = settings?.api_keys?.find((k) => k.provider === provider.id);
          return (
            <div key={provider.id} style={{ marginBottom: "var(--space-md)" }}>
              <label style={{ fontSize: "var(--size-xs)", fontWeight: 500, color: "var(--text-secondary)", display: "block", marginBottom: 4 }}>
                {provider.name}
                {existing && <span style={{ color: "var(--status-active)", marginLeft: 8 }}>✓ Connected</span>}
                {"hint" in provider && provider.hint && (
                  <span style={{ color: "var(--text-disabled)", marginLeft: 8, fontWeight: 400 }}>{provider.hint}</span>
                )}
              </label>
              <input
                type="password"
                defaultValue={existing?.key || ""}
                placeholder={provider.placeholder}
                onBlur={(e) => {
                  const val = e.target.value.trim();
                  if (val) {
                    invoke("set_api_key", { provider: provider.id, key: val }).catch(console.error);
                    // Save to localStorage as fallback + mark as preferred provider
                    try {
                      localStorage.setItem(`shogun_apikey_${provider.id}`, val);
                      localStorage.setItem("shogun_preferred_provider", provider.id);
                    } catch {}
                  } else if (existing) {
                    invoke("remove_api_key", { provider: provider.id }).catch(console.error);
                    try { localStorage.removeItem(`shogun_apikey_${provider.id}`); } catch {}
                  }
                  // Reload settings
                  invoke<Settings>("get_settings").then(setSettings).catch(() => {});
                }}
                style={{
                  width: "100%",
                  padding: "8px 12px",
                  fontSize: "var(--size-sm)",
                  background: "var(--bg-input)",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-md)",
                  color: "var(--text-primary)",
                  outline: "none",
                  fontFamily: "var(--font-mono)",
                }}
              />
            </div>
          );
        })}
        <p style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)", lineHeight: 1.4 }}>
          Keys are saved when you click outside the field. BYOK users are responsible for their own API usage.
        </p>
      </div>
    </div>
  );

  const renderMeetings = () => (
    <div className="animate-fadeIn" style={{ display: "flex", flexDirection: "column", gap: 0 }}>
      <SettingRow label="Meeting Notifications">
        <select value={meetingNotifications} onChange={(e) => setMeetingNotifications(e.target.value)} style={selectStyle}>
          <option value="confirmed">Confirmed Only</option>
          <option value="all">All</option>
        </select>
      </SettingRow>
      <SettingRow label="Meeting Language">
        <select value={meetingLanguage} onChange={(e) => setMeetingLanguage(e.target.value)} style={selectStyle}>
          <option value="en">English</option>
          <option value="ja">Japanese</option>
          <option value="auto">Auto</option>
        </select>
      </SettingRow>
      <SettingRow label="Meeting Reminders">
        <Toggle value={meetingReminders} onChange={setMeetingReminders} />
      </SettingRow>
      <SettingRow label="Reminder Time">
        <select value={reminderTime} onChange={(e) => setReminderTime(e.target.value)} style={selectStyle}>
          <option value="1">1 Min</option>
          <option value="5">5 Min</option>
          <option value="15">15 Min</option>
        </select>
      </SettingRow>
      <SettingRow label="Exclude Events Without Guests">
        <Toggle value={excludeNoGuests} onChange={setExcludeNoGuests} />
      </SettingRow>
      <SettingRow label="Meeting App Detection Alerts">
        <Toggle value={meetingAppAlerts} onChange={setMeetingAppAlerts} />
      </SettingRow>
      <SettingRow label="Auto-Start Recording on Detection">
        <Toggle value={autoStartRecording} onChange={setAutoStartRecording} />
      </SettingRow>
      <SettingRow label="Auto-Stop Inactivity Timeout">
        <select value={autoStopTimeout} onChange={(e) => setAutoStopTimeout(e.target.value)} style={selectStyle}>
          <option value="15">15 Min</option>
          <option value="30">30 Min</option>
          <option value="60">60 Min</option>
        </select>
      </SettingRow>
    </div>
  );

  const renderChat = () => (
    <div className="animate-fadeIn" style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
      <div>
        <label style={labelStyle}>Custom Instructions</label>
        <textarea
          value={customInstructions}
          onChange={(e) => setCustomInstructions(e.target.value)}
          placeholder="Enter your custom instructions"
          rows={5}
          style={{ ...inputStyle, resize: "vertical", lineHeight: 1.6 }}
        />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "var(--space-sm)" }}>
          <span style={{ fontSize: "var(--size-xs)", color: chatSaveFeedback ? "var(--text-gold)" : "var(--text-secondary)" }}>
            {chatSaveFeedback || (hasUnsavedInstructions ? "Unsaved changes" : "No unsaved changes")}
          </span>
          <div style={{ display: "flex", gap: "var(--space-sm)" }}>
            <button
              onClick={() => setCustomInstructions(savedInstructions)}
              disabled={!hasUnsavedInstructions}
              style={{ background: "none", border: "1px solid var(--border)", borderRadius: "var(--radius-md)", color: "var(--text-secondary)", fontSize: "var(--size-xs)", padding: "6px 14px", cursor: "pointer", opacity: hasUnsavedInstructions ? 1 : 0.4 }}
            >
              Discard
            </button>
            <button
              onClick={() => {
                setSavedInstructions(customInstructions);
                lsSet("shogun_custom_instructions", customInstructions);
                setChatSaveFeedback("Custom instructions saved");
                setTimeout(() => setChatSaveFeedback(""), 3000);
              }}
              disabled={!hasUnsavedInstructions}
              style={{ background: hasUnsavedInstructions ? "var(--gold)" : "var(--border)", color: hasUnsavedInstructions ? "var(--bg-base)" : "var(--text-disabled)", border: "none", borderRadius: "var(--radius-md)", fontSize: "var(--size-xs)", fontWeight: 600, padding: "6px 14px", cursor: "pointer" }}
            >
              {t("common.save")}
            </button>
          </div>
        </div>
      </div>
      <div>
        <label style={labelStyle}>Assistant Notes</label>
        <textarea
          value={assistantNotes}
          onChange={(e) => setAssistantNotes(e.target.value)}
          placeholder="Edit SHOGUN's memory"
          rows={5}
          style={{ ...inputStyle, resize: "vertical", lineHeight: 1.6 }}
        />
      </div>
    </div>
  );

  const renderIntegrations = () => {
    const integrations = [
      { id: "apple_calendar", name: "Apple Calendar", desc: "Sync your Apple Calendar events", badge: "Beta" },
      { id: "apple_reminders", name: "Apple Reminders", desc: "Sync your Apple Reminders", badge: "Beta" },
      { id: "gmail", name: "Gmail", desc: "Read, send, and organize emails", badge: null },
      { id: "calendar", name: "Google Calendar", desc: "View and create events", badge: null },
      { id: "slack", name: "Slack", desc: "Read and send messages", badge: null },
      { id: "outlook", name: "Outlook", desc: "Email and calendar integration", badge: null },
    ];

    return (
      <div className="animate-fadeIn" style={{ display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
        <h3 style={{ fontSize: "var(--size-sm)", fontWeight: 600, color: "var(--text-primary)" }}>All Integrations</h3>
        {integrations.map((integration) => {
          const isConnected = connectedServices[integration.id];
          return (
            <div key={integration.id} style={{ ...cardStyle, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
                <div style={{ width: 36, height: 36, borderRadius: "var(--radius-md)", background: "var(--bg-surface-alt)", display: "flex", alignItems: "center", justifyContent: "center", border: "1px solid var(--border)" }}>
                  <span style={{ fontSize: "var(--size-sm)", color: "var(--text-secondary)" }}>{integration.name.charAt(0)}</span>
                </div>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)", fontWeight: 500 }}>{integration.name}</span>
                    {integration.badge && (
                      <span style={{ fontSize: 9, color: "var(--text-gold)", background: "var(--gold-glow)", padding: "1px 6px", borderRadius: "var(--radius-full)", fontWeight: 600 }}>
                        {integration.badge}
                      </span>
                    )}
                  </div>
                  <span style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>{integration.desc}</span>
                </div>
              </div>
              {isConnected ? (
                <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
                  <span style={{ fontSize: "var(--size-xs)", color: "var(--text-gold)" }}>{t("common.connected")}</span>
                  <button
                    onClick={async () => {
                      setActionLoading(integration.id);
                      try {
                        const token = await invoke<string>("get_access_token");
                        await fetch(`${apiUrl}/auth/service/${integration.id}/disconnect`, {
                          method: "POST",
                          headers: { Authorization: `Bearer ${token}` },
                        });
                        setConnectedServices((prev) => ({ ...prev, [integration.id]: false }));
                      } catch {
                        /* ignore */
                      } finally {
                        setActionLoading(null);
                      }
                    }}
                    style={{ background: "none", border: "1px solid var(--border)", borderRadius: "var(--radius-md)", color: "var(--text-secondary)", fontSize: "var(--size-xs)", padding: "6px 12px", cursor: "pointer" }}
                  >
                    {t("common.disconnect")}
                  </button>
                </div>
              ) : (
                <button
                  disabled={actionLoading === integration.id}
                  onClick={async () => {
                    setActionLoading(integration.id);
                    try {
                      const token = await invoke<string>("get_access_token");
                      const resp = await fetch(`${apiUrl}/auth/service/${integration.id}/url`, {
                        headers: { Authorization: `Bearer ${token}` },
                      });
                      const data = await resp.json();
                      if (data.url) {
                        await shellOpen(data.url).catch(() => window.open(data.url, "_blank"));
                        // Poll for connection completion after OAuth redirect
                        let attempts = 0;
                        const poll = setInterval(async () => {
                          attempts++;
                          if (attempts > 30) { clearInterval(poll); setActionLoading(null); return; }
                          try {
                            const statusResp = await fetch(`${apiUrl}/auth/service/${integration.id}/status`, {
                              headers: { Authorization: `Bearer ${token}` },
                            });
                            const statusData = await statusResp.json();
                            if (statusData.connected) {
                              clearInterval(poll);
                              setConnectedServices((prev) => ({ ...prev, [integration.id]: true }));
                              setActionLoading(null);
                            }
                          } catch { /* keep polling */ }
                        }, 3000);
                        return; // Don't clear actionLoading yet — poll handles it
                      }
                    } catch {
                      /* ignore */
                    }
                    setActionLoading(null);
                  }}
                  style={{
                    background: "none",
                    border: "1px solid var(--gold)",
                    borderRadius: "var(--radius-md)",
                    color: "var(--text-gold)",
                    fontSize: "var(--size-xs)",
                    fontWeight: 500,
                    padding: "6px 16px",
                    cursor: "pointer",
                    opacity: actionLoading === integration.id ? 0.5 : 1,
                  }}
                >
                  {actionLoading === integration.id ? "..." : t("common.connect")}
                </button>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const renderShortcuts = () => {
    const groups = [
      {
        title: "General",
        shortcuts: [
          { desc: "New chat", keys: ["Cmd", "N"] },
          { desc: "Search", keys: ["Cmd", "K"] },
          { desc: "Open settings", keys: ["Cmd", ","] },
          { desc: "Toggle sidebar", keys: ["Cmd", "S"] },
        ],
      },
      {
        title: "Navigation",
        shortcuts: [
          { desc: "Go back", keys: ["Cmd", "["] },
          { desc: "Go forward", keys: ["Cmd", "]"] },
        ],
      },
      {
        title: "Chat",
        shortcuts: [
          { desc: "Send message", keys: ["Return"] },
          { desc: "New line", keys: ["Shift", "Return"] },
          { desc: "Toggle Max", keys: ["Shift", "T"] },
          { desc: "Start voice recording", keys: ["Opt", "Return"] },
          { desc: "Cancel voice recording", keys: ["Opt", "Esc"] },
        ],
      },
    ];

    return (
      <div className="animate-fadeIn" style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
        {groups.map((group) => (
          <div key={group.title}>
            <h3 style={{ fontSize: "var(--size-xs)", fontWeight: 600, color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "var(--space-sm)" }}>
              {group.title}
            </h3>
            {group.shortcuts.map((shortcut) => (
              <div
                key={shortcut.desc}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "10px 0",
                  borderBottom: "1px solid var(--border-subtle)",
                }}
              >
                <span style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)" }}>{shortcut.desc}</span>
                <div style={{ display: "flex", gap: 4 }}>
                  {shortcut.keys.map((key) => (
                    <kbd
                      key={key}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        minWidth: 28,
                        height: 24,
                        padding: "0 6px",
                        background: "var(--bg-surface-alt)",
                        border: "1px solid var(--border)",
                        borderRadius: "var(--radius-sm)",
                        fontSize: "var(--size-xs)",
                        color: "var(--text-secondary)",
                        fontFamily: "var(--font-mono)",
                      }}
                    >
                      {key === "Cmd" ? "\u2318" : key === "Shift" ? "\u21E7" : key === "Opt" ? "\u2325" : key === "Return" ? "\u21B5" : key === "Esc" ? "\u238B" : key}
                    </kbd>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  };

  const renderSubscription = () => (
    <div className="animate-fadeIn" style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
      {/* Billing toggle */}
      <div style={{ display: "flex", justifyContent: "center" }}>
        <div style={{ display: "flex", background: "var(--bg-surface-alt)", borderRadius: "var(--radius-full)", padding: 2 }}>
          {(["monthly", "annual"] as const).map((cycle) => (
            <button
              key={cycle}
              onClick={() => setBillingCycle(cycle)}
              style={{
                padding: "6px 20px",
                borderRadius: "var(--radius-full)",
                border: "none",
                background: billingCycle === cycle ? "var(--bg-surface)" : "transparent",
                color: billingCycle === cycle ? "var(--text-primary)" : "var(--text-secondary)",
                fontSize: "var(--size-xs)",
                fontWeight: 500,
                cursor: "pointer",
                transition: "var(--transition-fast)",
              }}
            >
              {cycle === "monthly" ? "Monthly" : (
              <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                Annual
                <span style={{ fontSize: 9, background: "var(--status-active)", color: "#fff", padding: "1px 5px", borderRadius: "var(--radius-full)", fontWeight: 600 }}>Recommended</span>
              </span>
            )}
            </button>
          ))}
        </div>
      </div>

      {/* Plan cards */}
      <div style={{ display: "flex", gap: "var(--space-md)" }}>
        {[
          {
            name: "Standard",
            monthlyPrice: "$49",
            annualPrice: "$39",
            annualTotal: "$468/year",
            period: "/mo",
            features: ["Screen capture & Work Memory", "Chat with context", "3 agents", "Community support"],
          },
          {
            name: "Pro",
            monthlyPrice: "$99",
            annualPrice: "$79",
            annualTotal: "$948/year",
            period: "/mo",
            features: ["Everything in Standard", "Unlimited agents", "BYOK support", "Meeting transcription", "Priority support", "Custom integrations"],
            highlight: true,
          },
        ].map((plan) => (
          <div
            key={plan.name}
            style={{
              flex: 1,
              ...cardStyle,
              border: plan.highlight ? "1px solid var(--gold)" : "1px solid var(--border)",
            }}
          >
            <h3 style={{ fontSize: "var(--size-sm)", fontWeight: 600, color: "var(--text-primary)", marginBottom: 4 }}>{plan.name}</h3>
            <div style={{ marginBottom: "var(--space-md)" }}>
              <span style={{ fontSize: "var(--size-xl)", fontWeight: 700, color: "var(--text-primary)" }}>
                {billingCycle === "annual" ? plan.annualPrice : plan.monthlyPrice}
              </span>
              <span style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>{plan.period}</span>
              {billingCycle === "annual" && (
                <span style={{ marginLeft: 6, fontSize: 10, background: "rgba(76, 175, 80, 0.15)", color: "#4CAF50", padding: "2px 6px", borderRadius: "var(--radius-full)", fontWeight: 600 }}>
                  Save 20%
                </span>
              )}
              {billingCycle === "annual" && (
                <div style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", marginTop: 2 }}>
                  Billed annually at {plan.annualTotal}
                </div>
              )}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {plan.features.map((feature) => (
                <div key={feature} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="var(--status-active)"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z" /></svg>
                  <span style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>{feature}</span>
                </div>
              ))}
            </div>
            <button
              onClick={() => {
                const url = `https://shogunai.com/pricing?plan=${plan.name.toLowerCase()}&cycle=${billingCycle}`;
                window.open(url, "_blank");
              }}
              style={{
                width: "100%",
                marginTop: "var(--space-md)",
                padding: "10px 0",
                background: plan.highlight ? "var(--gold)" : "transparent",
                color: plan.highlight ? "var(--bg-base)" : "var(--text-primary)",
                border: plan.highlight ? "none" : "1px solid var(--border)",
                borderRadius: "var(--radius-md)",
                fontSize: "var(--size-sm)",
                fontWeight: 600,
                cursor: "pointer",
                transition: "var(--transition-fast)",
              }}
            >
              Start 7-day free trial
            </button>
          </div>
        ))}
      </div>

      {/* Referral code */}
      <div style={{ display: "flex", gap: "var(--space-sm)" }}>
        <input
          type="text"
          value={referralCode}
          onChange={(e) => setReferralCode(e.target.value)}
          placeholder="Referral code"
          style={{ ...inputStyle, flex: 1 }}
        />
        <button style={{ background: "none", border: "1px solid var(--border)", borderRadius: "var(--radius-md)", color: "var(--text-primary)", fontSize: "var(--size-xs)", padding: "8px 16px", cursor: "pointer" }}>
          Apply
        </button>
      </div>
      <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)", textAlign: "center" }}>
        Want SHOGUN for your team?{" "}
        <a href="mailto:team@shogunai.com" target="_blank" rel="noopener noreferrer" style={{ color: "var(--text-gold)", cursor: "pointer", textDecoration: "none" }}>Contact us</a>
      </p>
    </div>
  );

  const renderSupport = () => (
    <div className="animate-fadeIn" style={{ display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
      {[
        { title: "Email Support", desc: "Get help from our team", action: "Email Support", href: "mailto:support@shogunai.com" },
        { title: "Join our Discord", desc: "Connect with the community", action: "Join Discord", href: "https://discord.gg/shogunai" },
        { title: "Report Performance Issues", desc: "Help us improve SHOGUN", action: "Report", href: "https://github.com/shogunai/shogun/issues" },
      ].map((item) => (
        <div key={item.title} style={{ ...cardStyle, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <p style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)", fontWeight: 500 }}>{item.title}</p>
            <p style={{ fontSize: "var(--size-xs)", color: "var(--text-secondary)" }}>{item.desc}</p>
          </div>
          <a
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              background: "none",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)",
              color: "var(--text-primary)",
              fontSize: "var(--size-xs)",
              fontWeight: 500,
              padding: "6px 16px",
              cursor: "pointer",
              textDecoration: "none",
              transition: "var(--transition-fast)",
            }}
          >
            {item.action}
          </a>
        </div>
      ))}
    </div>
  );

  const sectionContent: Record<SectionId, () => ReactNode> = {
    general: renderGeneral,
    system: renderSystem,
    appearance: renderAppearance,
    privacy: renderPrivacy,
    data: renderData,
    shogunai: renderShogunAi,
    meetings: renderMeetings,
    chat: renderChat,
    integrations: renderIntegrations,
    shortcuts: renderShortcuts,
    subscription: renderSubscription,
    support: renderSupport,
  };

  /* ── Render modal ── */

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(0, 0, 0, 0.5)",
        animation: "fadeIn var(--transition-normal) both",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          width: 700,
          height: 520,
          background: "var(--bg-surface)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-lg)",
          boxShadow: "var(--shadow-lg)",
          display: "flex",
          overflow: "hidden",
          animation: "scaleIn var(--transition-fast) both",
          position: "relative",
        }}
      >
        {/* Close button */}
        <button
          onClick={onClose}
          style={{
            position: "absolute",
            top: 12,
            right: 12,
            zIndex: 10,
            width: 28,
            height: 28,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "none",
            border: "none",
            color: "var(--text-secondary)",
            fontSize: 18,
            cursor: "pointer",
            borderRadius: "var(--radius-sm)",
            transition: "var(--transition-fast)",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = "var(--bg-surface-alt)";
            e.currentTarget.style.color = "var(--text-primary)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = "none";
            e.currentTarget.style.color = "var(--text-secondary)";
          }}
        >
          &times;
        </button>

        {/* Left nav */}
        <nav
          style={{
            width: 180,
            minWidth: 180,
            background: "var(--bg-surface)",
            borderRight: "1px solid var(--border)",
            display: "flex",
            flexDirection: "column",
            padding: "var(--space-md)",
            overflowY: "auto",
          }}
        >
          <span
            style={{
              fontSize: "var(--size-xs)",
              fontWeight: 600,
              color: "var(--text-disabled)",
              letterSpacing: "0.15em",
              textTransform: "uppercase",
              marginBottom: "var(--space-md)",
            }}
          >
            {t("settings.title")}
          </span>

          <div style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1 }}>
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveSection(item.id)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "var(--space-sm)",
                    width: "100%",
                    textAlign: "left",
                    padding: "6px 10px",
                    fontSize: "var(--size-sm)",
                    color: isActive ? "var(--text-gold)" : "var(--text-secondary)",
                    background: isActive ? "var(--bg-surface-alt)" : "transparent",
                    border: "none",
                    borderRadius: "var(--radius-sm)",
                    cursor: "pointer",
                    transition: "var(--transition-fast)",
                    fontFamily: "var(--font-sans)",
                    whiteSpace: "nowrap",
                  }}
                  onMouseEnter={(e) => {
                    if (!isActive) {
                      e.currentTarget.style.background = "var(--bg-surface-alt)";
                      e.currentTarget.style.color = "var(--text-primary)";
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isActive) {
                      e.currentTarget.style.background = "transparent";
                      e.currentTarget.style.color = "var(--text-secondary)";
                    }
                  }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style={{ flexShrink: 0, opacity: 0.7 }}>
                    <path d={item.icon} />
                  </svg>
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Version footer */}
          <span style={{ fontSize: "var(--size-xs)", color: "var(--text-disabled)", marginTop: "var(--space-md)" }}>
            SHOGUN v0.1.0
          </span>
        </nav>

        {/* Right content */}
        <div
          style={{
            flex: 1,
            padding: "var(--space-lg)",
            overflowY: "auto",
            background: "var(--bg-surface)",
          }}
        >
          <h2 style={{ fontSize: "var(--size-md)", fontWeight: 600, color: "var(--text-primary)", marginBottom: "var(--space-lg)" }}>
            {NAV_ITEMS.find((n) => n.id === activeSection)?.label}
          </h2>
          {sectionContent[activeSection]()}
        </div>
      </div>
    </div>
  );
}

/* ── Sub-components ── */

const labelStyle: CSSProperties = {
  display: "block",
  fontSize: "var(--size-sm)",
  fontWeight: 500,
  color: "var(--text-primary)",
  marginBottom: 6,
};

const descStyle: CSSProperties = {
  fontSize: "var(--size-xs)",
  color: "var(--text-secondary)",
  marginTop: 4,
};

function SettingRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "10px 0",
        borderBottom: "1px solid var(--border-subtle)",
      }}
    >
      <span style={{ fontSize: "var(--size-sm)", color: "var(--text-primary)" }}>{label}</span>
      {children}
    </div>
  );
}

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!value)}
      style={{
        position: "relative",
        width: 44,
        height: 24,
        borderRadius: "var(--radius-full)",
        background: value ? "var(--gold)" : "var(--border)",
        border: "none",
        cursor: "pointer",
        transition: "var(--transition-fast)",
        padding: 0,
        flexShrink: 0,
      }}
    >
      <span
        style={{
          position: "absolute",
          top: 2,
          left: value ? 22 : 2,
          width: 20,
          height: 20,
          borderRadius: "var(--radius-full)",
          background: "#FFFFFF",
          transition: "var(--transition-fast)",
          boxShadow: "0 1px 3px rgba(0,0,0,0.3)",
        }}
      />
    </button>
  );
}

export default SettingsPage;
