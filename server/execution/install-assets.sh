#!/bin/sh
set -eu

cd "$(dirname "$0")"
npm ci --ignore-scripts --no-audit --no-fund
mkdir -p assets
for file in pyodide.js pyodide.asm.js pyodide.asm.wasm pyodide-lock.json python_stdlib.zip; do
  cp "node_modules/pyodide/$file" assets/
done
for file in sql-wasm.js sql-wasm.wasm; do
  cp "node_modules/sql.js/dist/$file" assets/
done
chmod 644 assets/*
