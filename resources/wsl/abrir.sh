#!/bin/sh
# Primeiro processo da sessão. $1: claude ou terminal.
shell=${SHELL:-/bin/bash}
if [ "$1" = claude ]; then
  # O oh-my-zsh perguntaria se quer atualizar antes de o Claude abrir.
  export DISABLE_AUTO_UPDATE=true
  # -i: o PATH do claude costuma vir do .zshrc ou .bashrc.
  if "$shell" -lic 'command -v claude' < /dev/null > /dev/null 2>&1; then
    exec "$shell" -lic 'exec claude \
      --settings="$CANTO_DIR/agentes/hooks.json" \
      --mcp-config="$CANTO_DIR/agentes/mcp.json" \
      --allowedTools="mcp__canto__lembretes,mcp__canto__adicionar_lembrete,mcp__canto__concluir_lembrete,mcp__canto__fluxo,mcp__canto__notas,mcp__canto__criar_nota" \
      --append-system-prompt-file="$CANTO_DIR/agentes/instrucao.txt"'
  fi
  echo "O comando claude não foi encontrado neste WSL. Abri um terminal comum."
fi
exec "$shell" -l
