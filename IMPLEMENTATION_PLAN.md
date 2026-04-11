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

## Phase 8: エージェント実行エンジン (Agent Execution) — P0

SHOGUNの核心機能。Memory + Action の "Action" を完成させる。

### 現状
- API: `agent-executor.ts` にMCPツール統合・実行ログ・コンテキスト注入が存在
- API: `POST /agents/:id/run` エンドポイントあり
- API: `agent_runs` テーブル（status, output_summary）あり
- Frontend: AgentsPage.tsx のトグル/CRUDはクライアント状態のみ

### 8-1. エージェント実行パイプライン完成
- `api/src/services/agent-executor.ts`: L1(自動)/L2(承認待ち)/L3(自律)の実行レベル実装
- コンテキスト注入: 直近キャプチャ + knowledge_nodes からの関連情報をプロンプトに注入
- ツール実行: Gmail送信、Calendar作成、Slack投稿の実ツール呼び出し
- MCP サーバー経由の外部ツール実行

### 8-2. スケジュール実行（Cron）
- `api/src/services/scheduler.ts`: cron-parser ベースのジョブスケジューラ
- エージェントの `schedule` フィールドでcron式を設定
- Cloud Run Jobs or Supabase Edge Functions での定期実行

### 8-3. フロントエンド接続
- AgentsPage.tsx: トグルON → `POST /agents/:id` で `enabled: true` + schedule 保存
- AgentsPage.tsx: 手動実行ボタン → `POST /agents/:id/run` 呼び出し
- AgentToast.tsx: L2承認トーストをWebSocket/SSEでリアルタイム受信
- 実行結果の表示（成功/失敗/出力サマリー）

### 8-4. プリセットエージェント実装
- **Meeting Closer**: 会議終了後 → 議事録要約 + Action Items 抽出 + フォローアップメール下書き
- **Email Drafter**: キャプチャ内容から返信すべきメールを検知 → 下書き生成
- **Daily Briefer**: 毎朝8:00 → 昨日のキャプチャ + カレンダーから日次要約
- **Task Extractor**: キャプチャからタスクを自動抽出 → リスト化

---

## Phase 9: Whisper.cpp 音声キャプチャ — P0

会議キャプチャを実動作させる。PM/オペレーター向けのキラー機能。

### 現状
- Rust: `capture/audio.rs` にZoom/Meet/Teams検知 + whisper-cpp CLI呼び出しコードあり
- Rust: macOS `screencapture` で音声取得、Apple Speech.framework フォールバックあり
- Tauri: `start_meeting_recording` / `stop_meeting_recording` はスタブ（エラー返却）

### 9-1. Whisper.cpp バイナリ統合
- whisper-cpp の `base.en` モデル（~500MB）をアプリバンドルまたは初回起動時ダウンロード
- Apple Silicon (Metal) 最適化ビルド
- `capture/audio.rs`: スタブ → 実際の `screencapture` + `whisper-cpp` パイプライン接続

### 9-2. 会議自動検知 → 自動録音
- `AudioCaptureEngine`: Zoom/Meet/Teams/Webex プロセス検知で自動開始
- ユーザー通知（メニューバー点滅 + Notification）
- 録音中の一時停止/再開サポート

### 9-3. トランスクリプション処理
- リアルタイムストリーミング（30秒チャンクで逐次処理）
- 話者分離（whisper-cpp の `--diarize` フラグ）
- `AudioTranscript` 構造体: text, segments[{start, end, speaker, text}], duration

### 9-4. フロントエンド接続
- MeetingNotesPage.tsx: プレースホルダー → Tauri command 経由でリアルデータ表示
- 録音状態のリアルタイム表示（録音中タイマー、波形）
- トランスクリプト + 自動生成Action Items の表示

---

## Phase 10: Stripe 決済フロー — P0

収益化の基盤。7日間無料トライアル → 有料サブスクリプション。

