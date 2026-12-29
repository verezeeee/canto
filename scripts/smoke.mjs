// Conferência do app real, com perfil temporário e posição do mouse simulada. Uso: npm run smoke
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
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
  await app.evaluate(({ screen }) => {
    globalThis.mouse = { x: 5, y: 5 }
    screen.getCursorScreenPoint = () => globalThis.mouse
  })
  while (app.windows().length < 2) await wait(50)
  const page = name => app.windows().find(w => w.url().includes(name))
  const panel = page('panel.html')
  const badge = page('badge.html')
  panel.on('console', m => m.type() === 'error' && consoleErrors.push(m.text()))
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
  return { app, panel, badge, win, mouse, overBadge, shortcut }
}

const shot = async name => {
  if (shots) await c.panel.screenshot({ path: join(shots, `${name}.png`) })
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
  const box = await p.locator('.board').boundingBox()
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
  const box = await c.panel.locator('.board').boundingBox()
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
  const box = await c.panel.locator('.board').boundingBox()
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
  const exited = new Promise(r => c.app.process().once('exit', code => r(code)))
  await c.app.close()
  assert.equal(await Promise.race([exited, wait(5000).then(() => 'preso')]), 0, 'processo encerra limpo')
  assert.equal(saved().reminders[0].text, 'último')
  c = await launch()
  assert.equal(await c.panel.locator('.reminders li').count(), 3)
  assert.ok(saved().scene.elements.length >= 4)
  assert.equal(saved().scene.appState.scrollX, 0, 'reabrir não desloca o desenho')
  await c.shortcut()
  await wait(500)
  await shot('reaberto')
  if (shots) await c.badge.screenshot({ path: join(shots, 'badge.png'), omitBackground: true })
})

const limit = setTimeout(() => {
  console.log('FALHOU tempo esgotado')
  c?.app.process().kill()
  process.exit(1)
}, 75_000)
let failed = 0
try {
  c = await launch()
  for (const [name, fn] of checks) {
    try {
      await fn()
      console.log('ok    ', name)
    } catch (e) {
      failed++
      console.log('FALHOU', name, '\n', e.message)
    }
  }
  const memory = await c.app.evaluate(({ app }) =>
    app.getAppMetrics().reduce((sum, m) => sum + m.memory.privateBytes, 0))
  console.log(`memória privada: ${Math.round(memory / 1024)} MB`)
  if (consoleErrors.length) {
    failed++
    console.log('FALHOU console limpo\n', consoleErrors.join('\n '))
  }
} finally {
  await c?.app.close().catch(() => {})
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 })
}
clearTimeout(limit)
process.exit(failed ? 1 : 0)
