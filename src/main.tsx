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
    const r = document.documentElement.style;
    if (fontSize === "small") {
      r.setProperty("--size-xs", "10px");
      r.setProperty("--size-sm", "12px");
      r.setProperty("--size-base", "14px");
      r.setProperty("--size-md", "16px");
      r.setProperty("--size-lg", "19px");
      r.setProperty("--size-xl", "25px");
    } else if (fontSize === "large") {
      r.setProperty("--size-xs", "13px");
      r.setProperty("--size-sm", "15px");
      r.setProperty("--size-base", "17px");
      r.setProperty("--size-md", "19px");
      r.setProperty("--size-lg", "24px");
      r.setProperty("--size-xl", "32px");
    } else {
      r.setProperty("--size-xs", "11px");
      r.setProperty("--size-sm", "13px");
      r.setProperty("--size-base", "15px");
      r.setProperty("--size-md", "17px");
      r.setProperty("--size-lg", "21px");
      r.setProperty("--size-xl", "28px");
    }
  }
} catch { /* ignore */ }

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </React.StrictMode>,
);
