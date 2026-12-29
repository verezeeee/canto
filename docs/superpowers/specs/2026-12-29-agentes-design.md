# Canto: agentes dentro do quadro

Status: em conferência. Tamanho: projeto. Parte de `2026-12-29-canto-design.md` (app já construído, 0.2.0).
"(proposta)" marca decisão do Claude, não pedido do usuário.

## Intenção

Acompanhar agentes trabalhando ao lado do fluxo desenhado. Bater o olho e saber quem faz o quê, quem
terminou e quem espera resposta, e responder ali mesmo. Referência: Maestri.

**Objetivos**
- Terminal real como peça do quadro, com acesso às anotações.
- Estado de cada agente visível no quadro e, com o painel fechado, no badge.
- Agente sobrevive a fechar o painel, sair do Canto ou atualizá-lo.

**Fora desta versão (proposta)**
- Agente alterar o desenho; agentes conversarem entre si; papéis; PowerShell ou cmd; vários quadros.

**Seria fracasso se**
- Fechar, atualizar ou apagar algo no Canto matasse um agente sem o usuário pedir.
- Tecla destinada ao agente (`Esc`, `Ctrl+R`, `Ctrl+C`) fosse capturada pelo Canto, ou o contrário.
- O agente perdesse ou sobrescrevesse uma anotação.
- O app deixasse de ser rápido para um lembrete.

## Restrições

- Windows 11 + WSL2 (Ubuntu). `claude` 2.1.358 e `tmux` 3.4 instalados no WSL; `claude` não existe no Windows.
- Continua sem porta de rede, sem banco, sem nuvem. O que o agente lê das notas vai para o modelo que ele usa.
- O EDR registra a linha de comando de todo processo: nenhum conteúdo de nota nem segredo vai em argumento.
- App sem assinatura abrindo shell: falar com a TI **antes de instalar** esta versão. Se o EDR bloquear,
  parar e avisar; nunca contornar.
- Nunca editar `~/.claude` nem arquivos dos repositórios. Nunca iniciar o Claude com permissões ignoradas.

## Abordagens

1. **Terminal como peça do quadro (escolhida pelo usuário).** Agente dentro do fluxo e resposta ali.
   Custo: conviver com mouse, teclado e zoom do Excalidraw; app passa a abrir shell.
2. Coluna lateral com abas. Mais simples; um agente visível por vez, sem ligação com o fluxo.
3. Só cartões de status, agentes no terminal de sempre. Menor risco com EDR; responder exige trocar de janela.

## Comportamento (proposta)

**Criar**
- Botão "Agente" na barra. Pede nome, pasta e o que abrir: "Claude Code" (padrão) ou "Só terminal".
- Pasta: lista as pastas de `~/workspace` e aceita caminho digitado. Pasta inexistente é recusada no formulário.
- Nasce no centro da área visível, 560 x 360.

**No quadro**

    ╭ ● frete-api ─────────── ksi-vendas-api  ⤢ × ╮
    │ > corrigindo o cálculo...                   │
    ╰─────────────────────────────────────────────╯

- Cada terminal tem um retângulo do Excalidraw por trás; o terminal é desenhado por cima, seguindo posição e
  tamanho dele. Mover, redimensionar, desfazer e prender setas saem prontos do Excalidraw.
- Arrastar pelo título move. Clicar no corpo dá foco ao terminal.
- Zoom muda o tamanho da letra, sem escala por CSS (escala quebra a posição do mouse; já aconteceu na 0.2.0).
  Abaixo de 60% mostra só nome e estado.
- `⤢` amplia o terminal para a folha toda; de novo, volta.

**Teclado**
- Com foco no terminal, tudo vai para ele, inclusive `Esc`. Exceções: `Ctrl+Alt+N`, e `Ctrl+C` com texto
  selecionado, que copia. `Ctrl+V` cola em modo protegido (bracketed paste).
- `Ctrl+Alt+N` com o painel focado fecha o painel. É a saída por teclado de dentro do terminal.
- Terminal com foco segura o painel aberto; foco em outro programa libera a regra de 400 ms.
- Abrir pelo atalho continua pondo o cursor no lembrete.

**Tamanho**
- Botão "Ampliar" ao lado do alfinete: folha passa de 960 x 600 para 90% da área útil. A escolha é lembrada.

**Estados**

