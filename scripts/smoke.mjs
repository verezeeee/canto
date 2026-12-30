// Conferência do app real, com perfil temporário e posição do mouse simulada. Uso: npm run smoke
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron } from 'playwright-core'

const profile = mkdtempSync(join(tmpdir(), 'canto-smoke-'))
const shots = process.env.SHOTS_DIR // opcional: salva imagens do painel
const wait = ms => new Promise(r => setTimeout(r, ms))
const saved = () => JSON.parse(readFileSync(join(profile, 'notas.json'), 'utf8'))
const consoleErrors = []

async function launch() {
  const app = await _electron.launch({
    executablePath: process.env.CANTO_EXE, // vazio: usa o electron do projeto
    args: [...(process.env.CANTO_EXE ? [] : ['.']), `--user-data-dir=${profile}`]
  })
  // app.process() pode ser só o intermediário: matar ele deixaria o app vivo.
  const pid = await app.evaluate(() => process.pid)
  const kill = () => {
    try {
      process.kill(pid)
    } catch {} // já saiu
  }
  await app.evaluate(({ screen }) => {
    globalThis.mouse = { x: 5, y: 5 }
    screen.getCursorScreenPoint = () => globalThis.mouse
  })
  while (app.windows().length < 2) await wait(50)
  const page = name => app.windows().find(w => w.url().includes(name))
  const panel = page('panel.html')
  const badge = page('badge.html')
  panel.on('console', m => m.type() === 'error' && consoleErrors.push(m.text()))
  await app.evaluate(({ BrowserWindow }) => {
    globalThis.events = []
    const t0 = Date.now()
    for (const w of BrowserWindow.getAllWindows()) {
      for (const e of ['blur', 'focus', 'show', 'hide']) w.on(e, () => events.push([Date.now() - t0, w.getBounds().width, e].join(' ')))
    }
  })
  panel.setDefaultTimeout(4000)
  await panel.waitForSelector('.reminders')
  const win = () =>
    app.evaluate(({ BrowserWindow, screen }) => {
      const of = n => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes(n))
      const [p, b] = [of('panel.html'), of('badge.html')]
      return {
        open: p.isVisible(), focused: p.isFocused(), top: p.isAlwaysOnTop(), badge: b.isVisible(),
        panelAt: p.getBounds(), badgeAt: b.getBounds(), area: screen.getPrimaryDisplay().workArea
      }
    })
  const mouse = (x, y) => app.evaluate((_, m) => void (globalThis.mouse = m), { x, y })
  const overBadge = async () => {
    const { badgeAt: b } = await win()
    await mouse(b.x + 40, b.y + 40)
  }
  const shortcut = () => app.evaluate(({ app }) => void app.emit('second-instance'))
  // app.close() esperaria os pipes, que o vigia do WSL herda e segura.
  const quit = async () => {
    const child = app.process()
    const exited = new Promise(r => child.once('exit', r))
    await app.evaluate(({ app }) => void setTimeout(() => app.quit())).catch(() => {})
    const code = await Promise.race([exited, wait(8000).then(() => 'preso')])
    if (code === 'preso') kill()
    return code
  }
  return { app, panel, badge, win, mouse, overBadge, shortcut, quit, kill }
}

const shot = async name => {
  if (shots) await c.panel.screenshot({ path: join(shots, `${name}.png`) })
}
const reportMemory = async () => {
  const memory = await c.app.evaluate(({ app }) =>
    app.getAppMetrics().reduce((sum, m) => sum + m.memory.privateBytes, 0))
  console.log(`memória privada: ${Math.round(memory / 1024)} MB`)
}
/** Área do quadro ao lado dos lembretes, que têm 264 px com eles à esquerda. */
const boardBox = async () => {
  const b = await c.panel.locator('.board').boundingBox()
  return { ...b, x: b.x + 264, width: b.width - 264 }
}
const checks = []
const check = (name, fn) => checks.push([name, fn])
let c

