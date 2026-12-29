#!/bin/sh
# O WSL pode desligar quando nenhum programa do Windows está ligado a ele, matando os agentes.
# Este processo segura o WSL enquanto houver sessão do Canto, e termina com a última.
exec 9> "/tmp/canto-vigia-$(id -u).lock"
flock -n 9 || exit 0
sleep 10
while tmux -L canto has-session 2> /dev/null; do sleep 10; done
