import type { Agent, AgentEvent } from '../shared/agents'

export const SOCKET = 'canto'

export function toWsl(path: string): string {
  const m = /^([A-Za-z]):[\\/](.*)$/.exec(path)
  if (!m) throw new Error(`Caminho sem unidade: ${path}`)
  return `/mnt/${m[1].toLowerCase()}/${m[2].replaceAll('\\', '/')}`
}

export function cleanName(name: string): string | null {
  const line = name.replace(/\s+/g, ' ').trim()
  return line && line.length <= 40 ? line : null
}

export function cleanFolder(folder: string, home: string): string | null {
  const path = folder.trim().replace(/^~(?=\/|$)/, home)
  return path.startsWith('/') && !/[\x00-\x1f]/.test(path) ? path : null
}

/** Argumentos do wsl.exe. `--exec` evita um shell intermediário interpretando a pasta. */
export function attachArgs(a: Pick<Agent, 'id' | 'folder' | 'kind'>, dir: string): string[] {
  const own = `${dir}/agentes`
  return [
    '--cd', a.folder, '--exec', 'tmux', '-L', SOCKET, '-f', `${own}/tmux.conf`,
    'new-session', '-A', '-s', a.id, '-c', a.folder.replaceAll('#', '##'), // o tmux interpreta #(comando) e #S
   
    '-e', `CANTO_DIR=${dir}`, '-e', `CANTO_AGENT=${a.id}`,
    'sh', `${own}/abrir.sh`, a.kind
  ]
}

/** O que uma tecla diz sobre o estado, já que o Claude não avisa nesses dois casos. */
export function keyEvent(data: string): Extract<AgentEvent, 'answered' | 'interrupted'> | null {
  if (data === '\x1b' || data === '\x03') return 'interrupted'
  return /^(\r|[1-9])$/.test(data) ? 'answered' : null
}
