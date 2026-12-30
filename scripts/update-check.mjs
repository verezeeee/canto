// Parte Windows de update-check.sh.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { _electron } from 'playwright-core'

const wait = ms => new Promise(r => setTimeout(r, ms))
const until = async (what, fn, ms = 60_000) => {
  for (const end = Date.now() + ms; Date.now() < end; await wait(300)) if (await fn()) return
  assert.fail(`esperei por: ${what}`)
}
const ok = name => console.log('ok    ', name)
const feed = join(process.cwd(), 'feed')
const dir = join(process.env.LOCALAPPDATA, 'Programs', 'canto-teste')
const exe = join(dir, 'Canto Teste.exe')
const errors = []
let tamper = true
let leaked = false

const server = createServer((req, res) => {
  if (req.headers['x-user-staging-id']) leaked = true
  const file = join(feed, '1.0.1', decodeURIComponent(req.url.split('?')[0]))
  if (!existsSync(file)) return res.writeHead(404).end()
  const body = readFileSync(file)
  if (tamper && file.endsWith('.exe')) body[body.length - 5000] ^= 0xff
  res.writeHead(200, { 'content-length': body.length }).end(body)
}).listen(8123, '127.0.0.1')

const running = () => execFileSync('tasklist.exe', ['/FI', 'IMAGENAME eq Canto Teste.exe', '/NH']).includes('Canto Teste')
const installed = () =>
  /Canto Teste (\d[\d.]*)/.exec(
    spawnSync('reg.exe', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall', '/s', '/f', 'Canto Teste', '/d']).stdout.toString()
  )?.[1]

try {
  assert.ok(!existsSync(dir), 'Canto Teste já instalado')
  execFileSync(join(feed, '1.0.0', 'canto-teste-1.0.0-instalador.exe'), ['/S'])
  await until('instalar 1.0.0', () => installed() === '1.0.0' && existsSync(exe))
  ok('instala 1.0.0')

  const app = await _electron.launch({ executablePath: exe, args: [] })
  app.on('console', m => errors.push(m.text().slice(0, 120)))
  while (app.windows().length < 2) await wait(50)
  const panel = app.windows().find(w => w.url().includes('panel.html'))
  await panel.waitForSelector('.reminders')
  const data = await app.evaluate(({ app }) => app.getPath('userData'))
  assert.match(data, /canto-teste$/, 'perfil separado')
  const open = () => app.evaluate(({ app }) => void app.emit('second-instance'))
  await open()
  await panel.keyboard.type('sobrevive')
  await panel.keyboard.press('Enter')
  await until('recusar o adulterado', () => errors.some(e => e.includes('checksum')))
  assert.equal(await panel.locator('.update').count(), 0)
  ok('recusa pacote adulterado')

  tamper = false
  const button = panel.getByText('Atualizar para 1.0.1')
  await until('nova tentativa sozinha', () => button.isVisible())
  ok('tenta de novo sozinho e avisa')
  await panel.evaluate(() => window.canto.requestClose())

  const start = Date.now()
  await button.evaluate(b => void setTimeout(() => b.click(), 50))
  await until('instalar 1.0.1', () => installed() === '1.0.1', 120_000)
  await until('reabrir', running)
  ok(`atualiza e reabre em ${Math.round((Date.now() - start) / 1000)} s`)
  await wait(4000)
  assert.ok(running(), 'continua aberto')
  assert.match(readFileSync(join(data, 'notas.json'), 'utf8'), /sobrevive/)
  ok('notas continuam')
  assert.ok(!leaked, 'enviou identificador')
  ok('não envia identificador')
} catch (e) {
  console.log('FALHOU', e.message.slice(0, 700), '\n', errors.join('\n '))
  process.exitCode = 1
}
server.close()
console.log('FIM')
process.exit()