check('badge no canto da área útil, painel fechado', async () => {
  const w = await c.win()
  assert.equal(w.badge, true)
  assert.equal(w.open, false)
  assert.equal(w.badgeAt.x + w.badgeAt.width, w.area.x + w.area.width)
  assert.equal(w.badgeAt.y + w.badgeAt.height, w.area.y + w.area.height)
})
check('hover abre sem pegar o teclado; sair fecha', async () => {
  await c.overBadge()
  await wait(700)
  let w = await c.win()
  assert.deepEqual([w.open, w.focused, w.badge, w.top], [true, false, false, true])
  await c.mouse(5, 5)
  await wait(1000)
  w = await c.win()
  assert.deepEqual([w.open, w.badge], [false, true])
})
check('atalho abre com foco no campo e não fecha com mouse longe', async () => {
  await c.shortcut()
  await wait(1200)
  const w = await c.win()
  assert.deepEqual([w.open, w.focused], [true, true])
  assert.equal(await c.panel.evaluate(() => document.activeElement?.className), 'reminders-input')
})
check('lembrete grava e atualiza o contador', async () => {
  await c.panel.keyboard.type('ligar para João')
  await c.panel.keyboard.press('Enter')
  await wait(900)
  assert.equal(saved().reminders[0].text, 'ligar para João')
  assert.equal(await c.badge.locator('.mini').innerText(), '1')
})
check('Esc fecha, e o mouse parado no canto não reabre', async () => {
  await c.overBadge()
  await c.panel.keyboard.press('Escape')
  await wait(900)
  assert.equal((await c.win()).open, false)
  await c.mouse(5, 5)
  await wait(100)
})
check('desenha caixas e seta que acompanha a caixa', async () => {
  await c.shortcut()
  await wait(400)
  const p = c.panel
  const box = await boardBox()
  const drag = async (x1, y1, x2, y2) => {
    await p.mouse.move(box.x + x1, box.y + y1)
    await p.mouse.down()
    await p.mouse.move(box.x + (x1 + x2) / 2, box.y + (y1 + y2) / 2, { steps: 4 })
    await p.mouse.move(box.x + x2, box.y + y2, { steps: 4 })
    await p.mouse.up()
    await wait(80)
  }
  const tool = name => p.getByRole('button', { name, exact: true }).click()
  await tool('Retângulo')
  await drag(60, 150, 200, 230)
  await tool('Losango')
  await drag(400, 140, 540, 240)
  await tool('Seta')
  await drag(206, 190, 394, 190)
  await tool('Texto')
  await p.mouse.click(box.x + 80, box.y + 300)
  await p.keyboard.type('integração não responde')
  await shot('desenho')
  const extras = await p.locator('.excalidraw button:visible').count()
  assert.equal(extras, 0, 'interface original do Excalidraw escondida')
  await p.keyboard.press('Escape')
  await wait(100)
  assert.equal((await c.win()).open, true, 'Esc no texto não fecha o painel')
  await wait(800)
  const kinds = () => saved().scene.elements.map(e => e.type)
  assert.deepEqual(kinds().sort(), ['arrow', 'diamond', 'rectangle', 'text'])
  const rect = saved().scene.elements.find(e => e.type === 'rectangle')
  assert.ok(Math.abs(rect.x - 60) < 2 && Math.abs(rect.y - 150) < 2, `desenho fora do cursor: ${rect.x}, ${rect.y}`)
  const arrow = () => saved().scene.elements.find(e => e.type === 'arrow')
  assert.ok(arrow().startBinding && arrow().endBinding, 'seta presa nas duas pontas')
  const before = arrow().y + arrow().points[0][1]
  await tool('Selecionar')
  await drag(60, 170, 60, 250)
  await wait(800)
  assert.notEqual(arrow().y + arrow().points[0][1], before)
  await p.keyboard.press('Control+z')
  await wait(800)
  assert.ok(Math.abs(arrow().y + arrow().points[0][1] - before) < 1, 'Ctrl+Z desfaz')
})
check('arrasto para fora não fecha; alfinete segura; soltar fecha', async () => {
  const box = await boardBox()
  await c.overBadge()
  await wait(100)
  await c.panel.getByRole('button', { name: 'Lápis' }).click()
  await c.panel.mouse.move(box.x + 300, box.y + 400)
  await c.panel.mouse.down()
  await c.mouse(5, 5)
  await wait(800)
  assert.equal((await c.win()).open, true, 'arrastando')
  await c.panel.getByRole('button', { name: 'Manter aberto' }).evaluate(b => b.click())
  await c.panel.mouse.up()
  await wait(800)
  assert.equal((await c.win()).open, true, 'com alfinete')
  await c.panel.getByRole('button', { name: 'Manter aberto' }).evaluate(b => b.click())
  await wait(1000)
  assert.equal((await c.win()).open, false, 'solto')
})
check('marcar feito desce na lista; texto longo não estoura', async () => {
  await c.shortcut()
  await wait(300)
  for (const t of ['rever PR do frete', 'https://exemplo.local/' + 'abc123'.repeat(12)]) {
    await c.panel.keyboard.type(t)
    await c.panel.keyboard.press('Enter')
  }
  await c.panel.getByLabel('rever PR do frete').click()
  assert.equal(await c.panel.locator('.reminders li').last().innerText(), 'rever PR do frete')
  assert.equal(await c.panel.evaluate(() => {
    const l = document.querySelector('.reminders')
    return l.scrollWidth > l.clientWidth
  }), false)
  assert.equal(await c.panel.evaluate(() => [...document.fonts].some(f => f.family === 'Excalifont' && f.status === 'loaded')), true)
  await shot('lembretes')
  await c.panel.getByText('Limpar feitos').click()
  await c.panel.keyboard.press('Escape')
  await wait(400)
})
check('Ctrl+R não recarrega e atalhos do Excalidraw não travam o quadro', async () => {
  await c.shortcut()
  await wait(400)
  await c.panel.evaluate(() => void (window.alive = true))
  await c.app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes('panel.html'))
    for (const type of ['keyDown', 'keyUp']) w.webContents.sendInputEvent({ type, keyCode: 'R', modifiers: ['control'] })
  })
  await wait(500)
  assert.equal(await c.panel.evaluate(() => window.alive), true, 'página recarregou')
  const box = await boardBox()
  await c.panel.getByRole('button', { name: 'Selecionar' }).click()
  await c.panel.keyboard.press('Alt+r')
  await c.panel.keyboard.press('Shift+?')
  await c.panel.mouse.click(box.x + 600, box.y + 60, { button: 'right' })
  await wait(200)
  assert.equal(await c.panel.locator('.context-menu:visible, .Modal:visible').count(), 0, 'menu ou ajuda abriu')
  const before = saved().scene.elements.length
  await c.panel.getByRole('button', { name: 'Elipse' }).click()
  await c.panel.mouse.move(box.x + 560, box.y + 380)
  await c.panel.mouse.down()
  await c.panel.mouse.move(box.x + 640, box.y + 440, { steps: 4 })
  await c.panel.mouse.up()
  await wait(800)
  assert.equal(saved().scene.elements.length, before + 1, 'desenho travado')
  await c.panel.evaluate(() => window.canto.requestClose())
  await wait(400)
})
// O evento de perda de foco é emitido à mão: sem tecla real o Windows não troca o primeiro plano.
check('foco no outro programa: hover não tira; perder o foco libera o painel', async () => {
  const other = await _electron.launch({ args: ['scripts/other-app.cjs', `--user-data-dir=${profile}-outro`] })
  try {
    const focused = () => other.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFocused())
    const focus = () => other.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].focus())
    await other.firstWindow()
    await focus()
    await wait(300)
    assert.equal(await focused(), true, 'preparo: outro programa com foco')
    await c.overBadge()
    await wait(700)
    assert.deepEqual([(await c.win()).open, await focused()], [true, true], 'hover não tira o foco')
    await c.mouse(5, 5)
    await wait(1000)
    assert.equal(await focused(), true, 'fechar após hover não tira o foco')
    await c.shortcut()
    await wait(400)
    // Sem tecla real, o Windows pode negar o primeiro plano ao painel; aí a devolução não é observável.
    const real = !(await focused())
    await c.panel.keyboard.press('Escape')
    await wait(500)
    if (real) assert.equal(await focused(), true, 'foco devolvido')
    else console.log('AVISO  devolução de foco não verificável aqui: conferir com Ctrl+Alt+N no Bloco de Notas')
    await c.shortcut()
    await wait(400)
    await c.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes('panel.html')).emit('blur'))
    await wait(1000)
    assert.equal((await c.win()).open, false, 'painel fecha depois de clicar no outro programa')
  } finally {
    await other.close()
    rmSync(`${profile}-outro`, { recursive: true, force: true, maxRetries: 5 })
  }
})
check('sair grava o que estava pendente e reabrir mostra', async () => {
  await c.shortcut()
  await wait(300)
  await c.panel.keyboard.type('último')
  await c.panel.keyboard.press('Enter')
  await c.panel.evaluate(() => window.canto.requestClose())
  assert.notEqual(await c.quit(), 'preso', 'processo encerra')
  assert.equal(saved().reminders[0].text, 'último')
  c = await launch()
  assert.equal(await c.panel.locator('.reminders li').count(), 3)
  assert.ok(saved().scene.elements.length >= 4)
  assert.equal(saved().scene.appState.scrollX, 0, 'reabrir não desloca o desenho')
  await c.shortcut()
  await wait(500)
  await shot('reaberto')
  // Janela escondida não desenha: a foto do badge esperaria para sempre.
  await c.panel.evaluate(() => window.canto.requestClose())
  await wait(500)
  if (shots) await c.badge.screenshot({ path: join(shots, 'badge.png'), omitBackground: true })
})

