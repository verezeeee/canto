# Canto

Anotações no canto da tela do Windows: um badge sempre por cima de tudo que, no hover, abre uma folha
com lembretes e um quadro de desenho.

## Uso

- Pare o mouse na nota do canto inferior direito para abrir. Tire o mouse para fechar.
- `Ctrl+Alt+N` abre pronto para digitar um lembrete. `Esc` fecha.
- O alfinete mantém a folha aberta.
- Arraste os lembretes pela alça de pontos para qualquer um dos quatro cantos. Pelo teclado: setas com a alça em foco.
- Botão no canto inferior direito, ou `Shift+1`, mostra o desenho inteiro. A rolagem para antes de perdê-lo de vista.
- Na bandeja: abrir, ocultar no compartilhamento de tela (ligado por padrão), iniciar com o Windows, sair.

## Agentes

- Botão de terminal na barra: nome, pasta do WSL e Claude Code ou só terminal. Precisa de `tmux` e `python3` no WSL.
- Bolinha: azul trabalhando, âmbar esperando você, verde terminou, contorno pronto, cinza encerrado.
- `Esc` vai para o agente; `Ctrl+Alt+N` fecha o painel. Arraste com o mouse copia; `Ctrl+V` cola.
- Fechar o painel, sair do Canto ou apagar a peça não encerra ninguém. Só o `x`, com confirmação.
- As sessões ficam em `tmux -L canto`. Para abrir uma no terminal comum: `tmux -L canto attach`.

## Notas adesivas

- Botão de nota na barra. `Esc` termina de escrever; duplo clique ou `Enter` reabre.
- Puxe a bolinha da nota até um agente para ligar. `×` no meio da corda desliga.
- O Claude recebe as notas ligadas na sua próxima mensagem, e de novo só se mudarem.
- Ele também cria notas, que nascem ligadas a ele. Agente aberto antes da 0.4.0 precisa ser reaberto para isso.

## Atualizações

- Ao iniciar e a cada 6 horas, o Canto procura versão nova nas releases deste repositório e baixa em segundo plano.
- Quando fica pronta, o painel e a bandeja mostram "Atualizar para...". Só instala com o seu clique; notas e agentes continuam.
- Na bandeja: verificar agora, ou desligar a verificação automática.
- É o único acesso do Canto à internet, limitado ao GitHub. O instalador baixado abre sem pedir administrador.

## Onde ficam as notas

`%APPDATA%\canto\notas.json`, com uma cópia por dia em `copias`, por 7 dias. O Canto não envia nada;
o que um agente lê das notas vai para o modelo que ele usa.
Desinstalar não apaga as notas.

## Desenvolvimento

O código fica no WSL; o app roda numa cópia em `C:\Users\m.morais\canto-build` (mude com `CANTO_WIN_DIR`).

    npm test                 # regras, no WSL
    npm run typecheck
    scripts/win.sh start     # abre o app no Windows
    scripts/win.sh smoke     # confere o app real, com perfil temporário
    PART=agente WSLENV=PART scripts/win.sh smoke   # também: adesiva, seis, sai, e com CLAUDE_DIR: notas, claude, nega
    scripts/win.sh dist      # gera o instalador em dist
    scripts/update-check.sh   # confere a atualização com um app separado
    scripts/release.sh notas.md   # publica a versão; quem tem o app instalado recebe por aqui

## Antes de distribuir

O instalador não tem assinatura e o app abre um shell no WSL. A construção de aplicações é gerenciada pela TI.
