// Prova: Electron no Windows abre tmux no WSL, escreve, lê, solta e reconecta.
const { app } = require('electron')
const pty = require('node-pty')
const wait = ms => new Promise(r => setTimeout(r, ms))
const S = 'canto-prova'
const open = () => {
  const p = pty.spawn('wsl.exe', ['--cd', '~', '--exec', 'tmux', '-L', S, '-f', '/dev/null', 'new-session', '-A', '-s', 'p', ';', 'set', '-g', 'status', 'off'],
    { name: 'xterm-256color', cols: 80, rows: 24, cwd: process.env.USERPROFILE })
  const o = { p, out: '', code: null }
  p.onData(d => (o.out += d)); p.onExit(e => (o.code = e.exitCode))
  return o
}
app.whenReady().then(async () => {
  const t0 = Date.now()
  const a = open()
  while (!a.out.includes('\u001b[') && Date.now() - t0 < 12000) await wait(50)
  await wait(2500)
  console.log('abriu em', Date.now() - t0, 'ms')
  a.p.write('X=ação$((40+2)); echo "<$X>"\r'); await wait(800)
  console.log('le e escreve:', a.out.includes('<ação42>'))
  console.log(JSON.stringify(a.out.slice(-600)), a.code)
  a.p.resize(100, 30); await wait(300)
  a.p.write('stty size\r'); await wait(500)
  console.log('redimensiona:', a.out.includes('30 100'))
  a.p.kill(); await wait(1000)
  const b = open(); await wait(1500)
  b.p.write('echo "de novo $X"\r'); await wait(600)
  console.log('reconecta:', b.out.includes('de novo ação42'))
  b.p.write('tmux -L ' + S + ' kill-server\r'); await wait(800)
  console.log('fim', b.code)
  app.exit(0)
})