### 現状
- API: `routes/stripe.ts` にチェックアウト・ポータル・Webhook ハンドラあり
- API: `profiles` テーブルに subscription_status, stripe_customer_id あり
- API: 環境変数で月額/年額プランID設定
- Frontend: SettingsPage の Subscription セクションはUI表示のみ

### 10-1. Stripe 環境セットアップ
- Stripe ダッシュボードで本番プロダクト・プラン作成
  - Monthly: $62/mo (`price_monthly`)
  - Annual: $49/mo ($588/yr) (`price_annual`)
- Webhook エンドポイント登録（`/billing/webhook`）
- テスト環境 → 本番キー切り替えフロー

### 10-2. チェックアウトフロー完成
- `POST /billing/checkout`: trial_period_days=7, success/cancel URL設定
- AuthScreen.tsx or OnboardingScreen.tsx → サインアップ後に自動トライアル開始
- トライアル期限表示（Settings + DailyBriefing）

### 10-3. サブスクリプション管理
- Settings → Subscription: 現在のプラン表示、アップグレード/ダウングレード
- `POST /billing/portal`: Stripe Customer Portal へリダイレクト
- Webhook: `invoice.payment_failed` → アプリ内通知 + グレースフルデグレード

### 10-4. Pro 機能ゲート
- フロントエンド: `subscription_status` チェックでPro機能をロック/アンロック
- 無料ユーザー: キャプチャ + 検索 + 基本チャット
- Proユーザー: エージェント実行 + セマンティック検索 + Meeting Notes + Routines

---

## Phase 11: セマンティック検索 (pgvector) — P1

「意味で検索」を可能にする。FTS5テキスト検索との併用。

### 現状
- API: `routes/search.ts` に semantic/text モード切り替えあり
- API: OpenAI `text-embedding-3-small` でエンべディング生成
- API: Supabase RPC `search_captures_semantic` 呼び出しあり
- Sync: キャプチャ push 時にエンべディング生成済み

### 11-1. Supabase pgvector セットアップ
- `captures` テーブルの `embedding` カラム確認・インデックス最適化
- `search_captures_semantic` RPC関数のパフォーマンスチューニング
- similarity threshold 調整（現在0.5 → ユーザーテストで最適化）

### 11-2. フロントエンド統合
- SearchBar.tsx: 検索モード切り替え UI（Text / Semantic / Hybrid）
- 検索結果にスコア表示（関連度%）
- 自然言語クエリ対応（「先週のデザインレビューで話した料金の話」）

### 11-3. ハイブリッド検索
- FTS5 (ローカル即座) + pgvector (クラウド意味) の並列実行
- ローカルFTS5結果を即表示 → pgvector結果で補完・リランク
- オフライン時はFTS5のみにフォールバック

---

## Phase 12: OAuth 統合 (Gmail / Calendar / Slack) — P1

Daily Briefing と Agent の実効性を支える外部サービス接続。

### 現状
- API: `routes/integrations.ts` に Google/Slack OAuth フロー実装あり
- API: `service_tokens` テーブルにトークン保存
- API: スコープ設定済み（Gmail: gmail.modify, Calendar: calendar.events, Slack: channels:read + chat:write）
- Frontend: 接続モーダルはUI表示のみ

### 12-1. Google OAuth 完成
- Google Cloud Console: OAuth consent screen + credentials 設定
- `GET /auth/service/gmail/url` → Google OAuth画面 → callback → トークン保存
- Calendar も同一Google OAuthフローで同時取得
- トークンリフレッシュ自動化

### 12-2. Slack OAuth 完成
- Slack App: Bot scopes 設定（channels:read, chat:write, users:read）
- OAuth V2フロー → workspace アクセストークン保存
- チャンネルリスト取得 → Agent がメッセージ送信可能に

