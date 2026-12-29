#!/bin/sh
# Hook do Claude Code: avisa o Canto do estado do agente. Nunca falha nem escreve na saída.
input=$(cat)
field() {
  printf %s "$input" | grep -o "\"$1\": *\"[A-Za-z0-9_-]*\"" | head -n 1 | sed 's/.*"\([^"]*\)"$/\1/'
}
file="$CANTO_DIR/pedidos/$(date +%s%N)-$$"
{
  printf '{"type":"state","event":"%s","agent":"%s","tool":"%s","toolId":"%s"}' \
    "$1" "$CANTO_AGENT" "$(field tool_name)" "$(field tool_use_id)" > "$file.tmp" && mv "$file.tmp" "$file.json"
} 2> /dev/null
exit 0
