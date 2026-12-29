#!/bin/sh
# Hook do Claude Code: avisa o Canto do estado do agente. Nunca falha nem escreve na saída.
cat > /dev/null
file="$CANTO_DIR/pedidos/$(date +%s%N)-$$"
{
  printf '{"type":"state","event":"%s","agent":"%s"}' "$1" "$CANTO_AGENT" > "$file.tmp" && mv "$file.tmp" "$file.json"
} 2> /dev/null
exit 0
