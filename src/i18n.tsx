import { createContext, useContext, useState, useCallback, ReactNode } from "react";

export type Locale = "en" | "ja";

const translations = {
  // ── Common ──
  "common.back": { en: "← Back", ja: "← 戻る" },
  "common.cancel": { en: "Cancel", ja: "キャンセル" },
  "common.save": { en: "Save", ja: "保存" },
  "common.saved": { en: "Saved", ja: "保存済み" },
  "common.delete": { en: "Delete", ja: "削除" },
  "common.edit": { en: "Edit", ja: "編集" },
  "common.close": { en: "Close", ja: "閉じる" },
  "common.loading": { en: "Loading...", ja: "読み込み中..." },
  "common.error": { en: "Error", ja: "エラー" },
  "common.connect": { en: "Connect", ja: "接続" },
  "common.disconnect": { en: "Disconnect", ja: "切断" },
  "common.connected": { en: "Connected", ja: "接続済み" },
  "common.clear": { en: "Clear", ja: "クリア" },

  // ── Auth ──
  "auth.title": { en: "SHOGUN", ja: "SHOGUN" },
  "auth.signin": { en: "Sign in to your account", ja: "アカウントにサインイン" },
  "auth.signup": { en: "Create your account", ja: "アカウントを作成" },
  "auth.reset": { en: "Reset your password", ja: "パスワードをリセット" },
  "auth.email": { en: "Email", ja: "メールアドレス" },
  "auth.password": { en: "Password", ja: "パスワード" },
  "auth.signin_btn": { en: "SIGN IN", ja: "サインイン" },
  "auth.signup_btn": { en: "CREATE ACCOUNT", ja: "アカウント作成" },
  "auth.reset_btn": { en: "SEND RESET LINK", ja: "リセットリンクを送信" },
  "auth.google": { en: "Continue with Google", ja: "Googleで続ける" },
  "auth.or": { en: "or", ja: "または" },
  "auth.forgot": { en: "Forgot password?", ja: "パスワードを忘れた方" },
  "auth.no_account": { en: "Don't have an account? Sign up", ja: "アカウントをお持ちでない方はこちら" },
  "auth.has_account": { en: "Already have an account? Sign in", ja: "アカウントをお持ちの方はこちら" },
  "auth.trial": { en: "7-day free trial · No credit card required", ja: "7日間無料トライアル · クレジットカード不要" },
  "auth.byok": { en: "BYOK — Bring your own API key", ja: "BYOK — お好みのAPIキーを使用" },
  "auth.reset_sent": { en: "Password reset link sent to your email.", ja: "パスワードリセットリンクをメールに送信しました。" },
  "auth.check_email": { en: "Check your email to confirm your account.", ja: "メールでアカウントを確認してください。" },

  // ── Sidebar ──
  "sidebar.new_chat": { en: "New Chat", ja: "新しいチャット" },
  "sidebar.search": { en: "Search", ja: "検索" },
  "sidebar.meetings": { en: "Meeting Notes", ja: "議事録" },
  "sidebar.agents": { en: "Agents", ja: "エージェント" },
  "sidebar.recents": { en: "Recents", ja: "最近" },
  "sidebar.no_recent": { en: "No recent activity", ja: "最近のアクティビティなし" },
  "sidebar.context_on": { en: "Context enabled", ja: "コンテキスト有効" },
  "sidebar.context_off": { en: "Context paused", ja: "コンテキスト一時停止" },
  "sidebar.settings": { en: "Settings", ja: "設定" },
  "sidebar.logout": { en: "Log out", ja: "ログアウト" },
  "sidebar.beta": { en: "Beta", ja: "ベータ" },
  "sidebar.local": { en: "Local", ja: "ローカル" },
  "sidebar.pro": { en: "Pro", ja: "プロ" },
  "sidebar.local_user": { en: "Local User", ja: "ローカルユーザー" },

  // ── Chat ──
  "chat.title": { en: "What's on your mind today?", ja: "今日は何について話しますか？" },
  "chat.subtitle": { en: "Ask anything — SHOGUN has your full work context.", ja: "何でも聞いてください — SHOGUNはあなたの作業コンテキストを把握しています。" },
  "chat.placeholder": { en: "Ask SHOGUN...", ja: "SHOGUNに聞く..." },
  "chat.no_key": { en: "Add your API key in Settings to start chatting", ja: "チャットを始めるには設定でAPIキーを追加してください" },
  "chat.using": { en: "Using", ja: "使用中:" },
  "chat.new_chat": { en: "New Chat", ja: "新しいチャット" },
  "chat.no_key_short": { en: "No key", ja: "キーなし" },
  "chat.stop": { en: "Stop", ja: "停止" },
  "chat.thinking": { en: "Thinking...", ja: "考え中..." },
  "chat.prompt_summary": { en: "Summarize what I worked on today", ja: "今日の作業内容をまとめて" },
  "chat.prompt_decisions": { en: "What were the key decisions from my last meeting?", ja: "前回の会議での重要な決定事項は？" },
  "chat.prompt_email": { en: "Draft a follow-up email based on my recent Slack conversations", ja: "最近のSlackの会話に基づいてフォローアップメールを作成して" },
  "chat.prompt_tasks": { en: "What tasks should I prioritize tomorrow?", ja: "明日優先すべきタスクは？" },

  // ── Search ──
  "search.placeholder": { en: "Search your memory...", ja: "記憶を検索..." },
  "search.no_results": { en: "No results found", ja: "結果が見つかりません" },
  "search.no_captures": { en: "No captures yet", ja: "キャプチャはまだありません" },
  "search.try_different": { en: "Try a different search term", ja: "別の検索語を試してください" },
  "search.will_start": { en: "SHOGUN will start capturing your screen activity", ja: "SHOGUNがスクリーンキャプチャを開始します" },
  "search.load_more": { en: "Load more results", ja: "さらに読み込む" },
  "search.searching": { en: "Searching...", ja: "検索中..." },
  "search.clear": { en: "Clear search", ja: "検索をクリア" },

  // ── Capture Detail ──
  "detail.copy": { en: "Copy", ja: "コピー" },
  "detail.copied": { en: "Copied!", ja: "コピー済み!" },
  "detail.delete_title": { en: "Delete this capture?", ja: "このキャプチャを削除しますか？" },
  "detail.delete_confirm": { en: "This action cannot be undone.", ja: "この操作は元に戻せません。" },
  "detail.deleting": { en: "Deleting...", ja: "削除中..." },

  // ── Meeting Notes ──
  "meetings.title": { en: "Meeting Notes", ja: "議事録" },
  "meetings.desc": { en: "Record your meetings. SHOGUN transcribes and summarizes automatically.", ja: "会議を録音。SHOGUNが自動で文字起こしと要約を行います。" },
  "meetings.beta_label": { en: "Beta — Whisper transcription coming soon", ja: "ベータ — Whisper文字起こし近日公開" },
  "meetings.start": { en: "START RECORDING", ja: "録音を開始" },
  "meetings.stop": { en: "STOP RECORDING", ja: "録音を停止" },
  "meetings.processing": { en: "PROCESSING...", ja: "処理中..." },
  "meetings.recording": { en: "Recording in progress...", ja: "録音中..." },
  "meetings.recent": { en: "RECENT MEETINGS", ja: "最近の会議" },
  "meetings.summary": { en: "SUMMARY", ja: "要約" },
  "meetings.transcript": { en: "TRANSCRIPT", ja: "文字起こし" },
  "meetings.error": { en: "Meeting recording is not available yet. This feature requires microphone access and is coming in a future update.", ja: "会議の録音はまだ利用できません。この機能にはマイクへのアクセスが必要で、今後のアップデートで提供予定です。" },

  // ── Agents ──
  "agents.title": { en: "AGENTS", ja: "エージェント" },
  "agents.my_agents": { en: "MY AGENTS", ja: "マイエージェント" },
  "agents.activity": { en: "ACTIVITY", ja: "アクティビティ" },
  "agents.create": { en: "+ CREATE NEW AGENT", ja: "+ 新規エージェント作成" },
  "agents.create_btn": { en: "CREATE AGENT", ja: "エージェントを作成" },
  "agents.update_btn": { en: "UPDATE AGENT", ja: "エージェントを更新" },
  "agents.saving": { en: "SAVING...", ja: "保存中..." },
  "agents.run_now": { en: "Run Now", ja: "今すぐ実行" },
  "agents.running": { en: "Running...", ja: "実行中..." },
  "agents.deleting": { en: "Deleting...", ja: "削除中..." },
  "agents.no_agents": { en: "No agents yet. Create one to automate your workflow.", ja: "エージェントはまだありません。ワークフローを自動化するために作成しましょう。" },
  "agents.no_runs": { en: "No agent runs yet.", ja: "エージェントの実行履歴はまだありません。" },
  "agents.name_placeholder": { en: "Agent name (e.g., Email Organizer)", ja: "エージェント名（例: メール整理）" },
  "agents.desc_placeholder": { en: "Description (optional)", ja: "説明（任意）" },
  "agents.instructions_placeholder": { en: "Instructions — Tell the agent what to do in natural language", ja: "指示 — エージェントにやってほしいことを自然言語で記述" },
  "agents.schedule": { en: "Schedule", ja: "スケジュール" },
  "agents.tools": { en: "Tools", ja: "ツール" },
  "agents.cron_placeholder": { en: "Cron expression (e.g., 0 9 * * 1-5)", ja: "Cron式（例: 0 9 * * 1-5）" },
  "agents.name_required": { en: "Name and instructions are required", ja: "名前と指示は必須です" },
  "agents.api_not_configured": { en: "API URL not configured. Set VITE_API_URL.", ja: "API URLが設定されていません。VITE_API_URLを設定してください。" },

  // ── Settings ──
  "settings.title": { en: "SETTINGS", ja: "設定" },
  "settings.capture": { en: "CAPTURE", ja: "キャプチャ" },
  "settings.auto_start": { en: "Auto-start capture on launch", ja: "起動時にキャプチャを自動開始" },
  "settings.interval": { en: "Capture interval (seconds)", ja: "キャプチャ間隔（秒）" },
  "settings.max_content": { en: "Max content length per capture", ja: "キャプチャあたりの最大コンテンツ長" },
  "settings.excluded": { en: "EXCLUDED APPS", ja: "除外アプリ" },
  "settings.excluded_desc": { en: "These apps will not be captured by SHOGUN.", ja: "これらのアプリはSHOGUNにキャプチャされません。" },
  "settings.app_placeholder": { en: "App name...", ja: "アプリ名..." },
  "settings.add": { en: "Add", ja: "追加" },
  "settings.api_keys": { en: "API KEYS (BYOK)", ja: "APIキー (BYOK)" },
  "settings.api_keys_desc": { en: "Bring your own API keys. SHOGUN charges $0 for AI usage.", ja: "お好みのAPIキーを使用。SHOGUNはAI利用料$0。" },
  "settings.data": { en: "DATA", ja: "データ" },
  "settings.retention": { en: "Retention (days, empty = forever)", ja: "保持期間（日数、空=永久）" },
  "settings.services": { en: "CONNECTED SERVICES", ja: "接続サービス" },
  "settings.services_desc": { en: "Connect services so SHOGUN agents can take action on your behalf.", ja: "SHOGUNエージェントが代わりにアクションを実行できるようサービスを接続します。" },
  "settings.mcp": { en: "MCP SERVERS", ja: "MCPサーバー" },
  "settings.mcp_desc": { en: "Add MCP servers to extend your agent's capabilities. Any MCP-compatible server can be connected.", ja: "MCPサーバーを追加してエージェントの機能を拡張。MCP互換サーバーを接続可能。" },
  "settings.mcp_add": { en: "+ Add MCP Server", ja: "+ MCPサーバーを追加" },
  "settings.mcp_name": { en: "Server name", ja: "サーバー名" },
  "settings.mcp_url": { en: "Server URL (e.g., https://mcp.example.com/sse)", ja: "サーバーURL（例: https://mcp.example.com/sse）" },
  "settings.remove": { en: "Remove", ja: "削除" },
  "settings.account": { en: "ACCOUNT", ja: "アカウント" },
  "settings.manage_sub": { en: "Manage Subscription", ja: "サブスクリプション管理" },
  "settings.signout": { en: "Sign Out", ja: "サインアウト" },
  "settings.language": { en: "LANGUAGE", ja: "言語" },

  // ── Onboarding ──
  "onboard.tagline": { en: "Your work doesn't stop when you sleep.", ja: "あなたが寝ている間も、仕事は止まらない。" },
  "onboard.desc": { en: "SHOGUN captures everything you see on your screen, builds a persistent Work Memory, and runs agents that work while you sleep.", ja: "SHOGUNはスクリーン上のすべてを記録し、永続的なWork Memoryを構築。あなたが眠っている間もエージェントが働きます。" },
  "onboard.feature_memory": { en: "Work Memory", ja: "ワークメモリ" },
  "onboard.feature_memory_desc": { en: "Everything on your screen, searchable. Never explain your work to AI again.", ja: "スクリーン上のすべてが検索可能に。AIに状況を説明する必要はもうありません。" },
  "onboard.feature_agent": { en: "Always-on Agent", ja: "常時稼働エージェント" },
  "onboard.feature_agent_desc": { en: "Set the rules. Emails sorted, tasks extracted, briefs prepared by morning.", ja: "ルールを設定するだけ。メール整理、タスク抽出、朝までにブリーフ準備完了。" },
  "onboard.feature_byok": { en: "BYOK", ja: "BYOK" },
  "onboard.feature_byok_desc": { en: "Bring your own API key. We charge $0 for AI usage.", ja: "お好みのAPIキーを使用。AI利用料は$0。" },
  "onboard.get_started": { en: "GET STARTED", ja: "始める" },
  "onboard.skip": { en: "Skip for now", ja: "今はスキップ" },
  "onboard.skip_all": { en: "Skip setup — go to app", ja: "セットアップをスキップ" },
  "onboard.next": { en: "NEXT", ja: "次へ" },
  "onboard.done": { en: "START USING SHOGUN", ja: "SHOGUNを使い始める" },

  // ── Onboarding: Demo ──
  "onboard.demo_title": { en: "See it in action", ja: "動作を見る" },
  "onboard.demo_desc": { en: "Here's what SHOGUN does for you — in 30 seconds.", ja: "SHOGUNがあなたのためにすること — 30秒でご紹介。" },
  "onboard.demo_capture": { en: "Captures your screen silently", ja: "静かにスクリーンをキャプチャ" },
  "onboard.demo_search": { en: "Instant recall — ask anything", ja: "即座に呼び出し — 何でも聞ける" },
  "onboard.demo_agent": { en: "Agents work while you sleep", ja: "エージェントがあなたの代わりに働く" },

  // ── Onboarding: Permissions ──
  "onboard.perm_title": { en: "ACCESSIBILITY ACCESS", ja: "アクセシビリティ権限" },
  "onboard.perm_desc": { en: "SHOGUN needs Accessibility permission to read text from your screen.", ja: "SHOGUNがスクリーン上のテキストを読み取るにはアクセシビリティ権限が必要です。" },
  "onboard.perm_how": { en: "How to enable:", ja: "有効にする方法:" },
  "onboard.perm_step1": { en: "Open System Settings", ja: "システム設定を開く" },
  "onboard.perm_step2": { en: "Go to Privacy & Security → Accessibility", ja: "プライバシーとセキュリティ → アクセシビリティへ" },
  "onboard.perm_step3": { en: "Toggle SHOGUN to ON", ja: "SHOGUNをオンに切り替え" },
  "onboard.perm_local": { en: "Your data stays local. Nothing leaves your Mac without your permission.", ja: "データはローカルに保存。許可なくMacの外に出ることはありません。" },
  "onboard.perm_open": { en: "OPEN SYSTEM SETTINGS", ja: "システム設定を開く" },
  "onboard.perm_check": { en: "I've enabled it — Check again", ja: "有効にしました — 再チェック" },
  "onboard.perm_checking": { en: "Checking...", ja: "確認中..." },
  "onboard.perm_timeout": { en: "Automatic detection timed out. Click \"Check again\" after enabling the permission, or skip and enable it later in System Settings.", ja: "自動検出がタイムアウトしました。権限を有効にした後「再チェック」をクリックするか、スキップして後でシステム設定から有効にしてください。" },

  // ── Onboarding: API Key ──
  "onboard.key_title": { en: "ADD YOUR API KEY", ja: "APIキーを追加" },
  "onboard.key_desc": { en: "SHOGUN uses your own AI key. No markup, no throttling, full model access.", ja: "SHOGUNはあなた自身のAIキーを使用。マークアップなし、スロットリングなし、フルモデルアクセス。" },
  "onboard.key_later": { en: "You can add this later in Settings.", ja: "後で設定から追加できます。" },

  // ── Onboarding: Ready ──
  "onboard.ready_title": { en: "YOU'RE ALL SET", ja: "準備完了" },
  "onboard.ready_desc": { en: "SHOGUN is now capturing your screen activity.", ja: "SHOGUNがスクリーンキャプチャを開始しました。" },
  "onboard.ready_hint": { en: "Use ⌘K to search your memory at any time. SHOGUN runs silently in your menu bar.", ja: "⌘Kでいつでもメモリを検索できます。SHOGUNはメニューバーで静かに動作します。" },
} as const;

