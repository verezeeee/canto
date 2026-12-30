<div align="center">

<img src="resources/icon.png" width="88" alt="">

# Canto

**Suas anotações no canto da tela, sempre à mão.**<br>
Passe o mouse e elas abrem. Tire o mouse e elas somem.

[**Baixar para Windows**](https://github.com/verezeeee/canto/releases/latest)

[Como usar](#como-usar) · [Agentes](#agentes-claude-no-quadro) · [Perguntas](#perguntas-frequentes) · [Para desenvolvedores](#para-desenvolvedores)

<img src="docs/imagens/painel.png" width="880" alt="Painel do Canto com lembretes, um fluxo desenhado, uma nota adesiva e um agente Claude ligado a ela">

</div>

## O que dá para fazer

| | |
|---|---|
| **Lembretes rápidos** | Aperte `Ctrl+Alt+N`, escreva, pronto. O número no canto da tela mostra quantos faltam. |
| **Desenhos e fluxos** | Caixas, setas, texto e lápis num quadro sem fim, com traço de rascunho. |
| **Notas adesivas** | Cole ideias pelo quadro, gire e mude o tamanho. |
| **Agentes Claude** | Acompanhe o Claude Code trabalhando ao lado do seu desenho, lendo as suas notas. *Opcional.* |

Tudo fica salvo sozinho, no seu computador. Não precisa de conta.

## Instalação

1. Abra a [página da última versão](https://github.com/verezeeee/canto/releases/latest).
2. Baixe o arquivo que termina em `-instalador.exe`.
3. Execute. O Canto abre sozinho, e uma notinha verde aparece no canto inferior direito da tela.

Precisa de Windows 10 ou 11, de 64 bits. Não pede administrador.

> [!NOTE]
> O instalador não tem assinatura digital, então o Windows pode mostrar um aviso. Baixe só por esta página.
> Se o computador for da empresa, fale com a TI antes de instalar.

**Atualizações chegam pelo próprio app.** Quando houver versão nova, aparece um botão "Atualizar para…" no painel. Nada é instalado sem o seu clique.

## Como usar

### Abrir e fechar

| Para | Faça |
|---|---|
| Dar uma olhada | Pare o mouse na notinha verde. Tire o mouse para fechar |
| Abrir já escrevendo um lembrete | `Ctrl+Alt+N` |
| Fechar | `Esc`, ou `Ctrl+Alt+N` de novo |
| Manter aberto | Clique no alfinete, no alto à direita |
| Aumentar o painel | Clique nas setas ao lado do alfinete |

### Lembretes

Escreva e aperte `Enter`. Para mudar a lista de lugar, arraste pelos pontinhos até qualquer canto do painel.

### Quadro

Escolha uma ferramenta na barra do alto e desenhe. Se perder o desenho de vista, clique em **Ver tudo**, no canto inferior direito, ou aperte `Shift+1`.

### Notas adesivas

Clique no botão de nota e escreva. `Esc` termina; duplo clique volta a editar.

### Ícone perto do relógio

Clique com o botão direito para iniciar o Canto com o Windows, verificar atualizações ou sair.

> [!TIP]
> O Canto não aparece quando você compartilha a tela. Para mostrar, desmarque **Ocultar no compartilhamento** nesse menu.

## Agentes Claude no quadro

Coloque um terminal com o [Claude Code](https://code.claude.com/docs) dentro do quadro e acompanhe o trabalho ao lado do seu desenho.

**Você precisa de:** WSL (o Linux dentro do Windows) com `tmux`, `python3` e o Claude Code já instalado e conectado.

1. Clique no botão de terminal, na barra do alto.
2. Dê um nome, escolha a pasta do projeto e clique em **Criar agente**.
3. Para dar contexto, puxe a bolinha de uma nota adesiva até o agente. Ele recebe a nota na sua próxima mensagem.

O Claude também pode criar lembretes e notas para você. A bolinha ao lado do nome mostra como ele está:

| Cor | Significa |
|---|---|
| 🔵 Azul | Trabalhando |
| 🟠 Âmbar | Esperando você |
| 🟢 Verde | Terminou |
| ⚪ Só contorno | Pronto para começar |
| ⚫ Cinza | Encerrado |

Fechar o painel ou sair do Canto não interrompe o agente. Só o `×` dele encerra, e pergunta antes. Desligar o computador também encerra; depois, use **Abrir de novo**, que começa uma conversa nova.

<details>
<summary><b>Dicas para usar o terminal</b></summary>

- `Esc` vai para o agente. Para fechar o painel, use `Ctrl+Alt+N`.
- Arrastar com o mouse copia o texto. `Ctrl+V` cola, e `Shift+Enter` pula linha.
- Prefere só um terminal? Marque **Só terminal** ao criar.
- Para desligar uma nota, clique no `×` no meio da corda.
- Para abrir a mesma sessão em outro terminal: `tmux -L canto attach`.

</details>

## Perguntas frequentes

<details>
<summary><b>Minhas notas vão para a internet?</b></summary>

O Canto não envia suas notas. Ele só acessa a internet para buscar atualizações no GitHub, e isso pode ser desligado no ícone perto do relógio.

A exceção é sua escolha: o que um agente lê do quadro vai para o serviço do Claude, como tudo que você escreve para ele.

</details>

<details>
<summary><b>Onde elas ficam? Tem cópia de segurança?</b></summary>

Em `%APPDATA%\canto\notas.json`. A pasta `copias`, ao lado, guarda uma cópia por dia dos últimos 7 dias.

</details>

<details>
<summary><b>Se eu desinstalar, perco tudo?</b></summary>

Não. As notas continuam na pasta acima e voltam se você instalar de novo. Para apagar de vez, apague a pasta.

</details>

<details>
<summary><b>O atalho Ctrl+Alt+N não funciona</b></summary>

Outro programa deve estar usando esse atalho; o menu do ícone perto do relógio avisa quando é o caso. Clicar nesse ícone também abre o Canto.

</details>

<details>
<summary><b>O agente não abre</b></summary>

Confira se o Ubuntu, ou outro Linux do WSL, abre normalmente, e se `tmux -V` e `claude --version` respondem nele. Logo depois de ligar o computador, o WSL pode demorar um pouco.

</details>

---

## Para desenvolvedores

Electron, React e TypeScript, com o quadro do [Excalidraw](https://github.com/excalidraw/excalidraw) e terminais do [xterm.js](https://github.com/xtermjs/xterm.js).

### Rodar na sua máquina

No Windows, com [Git](https://git-scm.com) e [Node.js](https://nodejs.org) 22.12 ou mais novo:

```powershell
git clone https://github.com/verezeeee/canto.git
cd canto
npm ci
npm start
```

> [!IMPORTANT]
> `npm start` usa as mesmas notas do Canto instalado. Saia do app pela bandeja antes de rodar.

### Compilar o instalador

```powershell
npm run dist
```

O instalador sai em `dist\canto-<versão>-instalador.exe`, e o app sem instalar em `dist\win-unpacked\Canto.exe`. Se der `UNKNOWN: unknown error, open ... Canto.exe`, rode de novo.

### Comandos

| Comando | O que faz |
|---|---|
| `npm start` | Compila e abre o app |
| `npm run typecheck` | Confere os tipos |
| `npm test` | Testes das regras. Rode no Linux ou no WSL |
| `npm run smoke` | Abre o app de verdade, com notas temporárias, e confere o uso |
| `npm run dist` | Gera o instalador |

<details>
<summary><b>Editar no WSL e rodar no Windows</b></summary>

`scripts/win.sh` copia o projeto para uma pasta do Windows e roda lá o comando npm. Diga qual pasta usar:

```bash
export CANTO_WIN_DIR=/mnt/c/Users/<você>/canto-build
scripts/win.sh start
scripts/win.sh dist
```

O smoke é dividido em partes. Sem `PART`, roda a `base`:

```bash
PART=agente WSLENV=PART scripts/win.sh smoke
```

As outras são `adesiva`, `visao`, `cantos`, `girar`, `reabrir`, `seis` e `sai`. Já `notas`, `claude` e `nega` usam o Claude de verdade e pedem `CLAUDE_DIR`, uma pasta do WSL em que ele já confia (inclua no `WSLENV`).

</details>

<details>
<summary><b>Publicar uma versão</b></summary>

Para quem mantém o repositório. Quem já tem o app recebe a versão por aqui.

```bash
npm version 1.2.3 --no-git-tag-version
scripts/win.sh dist
scripts/update-check.sh        # opcional: confere a atualização com um app separado
scripts/release.sh notas.md    # exige a main enviada e sem mudanças soltas
```

`scripts/photos.mjs` refaz as imagens deste README.

</details>

### Onde está cada coisa

| Pasta | Conteúdo |
|---|---|
| `src/main` | Janelas, bandeja, gravação, sessões no WSL e atualização |
| `src/renderer` | Painel, quadro, lembretes, notas e terminais |
| `src/shared` | Regras usadas dos dois lados |
| `resources/wsl` | Scripts que rodam dentro do WSL e as ferramentas do Claude |
| `docs/superpowers` | Decisões de projeto |
