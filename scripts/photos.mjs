// Imagens do README, com um quadro fictício em perfil temporário. Usa o Claude de verdade.
// Confira a tela do agente antes de publicar: ela pode citar pasta, plano ou instruções da sua conta.
// No Windows, na cópia do projeto: node scripts/photos.mjs <pasta do WSL já confiável no Claude>
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron } from 'playwright-core'

const wait = ms => new Promise(r => setTimeout(r, ms))
const id = randomUUID()
const profile = mkdtempSync(join(tmpdir(), 'canto-fotos-'))
const out = join(process.cwd(), 'out', 'fotos')
mkdirSync(out, { recursive: true })

let n = 0
const el = (type, x, y, width, height, more) => ({
  id: `e${++n}`, type, x, y, width, height, angle: 0, isDeleted: false, locked: false, strokeColor: '#1D1D1F', backgroundColor: 'transparent',
  fillStyle: 'solid', strokeWidth: 2, strokeStyle: 'solid', roughness: 1, opacity: 100, seed: 7 + n, version: 1, versionNonce: n, index: null,
  groupIds: [], frameId: null, roundness: null, boundElements: [], updated: 1, link: null, ...more
})
const box = (x, text, backgroundColor) => {
  const rect = el('rectangle', x, 100, 180, 76, { backgroundColor, roundness: { type: 3 } })
  const width = text.length * 11
  const label = el('text', x + 90 - width / 2, 125, width, 25, {
    text, originalText: text, fontSize: 20, fontFamily: 5, textAlign: 'center', verticalAlign: 'middle', containerId: rect.id, lineHeight: 1.25, autoResize: true
  })
  rect.boundElements = [{ id: label.id, type: 'text' }]
  return [rect, label]
}
const arrow = x =>
  el('arrow', x, 138, 54, 0, { points: [[0, 0], [54, 0]], startArrowhead: null, endArrowhead: 'arrow', startBinding: null, endBinding: null, elbowed: false })
const piece = (x, y, w, h, customData) => el('rectangle', x, y, w, h, { strokeColor: 'transparent', roughness: 0, customData })
const elements = [
  ...box(40, 'Cardápio', '#ffec99'), arrow(228), ...box(290, 'Pedido', '#a5d8ff'), arrow(478), ...box(540, 'Retirada', '#b2f2bb'),
  piece(270, 280, 570, 330, { agentId: id }),
  piece(-70, 420, 250, 200, { sticky: true, text: 'Site da padaria\n\n- pedir sem criar conta\n- pagar na retirada\n- avisar quando ficar pronto', links: [id] })
]
const reminders = [['Fotografar os pães novos'], ['Escolher as cores do site'], ['Comprar o domínio', true]].map(([text, done = false], i) => ({ id: `r${i}`, text, done }))
writeFileSync(join(profile, 'notas.json'), JSON.stringify({
  version: 1, reminders, scene: { elements, appState: { scrollX: 20, scrollY: 0, zoom: 0.8 }, files: {} },
  agents: [{ id, name: 'Ajudante', folder: process.argv[2], kind: 'claude', state: 'ended' }]
}))

const app = await _electron.launch({ executablePath: join('dist', 'win-unpacked', 'Canto.exe'), args: [`--user-data-dir=${profile}`] })
const pid = await app.evaluate(() => process.pid)
try {
  while (app.windows().length < 2) await wait(50)
  const page = name => app.windows().find(w => w.url().includes(name))
  const panel = page('panel.html')
  const open = () => app.evaluate(({ app }) => void app.emit('second-instance'))
  const photo = async (p, name) => p.screenshot({ path: join(out, `${name}.png`), omitBackground: true })
  const screen = () => panel.locator('.agent .xterm-rows').innerText()
  const until = async fn => {
    for (let i = 0; i < 120; i++, await wait(500)) if (await fn()) return
    throw new Error(`Demorou demais. Tela do agente:\n${await screen()}`)
  }
  await panel.waitForSelector('.reminders')
  await wait(500)
  await photo(page('badge.html'), 'badge')
  await open()
  await wait(1000)
  await photo(panel, 'encerrado')
  await panel.getByText('Abrir de novo').click()
  await until(async () => (await screen()).includes('Claude Code'))
  await wait(2500)
  await panel.locator('.agent-body').click()
  await panel.keyboard.type('Leia a nota ligada e crie um lembrete curto com a decisão de produto que falta. Depois responda só com uma pergunta amigável de até 20 palavras sobre ela.')
  await wait(400)
  await panel.keyboard.press('Enter')
  await until(async () => (await panel.locator('.agent .dot-done').count()) > 0)
  await wait(1200)
  await open()
  await wait(500)
  await photo(panel, 'painel')
  console.log('fotos em', out)
} catch (e) {
  console.log('FALHOU', e.message.slice(0, 1500))
}
process.kill(pid)
execFileSync('wsl.exe', ['--exec', 'tmux', '-L', 'canto', 'kill-session', '-t', `=${id}`], { stdio: 'ignore' })
await wait(500)
rmSync(profile, { recursive: true, force: true, maxRetries: 5 })
process.exit()