type TranslationKey = keyof typeof translations;

interface I18nContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: TranslationKey) => string;
}

const I18nContext = createContext<I18nContextType>({
  locale: "en",
  setLocale: () => {},
  t: (key) => key,
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    try {
      return (localStorage.getItem("shogun_locale") as Locale) || "en";
    } catch {
      return "en";
    }
  });

  const setLocale = useCallback((newLocale: Locale) => {
    setLocaleState(newLocale);
    try {
      localStorage.setItem("shogun_locale", newLocale);
    } catch { /* ignore */ }
  }, []);

  const t = useCallback(
    (key: TranslationKey): string => {
      const entry = translations[key];
      if (!entry) return key;
      return entry[locale] || entry.en;
    },
    [locale],
  );

  return (
    <I18nContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}

/** Floating language toggle button — renders in bottom-right corner */
export function LanguageToggle() {
  const { locale, setLocale } = useI18n();
  return (
    <button
      onClick={() => setLocale(locale === "en" ? "ja" : "en")}
      className="fixed z-50 flex items-center gap-1.5 px-3 py-1.5 text-xs transition-opacity hover:opacity-80"
      style={{
        bottom: 16,
        right: 16,
        background: "var(--bg-tertiary)",
        border: "1px solid var(--border)",
        color: "var(--text-secondary)",
      }}
      title={locale === "en" ? "日本語に切り替え" : "Switch to English"}
    >
      <span style={{ fontSize: 14 }}>{locale === "en" ? "🇯🇵" : "🇺🇸"}</span>
      <span>{locale === "en" ? "日本語" : "English"}</span>
    </button>
  );
}
