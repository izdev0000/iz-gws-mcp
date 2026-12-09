# iz-gws-mcp

Google Workspace (Slides / Docs / Sheets) を Claude Code から操作するための MCP サーバー。

## 機能

### Google Slides
| ツール | 説明 |
|--------|------|
| `create_presentation` | プレゼンテーション作成 |
| `add_slide` | スライド追加 |
| `create_textbox` | テキストボックス作成 |
| `add_text` | 既存要素にテキスト追加 |
| `get_presentation` | スライド情報取得 |
| `batch_update` | 図形・色・フォント等の高度な操作 |

### Google Docs
| ツール | 説明 |
|--------|------|
| `docs_create` | ドキュメント作成 |
| `docs_get` | ドキュメント内容取得 |
| `docs_insert_text` | テキスト挿入 |
| `docs_batch_update` | 高度な編集操作 |

### Google Sheets
| ツール | 説明 |
|--------|------|
| `sheets_create` | スプレッドシート作成 |
| `sheets_get` | メタデータ取得 |
| `sheets_read` | セル値の読み取り |
| `sheets_write` | セル値の書き込み |
| `sheets_append` | 行の追加 |
| `sheets_batch_update` | 書式設定・セル結合等の高度な操作 |

## セットアップ

### 1. Google Cloud Project の準備

1. [Google Cloud Console](https://console.cloud.google.com/) でプロジェクト作成
2. 以下の API を有効化:
   - Google Slides API
   - Google Drive API
   - Google Docs API
   - Google Sheets API
3. OAuth 同意画面を設定（外部 → テストユーザーに自分の Gmail を追加）
4. 認証情報 → OAuth クライアント ID 作成（デスクトップアプリ）→ JSON ダウンロード

### 2. インストール

```bash
git clone https://github.com/izdev0000/iz-gws-mcp.git
cd iz-gws-mcp

# credentials.json を配置
cp ~/Downloads/client_secret_*.json ./credentials.json

# 依存パッケージインストール & ビルド
npm install
npm run build

# OAuth 認証（ブラウザが開くので認証を完了する）
npm run auth
```

### 3. Claude Code に設定

プロジェクトルートに `.mcp.json` を作成:

```json
{
  "mcpServers": {
    "google-slides": {
      "command": "node",
      "args": ["/path/to/iz-gws-mcp/dist/index.js"]
    }
  }
}
```

Claude Code を再起動すれば使用可能。

## 使用例

Claude Code で以下のように指示できます:

- 「新しいプレゼンテーションを作成して」
- 「スライドに星の図形を5つ並べて」
- 「このスプレッドシートの内容を読んで」→ URL を貼る
- 「7行目にデータを挿入して」
- 「新しいドキュメントを作って議事録を書いて」

## トークン期限切れ時

```bash
rm token.json
npm run auth
```

ブラウザで再認証後、Claude Code を再起動。

## 料金

Google Slides / Docs / Sheets API は **すべて無料** です（クォータ制限のみ）。
