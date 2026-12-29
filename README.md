# Canto

Anotações no canto da tela do Windows: um badge sempre por cima de tudo que, no hover, abre uma folha
com lembretes e um quadro de desenho.

## Uso

- Pare o mouse na dobra do canto inferior direito para abrir. Tire o mouse para fechar.
- `Ctrl+Alt+N` abre pronto para digitar um lembrete. `Esc` fecha.
- O alfinete mantém a folha aberta.
- Na bandeja: abrir, ocultar no compartilhamento de tela (ligado por padrão), iniciar com o Windows, sair.

## Onde ficam as notas

`%APPDATA%\canto\notas.json`, com uma cópia por dia em `copias`, por 7 dias. Nada sai do computador.
Desinstalar não apaga as notas.

## Desenvolvimento

O código fica no WSL; o app roda numa cópia em `C:\Users\m.morais\canto-build` (mude com `CANTO_WIN_DIR`).

    npm test                 # regras, no WSL
    npm run typecheck
    scripts/win.sh start     # abre o app no Windows
    scripts/win.sh smoke     # confere o app real, com perfil temporário
    scripts/win.sh dist      # gera o instalador em dist

## Antes de distribuir

A política interna determina que a construção de aplicações seja gerenciada pela TI. Fale com o time de TI
antes de instalar em outras máquinas ou compartilhar o instalador.