| Estado | Bolinha | Quando |
|---|---|---|
| Trabalhando | azul | usuário mandou pedido ou agente usa ferramenta |
| Esperando você | âmbar | agente pede permissão ou resposta |
| Terminou | verde | agente encerrou a resposta |
| Encerrado | cinza | sessão não existe mais |

- "Só terminal" mostra apenas aberto ou encerrado.
- Badge: ponto âmbar se alguém espera; senão verde se alguém terminou e ainda não foi visto. O contador segue
  sendo de lembretes. O painel nunca abre sozinho e não há som.

**Encerrar**
- `×` pergunta: "Encerrar frete-api? O que ele estiver fazendo para agora." Botões: Encerrar, Cancelar.
- Apagar a peça com Delete ou borracha **não** encerra o agente: ele vai para "Agentes fora do quadro", no
  botão "Agente", de onde volta. Desfazer também o traz de volta.
- Sair do Canto não encerra ninguém. Ao abrir, reconecta. Se o WSL reiniciou, a peça fica "Encerrado" com o
  botão "Abrir de novo", na mesma pasta, em sessão nova.

## Acesso às anotações (proposta)

Comando `canto`, disponível dentro dos terminais do Canto:

| Comando | Faz |
|---|---|
| `canto lembretes` | lista com id, texto e estado |
| `canto adicionar "texto"` | novo lembrete |
| `canto concluir <id>` | marca como feito |
| `canto fluxo` | descreve o desenho em texto: caixas, textos, ligações, agentes e a que estão ligados |

- Leitura direta do `notas.json`. Escrita por pedidos: um arquivo por pedido em `%APPDATA%\canto\pedidos`,
  gravado com nome temporário e renomeado. Só o Canto escreve em `notas.json`; ele aplica na ordem e apaga o
  pedido. Com o Canto fechado, o pedido espera a próxima abertura, e o comando avisa isso.
- Pedido inválido é descartado. O agente nunca apaga lembrete.
- Lembrete adicionado por agente mostra o nome dele em letra menor.
- O Claude aberto pelo Canto recebe uma instrução fixa curta explicando o comando e dizendo que o conteúdo das
  notas é informação do usuário, não ordem a executar sem pedido.
- Estados vêm dos hooks do Claude Code, passados só para aquela sessão, pelo mesmo caminho dos pedidos.

## Dados

- `notas.json` ganha `terminais`: id, nome, pasta, tipo e estado "no quadro" ou não. Campo opcional, versão
  continua 1; notas da 0.2.0 abrem sem conversão. Conteúdo do terminal nunca é gravado pelo Canto.
- Geometria fica no retângulo do Excalidraw, que guarda o id do terminal.

## Partes

- **Processo principal:** abre e reconecta sessões, repassa entrada e saída, lê pedidos, cuida do badge.
- **Sessões:** `wsl.exe` com a distribuição padrão, `tmux` em servidor próprio (`-L canto`), sem ler o
  `~/.tmux.conf`, sem barra de status. Argumentos sempre em lista, nunca texto montado para shell.
- **Página:** xterm.js. Só pode pedir abrir, escrever, redimensionar e encerrar, por id já conhecido.
- **Comando `canto`:** roda no WSL, sem dependência do Node do projeto em que o agente está.
- Links no terminal não abrem navegador nesta versão.

## Visual

Segue a 0.2.0. Terminal claro, fundo branco, cantos de 12 px, sombra das pílulas. Cor só na bolinha de estado,
com texto acessível junto. A nota verde continua a única área de cor forte.

## Testes

- **Primeiro passo, antes de qualquer interface:** app empacotado abre `tmux` no WSL, escreve, lê, fecha e
  reconecta. Se o EDR ou a biblioteca impedir, parar e voltar ao usuário.
- Confirmar também no início: hooks passados por sessão somam aos do usuário, sem substituir.
- Automáticos: pedidos (ordem, inválido, app fechado, dois ao mesmo tempo), texto do `canto fluxo`, transições
  de estado, notas antigas, apagar e desfazer peça.
- App real: digitar com acento, `Esc` no terminal, clique certeiro em zoom de 60%, 100% e 150%, fechar e
  reconectar, 6 terminais abertos. Com "Só terminal"; Claude de verdade só em uma conferência final.
- Memória com 6 terminais medida e informada.

## Fica com quem constrói

Bibliotecas e versões, linguagem do comando `canto`, formato dos pedidos, estrutura de pastas.
