# Notas adesivas no quadro

Pedido: criar notas no canvas, ligá-las ao terminal do Claude para ele ter o contexto, e ele poder criar notas.
Ajuste do usuário: cantos quase retos, padding confortável, ligação por corda e não por seta, como no Maestri.

- Nota é um retângulo do Excalidraw (mover, redimensionar, copiar, desfazer) com `customData`:
  `sticky`, `text`, `links` (ids dos agentes) e `by` (agente que criou). `StickyCard` desenha por cima.
- Corda: puxar da bolinha da nota até um agente Claude. Clique na bolinha liga ao mais perto. `×` no meio desliga.
  Pende entre os lados mais próximos, balança quando uma peça se move, fica azul com o agente trabalhando.
- O hook `UserPromptSubmit` devolve as notas ligadas como contexto quando mudaram desde o último envio.
  `SessionStart` (abrir, `/clear`, compactar) zera o controle, e a próxima mensagem leva tudo de novo.
- Texto da nota nunca vai em argumento de processo. Total por envio: 8000 caracteres; o resto, pela ferramenta `notas`.
- Ferramentas novas, já liberadas: `notas` (lista) e `criar_nota` (cria ao lado do agente, já ligada).
  O agente não edita nem apaga.
- Setas do desenho continuam sendo desenho: não ligam nota a agente.

Alternativas descartadas: colar a nota no terminal ao ligar (atrapalha o que está digitado) e só ferramenta, sem
hook (o agente dependeria de lembrar de consultar).
