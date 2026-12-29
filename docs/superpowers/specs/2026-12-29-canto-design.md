# Canto: anotações no canto da tela

Status: aprovado em 2026-12-29. Tamanho: projeto pequeno, uso pessoal.
"(proposta)" marca decisão do Claude, não pedido do usuário.

## Intenção

Anotar no meio do trabalho sem trocar de janela. Dois usos com o mesmo peso:
lembretes rápidos e desenho de fluxos.

**Objetivos**
- Badge no canto, por cima de tudo. Hover abre a anotação.
- Lembrete anotado em segundos. Fluxo com caixas, setas e texto.
- Interface mais enxuta que a do Excalidraw.

**Fora do escopo (proposta)**
- Vários quadros, sincronização, colaboração, conta, notificação com horário, macOS/Linux.

**Seria fracasso se**
- Abrisse sem querer e engolisse o que está sendo digitado em outro programa.
- Perdesse uma anotação.

## Restrições

- Windows, a partir do WSL2. Windows tem Node; .NET sem SDK; Rust não encontrado no PATH.
- Dados só em arquivo local. Sem banco, sem nuvem, sem hospedagem externa, sem chamada de rede.
- Política interna: construção de aplicação deve ser gerenciada pela TI. Falar com a TI,
  principalmente antes de distribuir.
- Hipótese não verificada: o EDR pode bloquear executável sem assinatura.

## Abordagens

1. **Electron + componente do Excalidraw podado (escolhida pelo usuário).** Setas que grudam,
   texto, desfazer e zoom prontos. Custo: app pesado em disco e RAM.
2. Electron + canvas próprio. Visual livre; tudo isso feito do zero.
3. Tauri + Excalidraw. Mais leve; exige instalar Rust e ferramentas C++.

## Comportamento (proposta)

- Badge no canto inferior direito do monitor principal, acima da barra de tarefas.
- Mouse parado 200 ms no badge abre. Passagem rápida não abre.
- Hover **não rouba o teclado**. Clique no painel ou `Ctrl+Alt+N` dá foco ao campo de lembrete.
  Ao fechar, o foco volta ao programa anterior.
- Mouse fora por 400 ms fecha. Não fecha durante arrasto, edição de texto ou com alfinete ativo.
  `Esc` fecha quando não há edição em curso.
- Janela já carregada e escondida, para abrir sem espera.
- Só o badge captura o mouse quando fechado; o resto da tela segue clicável.
- Lembretes: Enter adiciona, clique marca, feitos descem na lista, "Limpar feitos" remove.
- Desenho: seleção, retângulo, losango, elipse, seta, lápis, texto, borracha. Um quadro só.
- Invisível em compartilhamento de tela e captura por padrão; desliga no menu da bandeja.
- Bandeja: Abrir, Ocultar no compartilhamento, Iniciar com o Windows, Sair.

## Dados (proposta)

- `%APPDATA%\canto\notas.json`: versão, lembretes, cena do Excalidraw.
- Salva 500 ms após a última mudança, ao fechar o painel e ao sair.
- Escrita em arquivo temporário e troca atômica. Uma cópia por dia, 7 dias.
- Arquivo corrompido: preserva o original, abre a última cópia boa e avisa no painel.

## Visual (proposta)

Ideia central: **a dobra da folha**. O badge não é bolinha: é o canto dobrado de uma folha
que está atrás da tela. Hover desdobra a folha a partir desse canto; fechar dobra de volta.
Toda a ousadia fica aqui, o resto é quieto.

Fechado:

              ◢|
            ◢ 3|   número = lembretes abertos
    ───────────┘

Aberto (cerca de 960 x 600, limitado à área útil da tela):

    ┌───────────────┬──────────────────────────────────┐
    │ Novo lembrete │ ferramentas              alfinete│
    │ ☐ ligar X     │                                  │
    │ ☐ rever PR    │   [Pedido] ──> [Datasul]         │
    │ ☑ deploy      │                                  │
    │ Limpar feitos │                                 ◢│
    └───────────────┴──────────────────────────────────┘

- Material: bloco de cálculo de engenharia, papel verde pálido com quadriculado leve no desenho.
- Cores: papel `#E3ECDC`, quadriculado `#C6D6BC`, verso da dobra `#8FB07F`,
  tinta `#1D2B4A`, grafite `#5C6675`, lápis vermelho `#B92F45` (só erro e borracha).
- Tipo: Schibsted Grotesk embutida na interface; letra manuscrita do Excalidraw só no desenho.
- Alinhado à esquerda, sem cartões. Única divisória: entre lembretes e desenho.
- Movimento: só o desdobrar, cerca de 180 ms. Com movimento reduzido, aparece direto.
- Foco de teclado visível; contraste mínimo 4.5:1 em texto.

## Partes

- **Processo principal:** janela, hover, foco, bandeja, atalho, arquivo.
- **Preload:** ponte mínima (carregar, salvar, abrir/fechar, alfinete). Sem Node na página,
  `contextIsolation` e sandbox ligados.
- **Interface (React + TypeScript + Vite):** dobra, lembretes, desenho.
- Fontes e recursos do Excalidraw empacotados localmente; requisições externas bloqueadas.

## Testes

- Automáticos: regras de abrir/fechar, lembretes, gravação, recuperação de arquivo corrompido.
- Manual no Windows: por cima de outros programas, foco devolvido, clique fora do badge,
  escala de tela, compartilhamento no Teams.

## Fica com quem constrói

Estrutura de pastas, versões das bibliotecas, técnica da animação, formato do empacotamento.
