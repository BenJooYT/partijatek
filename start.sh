#!/usr/bin/env sh
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 18+ szukseges: https://nodejs.org"
  exit 1
fi
if [ ! -d node_modules ]; then
  npm install --no-audit --no-fund || exit 1
fi
exec node server.js
