import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, test } from 'vitest'
import { HOOKS } from '../src/shared/agents'
import { attachArgs, cleanFolder, cleanName, keyEvent, toWsl } from '../src/main/wsl'

test('caminho do Windows visto do WSL', () => {
  expect(toWsl('C:\\Users\\m.morais\\AppData\\Roaming\\canto')).toBe('/mnt/c/Users/m.morais/AppData/Roaming/canto')
  expect(() => toWsl('\\\\servidor\\x')).toThrow()
})
test('nome vira uma linha curta; pasta precisa ser caminho do Linux', () => {
  expect(cleanName('  frete\n api ')).toBe('frete api')
  expect(cleanName(' ')).toBeNull()
  expect(cleanName('x'.repeat(41))).toBeNull()
  expect(cleanFolder('~/workspace/a b', '/home/u')).toBe('/home/u/workspace/a b')
  expect(cleanFolder('~', '/home/u')).toBe('/home/u')
  expect(cleanFolder('/srv/$(x);y', '/home/u')).toBe('/srv/$(x);y')
  for (const bad of ['', 'relativo', 'C:\\x', '/a\nb', '-rf']) expect(cleanFolder(bad, '/home/u'), bad).toBeNull()
})
test('argumentos vão em lista, sem shell no caminho', () => {
  const args = attachArgs({ id: 'agente-01', folder: '/srv/$(x);y', kind: 'claude' }, '/mnt/c/d')
  expect(args.slice(0, 4)).toEqual(['--cd', '/srv/$(x);y', '--exec', 'tmux'])
  expect(args).toContain('CANTO_AGENT=agente-01')
  expect(args.at(-1)).toBe('claude')
})
test('teclas que mudam o estado', () => {
  expect(keyEvent('\x1b')).toBe('interrupted')
  expect(keyEvent('\x03')).toBe('interrupted')
  expect(keyEvent('\r')).toBe('answered')
  expect(keyEvent('1')).toBe('answered')
  expect(keyEvent('\x1b[A')).toBeNull()
  expect(keyEvent('a')).toBeNull()
})
test('hooks e mcp apontam para arquivos que existem', () => {
  const hooks = JSON.parse(readFileSync('resources/wsl/hooks.json', 'utf8')).hooks
  expect(Object.keys(hooks).sort()).toEqual([...HOOKS].sort())
  for (const h of HOOKS) expect(hooks[h][0].hooks[0].command).toBe(`sh "$CANTO_DIR/agentes/estado.sh" ${h}`)
  expect(JSON.parse(readFileSync('resources/wsl/mcp.json', 'utf8')).mcpServers.canto.args[1]).toBe('${CANTO_DIR}/agentes/notas_mcp.py')
})
test('sessão abre de verdade, na pasta certa, com o ambiente do agente', () => {
  const dir = mkdtempSync(join(tmpdir(), "canto C#S #(touch PWNED) $(x) ' "))
  const socket = `canto-teste-${process.pid}`
  const tmux = (...a: string[]) => execFileSync('tmux', ['-L', socket, ...a]).toString()
  try {
    const args = attachArgs({ id: 'agente-01', folder: dir, kind: 'terminal' }, dir)
    const start = args.slice(args.indexOf('tmux') + 1)
    start[start.indexOf('canto')] = socket
    start[start.indexOf(`${dir}/agentes/tmux.conf`)] = resolve('resources/wsl/tmux.conf')
    start.splice(start.indexOf('-A'), 1, '-d')
    start.splice(start.indexOf('sh'), 3, 'sh', '-c', 'printf "%s|%s|%s" "$PWD" "$CANTO_AGENT" "$CANTO_DIR" > saida; sleep 5')
    execFileSync('tmux', start, { cwd: dir })
    execFileSync('sleep', ['0.4'])
    expect(readFileSync(join(dir, 'saida'), 'utf8')).toBe(`${dir}|agente-01|${dir}`)
    expect(tmux('show', '-gv', 'status').trim()).toBe('off')
  } finally {
    try { tmux('kill-server') } catch {}
    rmSync(dir, { recursive: true, force: true })
  }
})
test('abrir.sh sem claude avisa e deixa um terminal', () => {
  const dir = mkdtempSync(join(tmpdir(), 'abrir-'))
  writeFileSync(join(dir, 'casca'), '#!/bin/sh\n[ "$1" = -l ] && { echo TERMINAL; exit; }\nshift; exec /bin/sh -c "$@"\n', { mode: 0o755 })
  const out = execFileSync('/bin/sh', ['resources/wsl/abrir.sh', 'claude'], { env: { SHELL: join(dir, 'casca'), CANTO_DIR: dir, PATH: '/usr/bin:/bin' } }).toString()
  expect(out).toContain('claude não foi encontrado')
  expect(out).toContain('TERMINAL')
  rmSync(dir, { recursive: true })
})
