#!/usr/bin/env bash

set -euo pipefail

project_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$project_dir"

if [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  echo "Node 22 이상이 필요합니다(현재 $(node -v)). 'nvm use 22' 후 다시 실행하세요." >&2
  exit 1
fi

if ! command -v firebase >/dev/null 2>&1; then
  echo "Firebase CLI를 찾을 수 없습니다. 'npm install -g firebase-tools' 후 다시 실행하세요." >&2
  exit 1
fi

if [ ! -f .firebaserc ]; then
  echo "연결된 Firebase 프로젝트가 없습니다. 'firebase use --add'를 먼저 실행하세요." >&2
  exit 1
fi

echo "Downloading latest LTC schedule..."
npm run gtfs

echo "Building church-LTC..."
npm test
npm run build

echo "Deploying Hosting and Functions..."
firebase deploy --only hosting,functions
