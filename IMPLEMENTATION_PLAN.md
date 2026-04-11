# SHOGUN V2 Implementation Plan

> テキストDの全要件に基づく実装計画。フェーズ順に実行。

---

## Phase 0: デザインシステム基盤 (Foundation)

全画面に先立ち、CSS変数・フォント・共通コンポーネントを再構築。

### 0-1. CSS変数・グローバルスタイル刷新
- `index.css`: 全CSS変数をテキストD仕様に置換
  - カラー: `--bg-base`, `--bg-surface`, `--gold`, `--text-primary` 等
  - Radius: `--radius-sm/md/lg/full` (0px → 4-14px)
  - Shadow: `--shadow-sm/md/lg/glow`
  - Animation: `transition-fast/normal/slow`, `pulse`, `slideUp`, `fadeIn`
- フォント: Bebas Neue + DM Sans → **Inter + Noto Sans JP + JetBrains Mono**
- タイポグラフィ: size-xs〜size-2xl、weight-regular/medium/semibold
- スペーシング: space-xs〜space-2xl

### 0-2. Tauriウィンドウ設定
- `tauri.conf.json`: デフォルト860×600、最小640×480
- hiddenTitleBar、macOS信号機ボタン標準配置
- ウィンドウborder-radius 12px

### 0-3. i18n更新
- `i18n.tsx`: 新画面（Memory, Routines, Command Palette等）の翻訳キー追加
- フォント変更に合わせたfont-family更新

---

## Phase 1: 左サイドバー再構築

### 1-1. Sidebar.tsx 全面書き直し
- 幅240px固定、背景 `--bg-base`
- ヘッダ: 将軍家紋アイコン + "SHOGUN" テキスト
- ナビ項目: New Thread, Search, Agents, Memory, Meeting Notes, Routines
  - 各36px高、radius-md、アイコン16px、hover/active状態
- Recentsセクション: ラベル + 最近のスレッド一覧
- 下部固定: Memory Activeバッジ (稼働状態ドット) + アカウント行
- アカウントメニュー: Settings, Upgrade Plan, Download Mobile App, Give Feedback, Help Center, Changelog, Get 2 Months Free, Logout

### 1-2. App.tsx ルーティング更新
- Page型に `memory`, `routines`, `thread`, `focus`, `briefing` 追加
- サイドバーナビと連動

---

## Phase 2: メイン画面群

### 2-1. New Thread (Home) — 全面リデザイン
- メインコピー: "What should SHOGUN handle today?"
- インプットボックス: 720px幅、bg-surface、radius-lg、gold focus glow
- ツールバー: ファイル添付、コンテキスト設定、Agent/Memoryモードトグル(pill)、マイク、送信ボタン
- 接続アプリバー: Connected apps一覧
- サジェストカード: 2×2グリッド

### 2-2. Search — 自然言語検索
- 現在のSearchBar + CaptureListをベースに
- コンテキスト付き検索結果（前後の流れ、関連ドキュメント同時提示）
- フィルタ: プロジェクト、人物、期間

### 2-3. Agents — 全面リデザイン
- アクティブエージェント: "RUNNING"ラベル、Gold点滅ドット、停止ボタン
- エージェントライブラリ: 2カラムグリッド、プリセット5種
  - Meeting Closer, Email Drafter, Daily Briefer, Task Extractor, Pipe Builder(Pro)
- 各カード: アイコン + 名前 + 説明 + トリガー条件 + トグルスイッチ
- 「+ New Agent」でカスタムエージェント作成

### 2-4. Memory (新規) — SHOGUN独自
- メモリビジュアライザー (Pro): ナレッジグラフ120px高
- 統計バー: Total Memories, People Tracked, Projects, Last Captured
- Memoryフィード: タイムライン形式（左ドット + 縦線 + カード）
- フィルタタブ: All / People / Projects / Tasks / Documents

### 2-5. Meeting Notes — リデザイン
- セットアップウィザード: 3ステップ（マイク許可、カレンダー接続、初回録音）
- 会議後自動生成（SHOGUN独自）:
  - Summary (L1自動)
  - Action Items (L2承認待ち)
  - Draft Email (L2承認待ち、[Send][Edit][Dismiss])

### 2-6. Routines (新規)
- 2カラムグリッド: Create Custom + プリセット6種
- プリセット: Morning Briefing, EOD Digest, Weekly Review, Agent Digest, Communication Review, Monthly Review
- 各カード: タイトル + 説明 + スケジュール + Popularバッジ

---

## Phase 3: オーバーレイ・モーダル群

