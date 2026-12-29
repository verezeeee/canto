#!/usr/bin/env bash
# Copia o projeto para o Windows e roda um script npm lá. Uso: scripts/win.sh start|dist
set -euo pipefail
script=${1:?uso: scripts/win.sh <script npm>}
cd "$(dirname "$0")/.."
dest=${CANTO_WIN_DIR:-/mnt/c/Users/m.morais/canto-build}

if [[ -e $dest && ! -e $dest/.canto-build ]]; then
  echo "$dest existe e não foi criado por este script. Nada foi alterado." >&2
  exit 1
fi
mkdir -p "$dest" && touch "$dest/.canto-build"
rsync -a --delete --exclude=/{node_modules,out,dist,.git,.superpowers,.canto-build,.lock-hash} ./ "$dest/"

cd "$dest"
hash=$(sha256sum package-lock.json | cut -d' ' -f1)
if [[ $(cat .lock-hash 2>/dev/null) != "$hash" ]]; then
  cmd.exe /c "npm ci --no-audit --no-fund"
  echo "$hash" > .lock-hash
fi
exec cmd.exe /c "npm run $script"
