#!/usr/bin/env bash
# Publica a versão do package.json como release no GitHub. Quem tem o Canto instalado recebe por aqui.
# Uso: scripts/release.sh <arquivo com as notas da versão>
set -euo pipefail
notes=${1:?uso: scripts/release.sh <arquivo com as notas>}
notes=$(realpath "$notes")
cd "$(dirname "$0")/.."
account=verezeeee
repo=$account/canto
dist=${CANTO_WIN_DIR:-/mnt/c/Users/m.morais/canto-build}/dist
version=$(node -p "require('./package.json').version")

[[ $(git branch --show-current) == main && -z $(git status --porcelain) ]] || { echo "Precisa estar na main, sem mudanças soltas." >&2; exit 1; }
git fetch -q origin
[[ $(git rev-parse HEAD) == $(git rev-parse origin/main) ]] || { echo "A main local difere do GitHub. Envie antes." >&2; exit 1; }

files=("$dist/canto-$version-instalador.exe" "$dist/canto-$version-instalador.exe.blockmap" "$dist/latest.yml")
for f in "${files[@]}"; do [[ -f $f ]] || { echo "Falta $f. Rode scripts/win.sh dist." >&2; exit 1; }; done
[[ $(sed -n 's/^version: //p' "$dist/latest.yml" | tr -d '\r') == "$version" ]] || { echo "latest.yml é de outra versão." >&2; exit 1; }
hash=$(openssl dgst -sha512 -binary "${files[0]}" | base64 -w0)
grep -qF "$hash" "$dist/latest.yml" || { echo "latest.yml não bate com o instalador." >&2; exit 1; }
# Pacote de teste procura atualização num endereço local.
if grep -aqE 'http://(127\.0\.0\.1|localhost):[0-9]+' "$dist/win-unpacked/resources/app.asar"; then
  echo "Este pacote foi gerado para teste." >&2
  exit 1
fi

# Pelo ambiente, sem passar o token em argumento nem trocar a conta ativa do gh.
GH_TOKEN=$(gh auth token --user "$account")
export GH_TOKEN
[[ $(gh api user --jq .login) == "$account" ]] || { echo "Conta errada do gh." >&2; exit 1; }
gh release create "v$version" "${files[@]}" -R "$repo" --target "$(git rev-parse HEAD)" --title "v$version" --notes-file "$notes"