### 12-3. フロントエンド接続
- HomePage.tsx: "Connected Apps" バーに実際の接続状態表示
- Settings > Integrations: 各サービスの接続/切断ボタン → API呼び出し
- 接続成功時のフィードバック（トースト通知）

### 12-4. データ取得パイプライン
- Gmail: 未読メール取得 → Daily Briefing の「優先返信」セクション
- Calendar: 今日の予定取得 → Daily Briefing の「今日の会議」セクション
- Slack: 未読メンション取得 → Agent のコンテキストに注入

---

## Phase 13: Morning Briefing 自動生成 — P1

「起きたらデスクに座る前に昨日の要約が出てる」体験。

### 現状
- API: `routes/digest.ts` に生成・履歴・共有エンドポイントあり
- API: `digests` テーブル（summary, highlights, agent_activity, share_token）あり
- Frontend: DailyBriefing.tsx は100%プレースホルダーデータ

### 13-1. Digest 生成ロジック完成
- `api/src/services/digest-generator.ts`:
  - 入力: 過去24hキャプチャ + Calendar予定 + Gmail未読 + Agent実行ログ
  - LLM（Claude/GPT）で要約生成
  - 出力: summary, highlights[], action_items[], meetings_today[]

### 13-2. 自動トリガー
- Cron: 毎朝 7:00 JST（ユーザーのタイムゾーン設定に基づく）
- Supabase Edge Function or Cloud Run Job で実行
- 生成完了 → Push通知（Tauri Notification plugin）

### 13-3. フロントエンド接続
- DailyBriefing.tsx: `GET /digest/today` からリアルデータ取得
- プレースホルダー → 実データ表示に切り替え
- アプリ起動時（8:00-10:00）に自動表示

### 13-4. 共有機能
- `GET /digest/share/:token` で公開リンク生成
- チームメンバーにリンクをSlack/メールで共有可能

---

## Phase 14: オンボーディング・エラーハンドリング・UX磨き — P1

初回体験の質と、エッジケースでの堅牢性。

### 14-1. オンボーディングフロー実装
- OnboardingScreen.tsx: 現UIシェル → 実際の権限リクエストフロー
  - Step 1: Welcome + 価値提案
  - Step 2: Accessibility API 許可リクエスト（`check_accessibility` → System Preferences 誘導）
  - Step 3: Screen Recording 許可（`check_screen_recording` → System Preferences 誘導）
  - Step 4: マイク許可（Meeting Notes 用、スキップ可）
  - Step 5: APIキー設定 or SHOGUN デフォルトキーで開始
  - Step 6: 初回キャプチャデモ（3秒で「動いてる！」体験）

### 14-2. エラーハンドリング・グレースフルデグレード
- APIキー未設定 → 設定画面への誘導バナー（チャット不可ではなくガイド）
- ネットワークオフライン → ローカルモード自動切り替え（FTS5検索のみ、同期キュー蓄積）
- Whisper.cpp 未インストール → 自動ダウンロード提案 or Apple Speech フォールバック
- Stripe 決済失敗 → グレースフル通知 + 3日間猶予期間
- キャプチャ権限なし → ステータスバー警告 + 再リクエストボタン

### 14-3. アニメーション・マイクロインタラクション
- ゴールドアクセント: フォーカス時のglow（box-shadow: 0 0 0 2px rgba(201,168,76,0.3)）
- ページ遷移: fadeIn 150ms + translateY(4px → 0)
- Agent実行中: ゴールドドットpulseアニメーション
- 送信ボタン: press scale(0.95) → release scale(1.0) 100ms
- サイドバー開閉: width 240px ↔ 0px 200ms ease
- トースト: slideUp 200ms + 30秒タイムアウトバー
- キャプチャ成功: ステータスバーに一瞬ゴールドフラッシュ
- CSS: `transition: all 150ms cubic-bezier(0.4, 0, 0.2, 1)` をベースに

---

## 除外項目（V2以降）