const terminalText = () => c.panel.locator('.agent .xterm-rows').innerText()
/** Máquina carregada: SLOW=4 multiplica as esperas, sem afrouxar o que é conferido. */
const SLOW = Number(process.env.SLOW ?? 1)
const until = async (what, fn, ms = 8000) => {
  ms *= SLOW
  for (const end = Date.now() + ms; Date.now() < end; await wait(100)) if (await fn()) return
  assert.fail(`esperei por: ${what}\n${await terminalText().catch(() => '')}`)
}
const run = async line => {
  await c.panel.keyboard.type(line)
  await c.panel.keyboard.press('Enter')
}
const agent = () => c.panel.locator('.agent')
check('agente: pasta inexistente é recusada; criar abre terminal real', async () => {
  await c.shortcut()
  await wait(300)
  await c.panel.getByRole('button', { name: 'Agente', exact: true }).click()
  await c.panel.getByLabel('Nome').fill('prova')
  await c.panel.getByLabel('Só terminal').check()
  await c.panel.getByLabel('Pasta').fill('~/nao-existe-xyz')
  await c.panel.getByRole('button', { name: 'Criar agente' }).click()
  await until('aviso de pasta', () => c.panel.getByText('não existe').isVisible(), 20000)
  await c.panel.getByLabel('Pasta').fill('/tmp')
  await shot('menu')
  await c.panel.getByRole('button', { name: 'Criar agente' }).click()
  await until('peça', () => agent().isVisible(), 20000)
  await until('prompt', async () => (await terminalText()).trim().length > 0, 20000)
  await until('shell pronto', async () => {
    const t = await terminalText()
    if (t.includes('Would you like to update')) await c.panel.keyboard.press('n')
    return /[╰$%#]/.test(t)
  }, 20000)
  await wait(1200)
  await run('exec sh')
  await wait(300)
  await run('X="ação"; clear; echo "<$X-$((40+2))>"; pwd')
  await until('saída', async () => /<ação-42>\s+\/tmp/.test(await terminalText()))
})
check('agente: teclas ficam no terminal e seguram o painel', async () => {
  const count = saved().scene.elements.length
  for (const k of ['Escape', 'Control+z', 'Control+r', 'Delete', 'Control+c']) await c.panel.keyboard.press(k)
  await c.mouse(5, 5)
  await wait(900)
  assert.equal((await c.win()).open, true)
  assert.equal(saved().scene.elements.length, count)
  assert.equal(await agent().count(), 1)
})
check('agente: peça segue o arrasto, e a grade cabe em qualquer zoom', async () => {
  const p = c.panel
  const head = await p.locator('.agent header').boundingBox()
  await p.getByRole('button', { name: 'Selecionar' }).click()
  await p.mouse.move(head.x + 200, head.y + 12)
  await p.mouse.down()
  await p.mouse.move(head.x + 230, head.y + 52, { steps: 5 })
  await p.mouse.up()
  await wait(300)
  const moved = await p.locator('.agent header').boundingBox()
  assert.ok(Math.abs(moved.x - head.x - 30) < 3 && Math.abs(moved.y - head.y - 40) < 3, JSON.stringify([head, moved]))
  await shot('agente')
  const fits = () => p.evaluate(() => {
    const s = document.querySelector('.agent .xterm-screen').getBoundingClientRect()
    const b = document.querySelector('.agent-body').getBoundingClientRect()
    return s.width <= b.width + 1 && s.height <= b.height + 1
  })
  assert.ok(await fits(), '100%')
  await p.keyboard.down('Control')
  for (const dy of [-100, -100, 100, 100, 100, 100]) {
    await p.mouse.move(moved.x + 200, moved.y + 8)
    await p.mouse.wheel(0, dy)
    await wait(250)
    const compact = await p.locator('.agent.is-compact').count()
    if (!compact) assert.ok(await fits(), `zoom ${dy}`)
  }
  await p.keyboard.up('Control')
  await shot('zoom')
  await p.evaluate(() => document.querySelector('.excalidraw-container').focus())
  await p.keyboard.press('Control+0')
  await wait(400)
  await p.keyboard.press('Shift+1')
  await wait(600)
})
check('agente: lê as notas e cria lembrete pela ferramenta', async () => {
  await c.panel.locator('.agent-body').click()
  await wait(200)
  const ask = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'adicionar_lembrete', arguments: { texto: 'veio do agente' } } })
  await run(`clear; echo '${ask}' | python3 -I "$CANTO_DIR/agentes/notas_mcp.py"`)
  await until('lembrete na nota', () => c.panel.locator('.reminders').getByText('por prova').isVisible())
  await until('confirmação', async () => (await terminalText()).replace(/\s/g, '').includes('Lembreteadicionado.'))
  assert.equal(saved().reminders[0].text, 'veio do agente')
})
check('agente: apagar a peça não encerra; volta com a mesma tela', async () => {
  const p = c.panel
  await run('clear; echo ainda-aqui')
  await until('texto', async () => (await terminalText()).includes('ainda-aqui'))
  const head = await p.locator('.agent header').boundingBox()
  await p.getByRole('button', { name: 'Selecionar' }).click()
  await p.mouse.click(head.x + 200, head.y + 12)
  await p.keyboard.press('Delete')
  await wait(300)
  assert.equal(await agent().count(), 0)
  await p.getByRole('button', { name: 'Agente', exact: true }).click()
  await p.getByRole('button', { name: 'Pôr no quadro' }).click()
  await until('peça de volta', async () => (await agent().count()) === 1 && (await terminalText()).includes('ainda-aqui'))
})
check('agente: sobrevive a sair do Canto; ampliar muda a folha', async () => {
  await wait(700)
  assert.notEqual(await c.quit(), 'preso', 'sai com agente aberto')
  c = await launch()
  await c.shortcut()
  await until('tela reconectada', async () => (await agent().count()) === 1 && (await terminalText()).includes('ainda-aqui'), 20000)
  await c.panel.getByRole('button', { name: 'Ampliar', exact: true }).click()
  await wait(500)
  const w = await c.win()
  assert.ok(w.panelAt.width > 1200, JSON.stringify(w.panelAt))
  await shot('ampliado')
  await c.panel.getByRole('button', { name: 'Ampliar agente' }).click()
  await wait(400)
  await shot('agente-ampliado')
  await c.panel.evaluate(() => window.canto.requestClose())
  await wait(500)
  await c.shortcut()
  await wait(400)
  assert.ok(await c.panel.evaluate(() => !!document.activeElement.closest('.agent')), 'ampliado recebe o teclado ao abrir')
  // Ligação derrubada por fora: o Canto religa sozinho.
  await run('clear; tmux -L canto detach-client; echo religou')
  await until('religar', async () => (await terminalText()).includes('religou'))
  await wait(1500)
  await run('echo digita-$((1+1))')
  await until('digitar depois de religar', async () => (await terminalText()).includes('digita-2'))
  await c.panel.getByRole('button', { name: 'Voltar ao quadro' }).click()
  await c.panel.getByRole('button', { name: 'Ampliar', exact: true }).click()
  await wait(300)
})
check('agente: encerrar pede confirmação e some', async () => {
  await c.panel.getByRole('button', { name: 'Encerrar prova' }).click()
  await c.panel.getByRole('button', { name: 'Cancelar' }).click()
  assert.equal(await agent().count(), 1)
  await c.panel.getByRole('button', { name: 'Encerrar prova' }).click()
  await c.panel.getByRole('button', { name: 'Encerrar', exact: true }).click()
  await until('sumir', async () => (await agent().count()) === 0)
  await wait(800)
  assert.deepEqual(saved().agents, [])
  await c.panel.evaluate(() => window.canto.requestClose())
  await wait(400)
})

