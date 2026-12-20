#!/usr/bin/env sh
cd "$(dirname "$0")" || exit 1
NODE="node"
if [ -x "./runtime/node" ]; then
  NODE="./runtime/node"
  if command -v xattr >/dev/null 2>&1; then
    xattr -d com.apple.quarantine ./runtime/node 2>/dev/null || true
  fi
fi
if ! "$NODE" -v >/dev/null 2>&1; then
  echo "Node.js 18+ szukseges: https://nodejs.org"
  exit 1
fi
if [ ! -d node_modules ]; then
  npm install --no-audit --no-fund || exit 1
fi
exec "$NODE" server.js
