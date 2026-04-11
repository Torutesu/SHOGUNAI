import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { I18nProvider } from "./i18n";
import "./index.css";

// Restore theme from localStorage on startup
try {
  const mode = localStorage.getItem("shogun_color_mode");
  const effective = mode === "system"
    ? (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark")
    : mode;
  if (effective === "light") {
    const r = document.documentElement.style;
    r.setProperty("--bg-base", "#F5F5F0");
    r.setProperty("--bg-surface", "#FFFFFF");
    r.setProperty("--bg-surface-alt", "#F0EDE8");
    r.setProperty("--bg-input", "#F8F8F6");
    r.setProperty("--border", "#E0DDD8");
    r.setProperty("--border-subtle", "#EAE7E2");
    r.setProperty("--text-primary", "#1A1A1A");
    r.setProperty("--text-secondary", "#6B6560");
    r.setProperty("--text-disabled", "#B0ADA8");
  }
  const fontSize = localStorage.getItem("shogun_font_size");
  if (fontSize) {
    const map: Record<string, string> = { small: "14px", normal: "16px", large: "18px" };
    document.documentElement.style.fontSize = map[fontSize] ?? "16px";
  }
} catch { /* ignore */ }

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </React.StrictMode>,
);
