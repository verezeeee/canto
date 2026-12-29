import { execFile, spawn } from 'node:child_process'
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import * as pty from 'node-pty'
import type { Agent } from '../shared/agents'
import { attachArgs, cleanFolder, SOCKET, toWsl } from './wsl'

type Handlers = {
  onData(id: string, data: string): void
  /** `alive` falso: a sessão acabou. Verdadeiro: só a ligação caiu. */
  onExit(id: string, alive: boolean): void
}

const FILES = /\.(sh|py|json|txt|conf)$/

/** Roda um programa no WSL, sem shell. Nulo quando ele falha. */
function wsl(...args: string[]): Promise<string | null> {
  return new Promise(resolve =>
    execFile('wsl.exe', ['--exec', ...args], { windowsHide: true, timeout: 20_000 }, (error, stdout) =>
      resolve(error ? null : stdout)
    )
  )
}

export function createSessions(userData: string, scripts: string, on: Handlers) {
  const dir = toWsl(userData)
  const links = new Map<string, pty.IPty>()
  let home: Promise<string | null> | null = null

  // Cópia fora do pacote: o WSL não lê o .asar, e agentes abertos sobrevivem à atualização do app.
  const own = join(userData, 'agentes')
  mkdirSync(own, { recursive: true })
  mkdirSync(join(userData, 'pedidos'), { recursive: true })
  for (const name of readdirSync(scripts).filter(n => FILES.test(n))) copyFileSync(join(scripts, name), join(own, name))

  async function getHome(): Promise<string | null> {
    home ??= wsl('printenv', 'HOME').then(h => h?.trim() || null)
    const value = await home
    if (!value) home = null
    return value
  }

  async function alive(): Promise<Set<string>> {
    const out = await wsl('tmux', '-L', SOCKET, 'list-sessions', '-F', '#{session_name}')
    return new Set(out?.split('\n').filter(Boolean))
  }

  /**
   * O vigia precisa viver mais que o Canto. Com `detached`, o Windows abre um console que rouba o foco;
   * sem `detached`, ele morre junto. O cmd some logo e deixa o wsl.exe no console escondido dele.
   */
  function watch(): void {
    spawn('cmd.exe', ['/d', '/c', 'start', '/b', 'wsl.exe', '--exec', 'sh', `${dir}/agentes/vigia.sh`], { stdio: 'ignore', windowsHide: true })
      .on('error', () => {})
      .unref()
  }

  return {
    alive,

    async folders(): Promise<string[]> {
      const h = await getHome()
      const out = h && (await wsl('find', `${h}/workspace`, '-mindepth', '1', '-maxdepth', '1', '-type', 'd', '-not', '-name', '.*'))
      return out ? out.split('\n').filter(Boolean).sort((a, b) => a.localeCompare(b)) : []
    },

    /** Caminho completo, ou a mensagem para mostrar ao usuário. */
    async checkFolder(folder: string): Promise<{ folder: string } | { error: string }> {
      const h = await getHome()
      if (!h) return { error: 'Não consegui falar com o WSL. Confira se o Ubuntu abre no terminal.' }
      const path = cleanFolder(folder, h)
      if (!path) return { error: 'Use um caminho do Linux, como ~/workspace/projeto.' }
      return (await wsl('test', '-d', path)) === null ? { error: `A pasta ${path} não existe.` } : { folder: path }
    },

    attach(agent: Agent, cols: number, rows: number): void {
      if (links.has(agent.id)) return
      const link = pty.spawn('wsl.exe', attachArgs(agent, dir), { name: 'xterm-256color', cols, rows })
      links.set(agent.id, link)
      link.onData(data => on.onData(agent.id, data))
      link.onExit(() => {
        links.delete(agent.id)
        void alive().then(ids => on.onExit(agent.id, ids.has(agent.id)))
      })
      watch()
    },

    write: (id: string, data: string): void => links.get(id)?.write(data),

    resize(id: string, cols: number, rows: number): void {
      try {
        links.get(id)?.resize(cols, rows)
      } catch {
        // a ligação caiu entre o pedido e agora
      }
    },

    end: (id: string): Promise<unknown> => wsl('tmux', '-L', SOCKET, 'kill-session', '-t', `=${id}`),

    /**
     * Solta as ligações; as sessões continuam vivas no WSL.
     * Quem pede é o tmux: matar o wsl.exe daqui trava a saída do app no Windows.
     */
    async detachAll(): Promise<void> {
      await Promise.all([...links.keys()].map(id => wsl('tmux', '-L', SOCKET, 'detach-client', '-s', `=${id}`)))
      for (let left = 20; links.size && left > 0; left--) await new Promise(r => setTimeout(r, 50))
    }
  }
}
