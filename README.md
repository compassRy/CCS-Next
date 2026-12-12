# Vibe CCS — モバイルクライアント

CCS (`https://ccs2.ngu.ac.jp/CCS2/WebSite/Portal/Login/LOGINCCS.aspx`) のための、白と黒を基調にしたモバイル PWA クライアントです。

## 主な機能
- **ミニマル・モノクロUI & ライト/ダーク切替**: 白基調デフォルト＋OLED対応のダークモード切替
- **滑らかなアニメーション**: Framer Motion によるスプリング遷移・共有要素タブインジケーター・ドラッグで閉じられるボトムシート・チェックアニメーション
- **実CCS2ログイン連携プロキシ**: ASP.NET WebForms (`__VIEWSTATE` / `__EVENTVALIDATION` / `__doPostBack`) に対応し、実際のCCS2へログインしてモノクロリーダーで閲覧可能
- **デモモード搭載**: 認証情報なしでホーム・時間割（日別/週間）・休講アラート・お知らせ・課題・単位進捗リングを即体験可能
- **PWA対応**: スマホブラウザの「ホーム画面に追加」でアプリのようにフルスクリーン起動

## 起動方法

### 1. 本番ビルド＆単一サーバー起動（スマホ利用におすすめ）
```bash
npm run build
npm start
```
起動時にコンソールへ表示される **Phone URL**（例: `http://192.168.x.x:3000`）に、同じWi-Fiに接続したスマホからアクセスしてください。

### 2. 開発モード（ホットリロード）
```bash
npm run dev
```

## どこでも使えるように公開する（Render 無料枠・おすすめ）

自宅PCの電源を切っていても、スマホのモバイル回線や学内Wi-Fiなど**どこからでも**使えるように常時公開する手順です（`render.yaml` 同梱済み）。

1. **GitHub にリポジトリを作成（自分専用なら Private リポジトリ推奨）してプッシュする**
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/<あなたのユーザー名>/<リポジトリ名>.git
   git push -u origin main
   ```
   ※ `git commit` 時にユーザー名・メールアドレス未設定のエラーが出た場合は、先に以下を実行してください：
   ```bash
   git config --global user.name "Your Name"
   git config --global user.email "you@example.com"
   ```
2. **Render にデプロイする**
   - [Render](https://render.com) に GitHub アカウントでログイン
   - 右上の **New +** → **Blueprint** を選択
   - 手順 1 で作成した GitHub リポジトリを選択して **Apply** をクリック
   - `render.yaml` が自動認識され、シンガポールリージョン・無料枠で自動ビルド＆HTTPS公開されます
3. **スマホで開いてホーム画面に追加**
   - 発行された `https://〜.onrender.com` のURLをスマホのブラウザで開きます（HTTPS配信のため PWA がフル機能で動作します）。

> **無料枠の注意点 & その他のホスティング**
> - Render の無料プランは約15分間アクセスがないとスリープするため、スリープ後の初回アクセス時は起動に30秒ほどかかる場合があります。
> - 同梱の `Dockerfile` を使えば、Koyeb / Railway / Fly.io などのコンテナ対応クラウドにもそのままデプロイできます。

## 改善案・フィードバック通知（任意）
アプリ内の「改善案・要望を送る」フォームから送信された内容は、Render のサーバーログ（`[VIBE-CCS FEEDBACK]`）に記録されます。Discord や Slack へリアルタイム転送したい場合は、Render の環境変数に `FEEDBACK_WEBHOOK_URL`（`https://...` の Webhook URL）を設定してください。

## スマホのホーム画面に追加（PWA）
- **iPhone (Safari)**: 下部の共有ボタン →「ホーム画面に追加」
- **Android (Chrome)**: 右上メニュー →「アプリをインストール」または「ホーム画面に追加」

## セキュリティについて
- 入力されたID・パスワードはサーバー上でディスク保存やログ出力を行わず、`https://ccs2.ngu.ac.jp` のみへ転送されます。
- CCS2のセッションCookieはサーバーのメモリ上のみで一時管理され、ログアウト時または60分経過で自動破棄されます。
