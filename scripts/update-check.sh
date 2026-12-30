#!/usr/bin/env bash
# Confere a atualização de ponta a ponta com um app separado, "Canto Teste": instala, recusa pacote adulterado,
# atualiza, reabre e desinstala. Não toca no Canto instalado. Leva uns 5 minutos.
set -euo pipefail
repo=$(cd "$(dirname "$0")/.." && pwd)
home=/mnt/c/Users/m.morais
export CANTO_WIN_DIR=$home/canto-teste-build CANTO_TEST_FEED=http://127.0.0.1:8123/ WSLENV=CANTO_TEST_FEED
(( $(df -BG --output=avail /mnt/c | tail -1 | tr -dc 0-9) >= 8 )) || { echo "Menos de 8 GB livres no C:." >&2; exit 1; }

clean() {
  taskkill.exe /F /IM "Canto Teste.exe" >/dev/null 2>&1 || true
  local app=$home/AppData/Local/Programs/canto-teste
  if [[ -f "$app/Uninstall Canto Teste.exe" ]]; then
    "$app/Uninstall Canto Teste.exe" /S || true
    for _ in $(seq 30); do [[ -e $app ]] || break; sleep 1; done
  fi
  rm -rf /mnt/c/Users/m.morais/AppData/Local/Programs/canto-teste /mnt/c/Users/m.morais/AppData/Local/canto-teste-updater /mnt/c/Users/m.morais/AppData/Roaming/canto-teste
}
work=$(mktemp -d)
finish() { clean; rm -rf /mnt/c/Users/m.morais/canto-teste-build "${work:?}"; }
trap finish EXIT
clean

rsync -a --exclude=/{node_modules,out,dist,.git} "$repo/" "$work/"
cd "$work"
sed -i 's/"name": "canto"/"name": "canto-teste"/' package.json
sed -i 's/^appId: .*/appId: local.canto.teste/; s/^productName: .*/productName: Canto Teste/; s/artifactName: canto-/artifactName: canto-teste-/' electron-builder.yml
sed -i 's#--exclude=/{#--exclude=/{feed,#' scripts/win.sh
for v in 1.0.0 1.0.1; do
  sed -i "s/^  \"version\": .*/  \"version\": \"$v\",/" package.json
  # Logo depois de criado, o .exe às vezes fica preso por instantes e o empacotador desiste.
  for _ in 1 2 3; do
    scripts/win.sh dist 2>&1 | grep -E 'building  |⨯' || true
    [[ -f $CANTO_WIN_DIR/dist/canto-teste-$v-instalador.exe ]] && break
  done
  mkdir -p "$CANTO_WIN_DIR/feed/$v"
  mv "$CANTO_WIN_DIR/dist/canto-teste-$v-instalador.exe"* "$CANTO_WIN_DIR/dist/latest.yml" "$CANTO_WIN_DIR/feed/$v/"
done
cd "$CANTO_WIN_DIR"
timeout 240 cmd.exe /c "node scripts\\update-check.mjs" < /dev/null
