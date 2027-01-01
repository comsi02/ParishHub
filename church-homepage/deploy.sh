#!/usr/bin/env bash

set -euo pipefail

project_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$project_dir"

if ! command -v firebase >/dev/null 2>&1; then
  echo "Firebase CLI를 찾을 수 없습니다. 'npm install -g firebase-tools' 후 다시 실행하세요." >&2
  exit 1
fi

if [ ! -f .firebaserc ]; then
  echo "연결된 Firebase 프로젝트가 없습니다. 'firebase use --add'를 먼저 실행하세요." >&2
  exit 1
fi

npm test

# 첨부파일은 git에 없으므로, 빠진 채로 배포되지 않도록 확인합니다.
node --input-type=module -e '
import { existsSync, readFileSync } from "node:fs";
const posts = ["notices", "bulletins"].flatMap((name) => JSON.parse(readFileSync(`content/${name}.json`)));
const missing = posts.flatMap((post) => post.attachments).filter((file) => !existsSync(`public${file.path}`));
if (missing.length) { console.error(`첨부파일 ${missing.length}개가 없습니다. npm run import를 먼저 실행하세요.`); process.exit(1); }
'

echo "Building church-homepage..."
npm run build

echo "Deploying Hosting..."
firebase deploy --only hosting
