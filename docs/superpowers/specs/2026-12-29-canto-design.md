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
- Dados só em arquivo local. Sem banco, sem nuvem, sem hospedagem externa. Rede só para buscar atualização nas releases do GitHub (desde a 0.6.0).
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

## Visual (revisto em 2026-12-29, a pedido do usuário)

Referência: https://www.themaestri.app/pt-br. Quadro branco com grade quase invisível, controles em
pílulas flutuantes, sombra suave. Substitui a ideia da folha dobrada.

- A única cor é a nota de lembretes, verde `#D9EBCF`. O badge é a miniatura dela, com o contador.
- Neutros: folha `#FDFDFD`, grade `#F0F0F1`, tinta `#1D1D1F`. Ativo e foco `#2563EB`. Erro `#B42318`.
- Tipo: Geist embutida na interface; manuscrita do Excalidraw só no desenho.
- Folha de 960 x 600, cantos de 18 px, com margem transparente para a sombra (janela de 1000 x 640).
- Movimento: a folha cresce a partir do badge em 180 ms. Com movimento reduzido, aparece direto.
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