const createAgent = async (name, folder, kind) => {
  await c.shortcut()
  await wait(400)
  await c.panel.getByRole('button', { name: 'Agente', exact: true }).click()
  await c.panel.getByLabel('Nome').fill(name)
  if (kind === 'terminal') await c.panel.getByLabel('Só terminal').check()
  await c.panel.getByLabel('Pasta').fill(folder)
  await c.panel.getByRole('button', { name: 'Criar agente' }).click()
  await until('peça', () => c.panel.getByRole('article', { name: `Agente ${name}` }).isVisible(), 20000)
}
const endAgent = async name => {
  await c.panel.getByRole('button', { name: `Encerrar ${name}` }).evaluate(b => b.click())
  await c.panel.getByRole('button', { name: 'Encerrar', exact: true }).evaluate(b => b.click())
  await until('encerrar', async () => (await c.panel.getByRole('article', { name: `Agente ${name}` }).count()) === 0)
}
// Usa o Claude de verdade: só com PART=claude, numa pasta já confiável (CLAUDE_DIR).
check('claude: estados, ferramenta liberada e badge', async () => {
  const state = s => until(`estado ${s}`, () => agent().getByRole('img', { name: s, exact: true }).isVisible(), 40000)
  await createAgent('claudinho', process.env.CLAUDE_DIR, 'claude')
  await until('claude aberto', async () => (await terminalText()).includes('Claude Code'), 30000)
  await wait(1500)
  await run('Use a ferramenta adicionar_lembrete do canto com o texto "conferido". Depois responda so ok.')
  await state('Trabalhando')
  await until('lembrete', () => c.panel.locator('.reminders').getByText('por claudinho').isVisible(), 40000)
  await state('Terminou')
  await shot('claude')
  await run('Use a ferramenta AskUserQuestion para me perguntar: cha ou cafe?')
  await state('Esperando você')
  await shot('claude-pergunta')
  await c.panel.evaluate(() => window.canto.requestClose())
  await wait(500)
  assert.equal(await c.badge.locator('.dot-waiting').count(), 1)
  if (shots) await c.badge.screenshot({ path: join(shots, 'badge-espera.png'), omitBackground: true })
  await c.shortcut()
  await wait(300)
  await c.panel.locator('.agent-body').click()
  await c.panel.keyboard.press('Escape')
  await state('Pronto')
  await endAgent('claudinho')
})
const elements = () => (existsSync(join(profile, 'notas.json')) ? saved().scene.elements.filter(e => !e.isDeleted) : [])
/** Com o mouse fora, o painel fecha quando ninguém está escrevendo. */
const mouseInside = async () => {
  const { panelAt: b } = await c.win()
  await c.mouse(b.x + 500, b.y + 300)
}
const newNote = async text => {
  await c.panel.getByRole('button', { name: 'Nota', exact: true }).click()
  await until('editor da nota', () => c.panel.getByLabel('Texto da nota').isVisible())
  await c.panel.keyboard.type(text)
  await c.panel.keyboard.press('Escape')
  assert.equal(Math.round((await c.panel.locator('.toolbar').boundingBox()).y), 36, 'folha não rola')
  const saw = () => elements().find(e => e.customData?.text === text)
  await until('nota gravada', async () => !!saw())
  return saw().id
}
const center = async locator => {
  const b = await locator.boundingBox()
  return [b.x + b.width / 2, b.y + b.height / 2]
}
const sticky = text => c.panel.getByRole('article', { name: 'Nota' }).filter({ hasText: text })
check('adesiva: nasce em edição, grava, não se sobrepõe', async () => {
  await c.shortcut()
  await wait(400)
  await mouseInside()
  const a = await newNote('Primeira nota, com um texto que quebra em mais de uma linha')
  const b = await newNote('Segunda')
  const [x, y] = [a, b].map(id => elements().find(e => e.id === id))
  assert.ok(x.customData.sticky && y.customData.sticky)
  assert.ok(x.x + x.width <= y.x || y.x + y.width <= x.x || x.y + x.height <= y.y || y.y + y.height <= x.y, 'separadas')
  assert.equal(await c.panel.getByRole('button', { name: 'Ligar a um agente' }).count(), 0, 'sem agente, sem bolinha')
  // Texto longo faz a nota crescer; duplo clique reabre.
  const [cx, cy] = await center(sticky('Segunda'))
  await c.panel.mouse.dblclick(cx, cy)
  await until('reabre', () => c.panel.getByLabel('Texto da nota').isVisible())
  await c.panel.keyboard.type(' linha'.repeat(60))
  await c.panel.keyboard.press('Escape')
  await until('cresce', async () => elements().find(e => e.id === b).height > 200)
  await shot('notas')
  const long = elements().find(e => e.id === b).customData.text
  await c.panel.keyboard.press('Delete')
  await until('apaga', async () => !elements().some(e => e.id === b))
  await c.panel.keyboard.press('Control+z')
  await until('desfazer devolve o texto', async () => elements().find(e => e.id === b)?.customData.text === long)
  await c.panel.keyboard.press('Control+z')
  await until('escrita é um passo só', async () => elements().find(e => e.id === b)?.customData.text === 'Segunda')
  // Ferramenta de texto sobre a nota escreve nela, não num texto escondido embaixo.
  await c.panel.getByRole('button', { name: 'Texto', exact: true }).click()
  await c.panel.mouse.click(...(await center(sticky('Segunda'))))
  await until('ferramenta de texto abre a nota', () => c.panel.getByLabel('Texto da nota').isVisible())
  await c.panel.keyboard.press('Escape')
  assert.ok(!elements().some(e => e.type === 'text'))
})
/** Gira pela alça acima da peça, levando o cursor para o lado: 90 graus. */
const turn = async box => {
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await c.panel.mouse.move(x, box.y - 20)
  await wait(100)
  assert.equal(await c.panel.evaluate(() => document.querySelector('canvas.interactive').style.cursor), 'grab', 'alça de giro')
  await c.panel.mouse.down()
  await c.panel.mouse.move(x + 100, y - 100, { steps: 4 })
  await c.panel.mouse.move(x + 200, y, { steps: 4 })
  await c.panel.mouse.up()
}
check('girar: a nota gira com a moldura e continua editável', async () => {
  await c.shortcut()
  await wait(400)
  await mouseInside()
  const id = await newNote('girada')
  await turn(await sticky('girada').boundingBox())
  const note = () => elements().find(e => e.id === id)
  await until('ângulo gravado', async () => Math.abs(note().angle - Math.PI / 2) < 0.1)
  const b = await sticky('girada').boundingBox()
  assert.ok(b.height > b.width, `papel de pé: ${JSON.stringify(b)}`)
  await shot('girada')
  // Ponta de baixo: só pertence à nota porque ela girou.
  await c.panel.mouse.dblclick(b.x + b.width / 2, b.y + b.height - 12)
  await until('duplo clique na ponta reabre', () => c.panel.getByLabel('Texto da nota').isVisible())
  await c.panel.keyboard.type(' linha'.repeat(50))
  await c.panel.keyboard.press('Escape')
  await until('cresce', async () => note().height > 180)
  const after = await sticky('girada').boundingBox()
  assert.ok(Math.abs(after.x + after.width - b.x - b.width) < 3 && Math.abs(after.y - b.y) < 3, `saiu do lugar: ${JSON.stringify([b, after])}`)
  assert.equal(elements().filter(e => e.type === 'text').length, 0)
})
check('girar: terminal continua reto', async () => {
  await createAgent('reto', '/tmp', 'terminal')
  // Afasta para a alça sair de baixo da barra de ferramentas.
  await boardMiddle()
  await c.panel.keyboard.down('Control')
  for (let i = 0; i < 4; i++) await c.panel.mouse.wheel(0, 300)
  await c.panel.keyboard.up('Control')
  await wait(300)
  await c.panel.mouse.click(...(await center(c.panel.locator('.agent header strong'))))
  await wait(200)
  await turn(await agent().boundingBox())
  await wait(900)
  assert.equal(elements().find(e => e.customData?.agentId).angle, 0)
  await shot('terminal-reto')
  await endAgent('reto')
})
/** A nota aparece dentro da área livre do quadro? */
const inSight = async text => {
  const [n, b] = [await sticky(text).boundingBox(), await boardBox()]
  return !!n && n.x < b.x + b.width && n.x + n.width > b.x && n.y < b.y + b.height && n.y + n.height > b.y
}
const boardMiddle = async () => {
  const b = await boardBox()
  await c.panel.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
}
check('cantos: lembretes mudam de canto sem mexer no quadro, e o canto fica gravado', async () => {
  await c.shortcut()
  await wait(400)
  await mouseInside()
  await c.panel.keyboard.type('um lembrete')
  await c.panel.keyboard.press('Enter')
  await newNote('parada')
  const p = c.panel
  const at = l => p.locator(l).boundingBox()
  const note = JSON.stringify(await sticky('parada').boundingBox())
  const area = await at('.board')
  const overlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
  const grip = () => center(p.getByRole('button', { name: 'Mover lembretes' }))
  const places = { 'top-right': [0.9, 0.2], 'bottom-right': [0.9, 0.8], 'bottom-left': [0.1, 0.8], 'top-left': [0.1, 0.1] }
  for (const [name, [fx, fy]] of Object.entries(places)) {
    await p.mouse.move(...(await grip()))
    await p.mouse.down()
    await p.mouse.move(area.x + area.width / 2, area.y + area.height / 2, { steps: 3 })
    await p.mouse.move(area.x + area.width * fx, area.y + area.height * fy, { steps: 3 })
    if (name === 'bottom-right') await shot('canto-arrastando')
    await p.mouse.up()
    await wait(350)
    const card = await at('.reminders')
    const [right, bottom] = [area.x + area.width - card.x - card.width, area.y + area.height - card.y - card.height]
    const gaps = [name.endsWith('left') ? card.x - area.x : right, name.startsWith('bottom') ? bottom : card.y - area.y]
    assert.deepEqual(gaps.map(Math.round), [12, name === 'top-right' ? 64 : 12], name)
    for (const other of ['.toolbar', '.tool-pin', '.tool-expand', '.tool-fit']) assert.ok(!overlap(card, await at(other)), `${name} cobre ${other}`)
    assert.equal(JSON.stringify(await sticky('parada').boundingBox()), note, `${name}: quadro parado`)
    await shot(`canto-${name}`)
  }
  assert.equal(elements().length, 1, 'arrastar não desenha')
  await p.getByRole('button', { name: 'Mover lembretes' }).focus()
  await p.keyboard.press('ArrowRight')
  await wait(300)
  await c.quit()
  c = await launch()
  await c.shortcut()
  await wait(500)
  assert.equal(await c.panel.locator('.reminders.at-top-right').count(), 1, 'canto gravado')
  assert.equal(JSON.stringify(await sticky('parada').boundingBox()), note, 'reabrir não desloca o quadro')
  assert.equal(await c.panel.evaluate(() => document.activeElement?.className), 'reminders-input')
})
check('visao: rolar demais não perde o conteúdo', async () => {
  await c.shortcut()
  await wait(400)
  await mouseInside()
  assert.equal(await c.panel.getByRole('button', { name: 'Ver tudo' }).count(), 0, 'quadro vazio, sem botão')
  await newNote('perto')
  await boardMiddle()
  for (const [x, y] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
    for (let i = 0; i < 25; i++) await c.panel.mouse.wheel(x * 900, y * 900)
    await wait(150)
    assert.ok(await inSight('perto'), `some ao rolar ${x},${y}`)
  }
  await c.panel.keyboard.down('Control')
  for (let i = 0; i < 30; i++) await c.panel.mouse.wheel(0, 300)
  await c.panel.keyboard.up('Control')
  await wait(150)
  assert.ok(await inSight('perto'), 'some ao afastar')
  const small = (await sticky('perto').boundingBox()).width
  await shot('visao-longe')
  await c.panel.getByRole('button', { name: 'Ver tudo' }).click()
  await until('volta a 100%', async () => Math.round((await sticky('perto').boundingBox()).width) === 220)
  assert.ok(small < 100, `tinha afastado: ${small}`)
  await shot('visao-tudo')
  await c.panel.keyboard.down('Control')
  await boardMiddle()
  for (let i = 0; i < 10; i++) await c.panel.mouse.wheel(0, 300)
  await c.panel.keyboard.up('Control')
  await c.panel.keyboard.press('Shift+Digit1')
  await until('Shift+1 também', async () => Math.round((await sticky('perto').boundingBox()).width) === 220)
})
check('visao: abrir com a visão perdida mostra o conteúdo', async () => {
  await until('gravou', async () => elements().length === 1)
  await wait(700)
  await c.quit()
  const file = join(profile, 'notas.json')
  const notes = saved()
  // Valores de um caso real.
  notes.scene.appState = { scrollX: -38846.8, scrollY: -104931.9, zoom: 0.1 }
  writeFileSync(file, JSON.stringify(notes))
  c = await launch()
  await c.shortcut()
  await until('nota à vista', () => inSight('perto'))
  assert.equal(Math.round((await sticky('perto').boundingBox()).width), 220)
  assert.equal(elements().length, 1)
})
check('notas: Claude recebe a nota ligada e cria outra', async () => {
  const state = s => until(`estado ${s}`, () => agent().getByRole('img', { name: s, exact: true }).isVisible(), 40000)
  await mouseInside() // quem usa a máquina pode tirar o foco enquanto o Claude abre
  await createAgent('claudinho', process.env.CLAUDE_DIR, 'claude')
  await until('claude aberto', async () => (await terminalText()).includes('Claude Code'), 30000)
  const id = await newNote('Codinome da entrega: jabuti')
  const mouse = c.panel.mouse
  const pullCord = async drop => {
    await mouse.move(...(await center(sticky('jabuti'))))
    await mouse.move(...(await center(c.panel.getByRole('button', { name: 'Ligar a um agente' }))))
    await mouse.down()
    await mouse.move(...drop, { steps: 10 })
  }
  assert.ok((await agent().boundingBox()).y >= 80, 'terminal não vai para baixo da barra')
  await pullCord([330, 560])
  await mouse.up()
  assert.equal(await c.panel.locator('.cord').count(), 0, 'soltar no vazio não liga')
  await pullCord([400, 560])
  await c.panel.keyboard.press('Escape')
  await mouse.up()
  assert.ok((await c.win()).open, 'Esc solta a corda, não fecha o painel')
  assert.equal(await c.panel.locator('.cord').count(), 0)
  await pullCord([400, 560])
  await c.mouse(5, 5)
  await wait(900)
  assert.ok((await c.win()).open, 'puxar a corda segura o painel')
  await mouse.up()
  await mouseInside()
  await pullCord(await center(agent()))
  await shot('corda-puxada')
  assert.equal(await c.panel.locator('.agent.is-target').count(), 1)
  await mouse.up()
  await until('marca no terminal', () => agent().getByText('1 nota', { exact: true }).isVisible())
  await wait(900)
  await shot('nota-ligada')
  await c.panel.locator('.agent-body').click()
  await wait(700)
  await run('Sem usar ferramentas: qual o codinome da entrega? Responda so a palavra em maiusculas.')
  await until('resposta com a nota', async () => (await terminalText()).includes('JABUTI'), 40000)
  await state('Terminou')
  await run('Crie uma nota no quadro do Canto com o texto: pronto para revisar')
  await state('Trabalhando')
  await shot('corda-ativa')
  await until('nota do agente', async () => elements().some(e => e.customData?.text?.toLowerCase().includes('pronto para revisar')), 40000)
  await state('Terminou')
  await until('duas ligadas', () => agent().getByText('2 notas', { exact: true }).isVisible())
  await shot('nota-do-agente')
  // Cortar só a corda da nota do usuário.
  const cut = c.panel.getByRole('button', { name: 'Desligar de claudinho' }).first()
  await cut.hover()
  await shot('corda-corte')
  await cut.click()
  await until('uma ligada', () => agent().getByText('1 nota', { exact: true }).isVisible())
  await until('corte gravado', async () => elements().find(e => e.id === id).customData.links.length === 0)
  await endAgent('claudinho')
  await until('cordas somem', async () => elements().every(e => !e.customData?.links?.length))
  assert.equal(elements().length, 2, 'notas ficam')
})
check('nega: escolher No volta para Pronto', async () => {
  const state = s => until(`estado ${s}`, () => agent().getByRole('img', { name: s, exact: true }).isVisible(), 40000)
  await createAgent('claudinho', process.env.CLAUDE_DIR, 'claude')
  await until('claude aberto', async () => (await terminalText()).includes('Claude Code'), 30000)
  await wait(1500)
  await c.panel.keyboard.press('Shift+Tab')
  await until('modo que pergunta', async () => {
    if (!/(auto mode|accept edits|plan mode|bypass)/.test(await terminalText())) return true
    await c.panel.keyboard.press('Shift+Tab')
    await wait(500)
  })
  await run('Rode no bash exatamente: sleep 9 && touch negado.txt')
  await state('Esperando você')
  await c.panel.keyboard.press('ArrowUp')
  await c.panel.keyboard.press('Enter')
  await state('Pronto')
  await endAgent('claudinho')
})
check('sai: cinco vezes seguidas com terminal ligado', async () => {
  await createAgent('fica', '/tmp', 'terminal')
  const codes = []
  for (let i = 0; i < 5; i++) {
    await until('terminal ligado', async () => (await terminalText()).trim() !== '', 15000)
    const start = Date.now()
    codes.push(`${await c.quit()} em ${Date.now() - start} ms`)
    c = await launch()
    await c.shortcut()
    await until('peça', () => agent().isVisible(), 15000)
  }
  console.log(codes.join(' | '))
  await endAgent('fica')
  assert.ok(!codes.some(x => x.startsWith('preso')), codes.join(' | '))
})
check('seis: terminais abertos juntos', async () => {
  for (let i = 1; i <= 6; i++) await createAgent(`t${i}`, '/tmp', 'terminal')
  await wait(2000)
  assert.equal(await agent().count(), 6)
  await reportMemory()
  for (let i = 1; i <= 6; i++) await endAgent(`t${i}`)
})