以下はV1ローンチには含めない:
- ~~ナレッジグラフ可視化~~ — Memory統計のみ提供、グラフUIは V2
- ~~Pipe Builder（ノーコードオートメーション）~~ — Pro V2 機能
- ~~プライバシーダッシュボード~~ — Settings の Privacy Controls で代替
- ~~エージェント実行ログ監査~~ — agent_runs テーブルは保持するがUI表示は V2

---

## 実行優先度（更新版）

| 優先度 | フェーズ | 状態 | 理由 |
|--------|---------|------|------|
| ~~P0~~ | ~~Phase 0 (デザイン基盤)~~ | **完了** | — |
| ~~P0~~ | ~~Phase 1 (サイドバー)~~ | **完了** | — |
| ~~P1~~ | ~~Phase 2 (メイン画面群)~~ | **完了** | — |
| ~~P1~~ | ~~Phase 3 (オーバーレイ)~~ | **完了** | — |
| ~~P2~~ | ~~Phase 4 (Settings)~~ | **完了** | — |
| **P0** | **Phase 8 (エージェント実行)** | 未着手 | 最重要差別化。Memory→Actionの核心 |
| **P0** | **Phase 9 (Whisper音声)** | 未着手 | PM向けキラー機能。会議キャプチャ |
| **P0** | **Phase 10 (Stripe決済)** | 未着手 | 収益化基盤。ローンチ必須 |
| **P1** | **Phase 11 (セマンティック検索)** | 未着手 | 意味検索。競合差別化 |
| **P1** | **Phase 12 (OAuth統合)** | 未着手 | Briefing・Agentの実効性 |
| **P1** | **Phase 13 (Morning Briefing)** | 未着手 | 日次価値提供。リテンションの鍵 |
| **P1** | **Phase 14 (UX磨き)** | 未着手 | 初回体験 + 堅牢性 |
| P2 | Phase 5 (バックエンド拡張) | 部分完了 | Phase 8-9 に統合 |
| P3 | Phase 6 (統合) | 部分完了 | Phase 12 に統合 |
| P4 | Phase 7 (メニューバー) | 未着手 | 仕上げ |

---

## 実装スケジュール（推奨）

### Sprint 1 (Week 1-2): 決済 + オンボーディング
- Phase 10: Stripe チェックアウト → Webhook → Pro ゲート
- Phase 14-1: オンボーディング権限リクエストフロー
- ゴール: **サインアップ → トライアル開始 → キャプチャ動作確認** が一気通貫で動く

### Sprint 2 (Week 3-4): エージェント実行
- Phase 8: 実行パイプライン + プリセット4種 + スケジューラ
- Phase 12-1/12-2: Google + Slack OAuth（Agent ツールの前提）
- ゴール: **Meeting Closer と Daily Briefer が実際に動く**

### Sprint 3 (Week 5-6): 音声 + Briefing
- Phase 9: Whisper.cpp 統合 + 会議自動検知
- Phase 13: Morning Briefing 自動生成 + 通知
- ゴール: **会議を録音 → 要約 → 翌朝ブリーフィング** のフルループ

### Sprint 4 (Week 7-8): 検索 + UX仕上げ
- Phase 11: pgvector セマンティック検索 + ハイブリッド
- Phase 14-2/14-3: エラーハンドリング + アニメーション
- ゴール: **ローンチ品質のプロダクト完成**

### Launch Readiness Checklist
- [ ] Stripe 本番キー設定 + テスト決済成功
- [ ] オンボーディング → キャプチャ → 検索 → エージェント実行のE2Eフロー
- [ ] Whisper.cpp バイナリ配布方法決定（バンドル or ダウンロード）
- [ ] ランディングページ (syogun.com) + ウェイトリスト
- [ ] Product Hunt アセット準備
- [ ] TestFlight / macOS公証 (notarization)
- [ ] Sentry エラー監視設定確認
- [ ] PostHog アナリティクス設定確認

---

Last updated: April 2026
