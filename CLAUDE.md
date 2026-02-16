# code-flow

コード実行の可視化ツール。コードを行単位でステップ実行し、変数・メモリ・コールスタック・所有権を可視化する。

## 技術スタック

- **フロントエンド**: Next.js 15 (App Router) + TypeScript + Tailwind CSS
- **エディタ**: Monaco Editor (@monaco-editor/react)
- **状態管理**: Zustand
- **バックエンド**: Next.js API Routes + Executor Service
- **コンテナ**: Docker (dockerode)
- **モノレポ**: Turborepo + pnpm

## プロジェクト構造

```
apps/web/          - Next.js フロントエンド
apps/executor/     - 実行オーケストレータサービス
packages/trace-format/ - 統一トレース型定義 (UTF)
packages/tracers/  - 言語別トレーサー
docker/            - 言語別Dockerイメージ
e2e/               - Playwright E2Eテスト
```

## コマンド

```bash
pnpm dev          # 開発サーバー起動
pnpm build        # 全パッケージビルド
pnpm test         # テスト実行
pnpm lint         # Lint実行
```

## 核心概念: 統一トレースフォーマット (UTF)

全言語のトレーサーが `packages/trace-format/src/types.ts` で定義された同一JSON形式を出力する。
これにより、フロントエンドは言語非依存でトレースデータを可視化できる。

## 開発時のローカル実行

Docker不要で開発可能。`apps/web/app/api/execute/local-executor.ts` がPythonトレーサーを直接実行する。

## 対応言語（実装順）

1. Python (sys.settrace) - 実装済み
2. JavaScript/TypeScript (Babel AST変換) - 未実装
3. C/C++ (GDB/MI) - 未実装
4. Rust (LLDB + MIR所有権解析) - 未実装
5. Go (Delve) - 未実装
6. C# (.NET Debugger) - 未実装