check('reabrir: mostra que está abrindo, conta a falha e abre', async () => {
  await createAgent('volta', '/tmp', 'terminal')
  await until('prompt', async () => (await terminalText()).trim().length > 0, 15000)
  await run('exit')
  const button = agent().getByRole('button', { name: 'Abrir de novo' })
  await until('acabar', () => button.isVisible(), 15000)
  // Agente no canto inferior direito, onde fica o botão "Ver tudo".
  const [card, view] = [await agent().boundingBox(), await c.panel.locator('.board').boundingBox()]
  await c.panel.locator('canvas.interactive').dispatchEvent('wheel', {
    deltaX: card.x + card.width - view.x - view.width + 14, deltaY: card.y + card.height - view.y - view.height + 14, bubbles: true, cancelable: true
  })
  await wait(400)
  assert.ok(await button.evaluate(b => {
    const r = b.getBoundingClientRect()
    return [0.1, 0.5, 0.9].every(f => b.contains(document.elementFromPoint(r.x + r.width * f, r.y + r.height / 2)))
  }), 'algo cobre o botão de abrir de novo')
  // Troca a resposta do processo principal, como um WSL demorado e depois uma falha inesperada.
  await c.app.evaluate(({ ipcMain }) => {
    globalThis.open = ipcMain._invokeHandlers.get('agent-open')
    globalThis.calls = 0
    ipcMain.removeHandler('agent-open')
    ipcMain.handle('agent-open', async () => {
      globalThis.calls++
      await new Promise(r => setTimeout(r, 1500))
      throw new Error('de propósito')
    })
  })
  await button.click()
  const opening = agent().getByRole('button', { name: 'Abrindo…' })
  await until('dizer que está abrindo', () => opening.isDisabled(), 1200)
  await until('contar a falha', () => agent().getByText('Não consegui abrir').isVisible(), 5000)
  assert.equal(await c.app.evaluate(() => globalThis.calls), 1)
  await c.app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('agent-open')
    ipcMain._invokeHandlers.set('agent-open', globalThis.open)
  })
  await button.click()
  await until('abrir', async () => (await button.count()) === 0 && (await opening.count()) === 0, 15000)
  await until('prompt de novo', async () => (await terminalText()).trim().length > 0, 15000)
  await endAgent('volta')
})

