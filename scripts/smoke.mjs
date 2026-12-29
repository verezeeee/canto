// Conferência do app real, com perfil temporário e posição do mouse simulada. Uso: npm run smoke
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron } from 'playwright-core'

const profile = mkdtempSync(join(tmpdir(), 'canto-smoke-'))
const wait = ms => new Promise(r => setTimeout(r, ms))
const saved = () => JSON.parse(readFileSync(join(profile, 'notas.json'), 'utf8'))
const consoleErrors = []

async function launch() {
  const app = await _electron.launch({ args: ['.', `--user-data-dir=${profile}`] })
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
  assert.equal(await c.badge.locator('.fold').innerText(), '1')
})
check('Esc fecha, e o mouse parado no canto não reabre', async () => {
  await c.overBadge()
  await c.panel.keyboard.press('Escape')
  await wait(900)
  assert.equal((await c.win()).open, false)
  await c.mouse(5, 5)
  await wait(100)
})
check('sair grava o que estava pendente e reabrir mostra', async () => {
  await c.shortcut()
  await wait(300)
  await c.panel.keyboard.type('último')
  await c.panel.keyboard.press('Enter')
  await c.app.close()
  assert.equal(saved().reminders[0].text, 'último')
  c = await launch()
  assert.equal(await c.panel.locator('.reminders li').count(), 2)
})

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
  if (consoleErrors.length) {
    failed++
    console.log('FALHOU console limpo\n', consoleErrors.join('\n '))
  }
} finally {
  await c?.app.close().catch(() => {})
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 })
}
process.exit(failed ? 1 : 0)