### 3-1. Command Palette (⌘+Space)
- 640px幅、画面上部1/3中央フローティング
- インプット + コンテキストバー（現在のアクティブウィンドウ表示）
- 結果リスト: Actions / Navigation / Memory / Settings グループ
- フッタ: ショートカットヒント
- scale 0.96→1.0 + fade 150msアニメーション

### 3-2. Agent Approval Toast (L2)
- 画面右下固定、380px幅
- アクション種別アイコン + タイトル + プレビュー2行
- [Send/Execute] [Edit] [Dismiss] ボタン
- 30秒タイムアウトバー (gold→transparent)
- slideUp + fade 200msアニメーション

### 3-3. Focus Mode
- 全画面オーバーレイ (rgba(10,10,10,0.95) + blur(8px))
- 中央カード: "FOCUS"ラベル + タスク名 + コンテキストメモ
- 完了ボタン (gold) + "他のタスクを見る"リンク

### 3-4. Daily Briefing
- 全画面オーバーレイ、初回起動 or 8:00トリガー
- 日付 + グリーティング
- セクション: 今日の会議 / やり残し / 優先返信
- 閉じるボタン右上

---

## Phase 4: Settings 再構築

### 4-1. Settings レイアウト
- 左ナビ240px + 右コンテンツ
- セクション: General, System, Appearance, Privacy Controls, Data Controls, Model & BYOK, Agents, Meetings, Keyboard Shortcuts, Integrations, Subscription, Support

### 4-2. Privacy Controls (強化)
- Context Awareness説明カード
- Pause: 5min / 15min / 30min / 1hour / Until next launch
- Delete Data: Last 5min / 15min / Custom
- Exclude apps: [Manage] → モーダル（アイコン + 名前 + トグル）

### 4-3. Model & BYOK (Pro)
- Provider選択: Anthropic / OpenAI / Google / Custom
- APIキー入力（マスク表示）
- ローカルモデル接続 (Ollama endpoint)
- 中華モデルオプトイン（チェック + 警告文）
- BYOK免責文

---

## Phase 5: バックエンド拡張

### 5-1. Rust: Memory知識グラフ
- storage/mod.rs: knowledge_graph テーブル (nodes + edges)
- 自動エンティティ抽出 (people, projects, tasks)
- Hot/Warm/Cold 3層メモリ管理

### 5-2. Rust: イベントドリブンキャプチャ
- capture/mod.rs: ポーリング → イベントドリブン差分キャプチャに変更
- アクティブウィンドウ切り替え検知
- CPU/バッテリー自動調整

### 5-3. Rust: 会議自動検知
- CoreAudio + Whisper.cpp統合
- Zoom/Meet/Teams音声自動検知・録音
- 話者分離

### 5-4. API: Routinesエンドポイント
- CRUD: /routines
- プリセットテンプレート
- Cron実行スケジューラ統合

### 5-5. API: Memory API (Pro)
- GET /memory/graph — ナレッジグラフデータ
- GET /memory/stats — 統計
- GET /memory/feed — タイムラインフィード

### 5-6. Supabase: スキーマ拡張
- knowledge_nodes, knowledge_edges テーブル
- routines テーブル
- focus_sessions テーブル

---

## Phase 6: 統合・連携

### 6-1. ブラウザ拡張 (Chrome/Safari)
### 6-2. Gmail/Outlook統合
### 6-3. Calendar統合
### 6-4. Slack/Teams統合
### 6-5. Notion/Docs/Confluence統合

---

## Phase 7: メニューバーアイコン

- 16×16px 将軍家紋SVG
- 状態: 稼働中(gold), 停止(disabled), 処理中(pulse), エラー(error)
- クリックでCommand Palette起動

---

## 実行優先度

| 優先度 | フェーズ | 理由 |
|--------|---------|------|
| P0 | Phase 0 (デザイン基盤) | 全画面の前提条件 |
| P0 | Phase 1 (サイドバー) | ナビゲーション基盤 |
| P1 | Phase 2-1〜2-3 (Home, Search, Agents) | コアUX |
| P1 | Phase 3-1 (Command Palette) | グローバルUXの要 |
| P2 | Phase 2-4 (Memory) | SHOGUN独自の差別化 |
| P2 | Phase 2-5, 2-6 (Meeting Notes, Routines) | 機能拡充 |
| P2 | Phase 3-2〜3-4 (Toast, Focus, Briefing) | UX磨き |
| P3 | Phase 4 (Settings) | 詳細設定 |
| P3 | Phase 5 (バックエンド拡張) | 機能裏側 |
| P4 | Phase 6 (統合) | 外部連携 |
| P4 | Phase 7 (メニューバー) | 仕上げ |

---

Last updated: April 2026