const limit = setTimeout(() => {
  console.log('FALHOU tempo esgotado')
  c?.kill()
  process.exit(1)
}, Number(process.env.LIMIT_MS ?? 100_000))
let failed = 0
try {
  c = await launch()
  const part = process.env.PART || 'base' // base | agente | seis | claude
  for (const [name, fn] of checks.filter(([n]) => (/^(agente|adesiva|visao|cantos|girar|notas|seis|sai|reabrir|claude|nega):/.exec(n)?.[1] ?? 'base') === part)) {
    try {
      await fn()
      console.log('ok    ', name)
    } catch (e) {
      failed++
      console.log('FALHOU', name, '\n', e.message.slice(0, 900))
      console.log(JSON.stringify(await c.win()), JSON.stringify(await c.app.evaluate(() => globalThis.events ?? [])))
      await shot('falha').catch(e => console.log(e.message))
      if (part === 'agente') break // cada passo depende do anterior
    }
  }
  await reportMemory()
  if (consoleErrors.length) {
    failed++
    console.log('FALHOU console limpo\n', consoleErrors.join('\n '))
  }
} finally {
  await c?.quit().catch(() => {})
  await wait(300)
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 })
  } catch {
    console.log('perfil temporário ainda em uso:', profile)
  }
  console.log('FIM')
}
clearTimeout(limit)
process.exit(failed ? 1 : 0)
