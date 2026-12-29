import { execFile, spawn } from 'node:child_process'
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import * as pty from 'node-pty'
import type { Agent } from '../shared/agents'
import { attachArgs, cleanFolder, SOCKET, toWsl } from './wsl'

type Handlers = {
  onData(id: string, data: string): void
  /** `ended` falso: só a ligação caiu, ou não deu para saber. */
  onExit(id: string, ended: boolean): void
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

  /** Nulo: o WSL não respondeu. Diferente de não haver sessão, que daria o agente por encerrado. */
  function alive(): Promise<Set<string> | null> {
    return new Promise(resolve =>
      execFile('wsl.exe', ['--exec', 'tmux', '-L', SOCKET, 'list-sessions', '-F', '#{session_name}'],
        { windowsHide: true, timeout: 20_000 }, (error, stdout, stderr) => {
          if (!error) return resolve(new Set(stdout.split('\n').filter(Boolean)))
          resolve(/no server running|error connecting/.test(stderr) ? new Set() : null)
        })
    )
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
      // Ligação nova a cada página: só assim o tmux redesenha e religa mouse e colagem protegida.
      const old = links.get(agent.id)
      links.delete(agent.id)
      old?.kill()
      const link = pty.spawn('wsl.exe', attachArgs(agent, dir), { name: 'xterm-256color', cols, rows })
      links.set(agent.id, link)
      link.onData(data => links.get(agent.id) === link && on.onData(agent.id, data))
      link.onExit(() => {
        if (links.get(agent.id) !== link) return
        links.delete(agent.id)
        void alive().then(ids => on.onExit(agent.id, ids !== null && !ids.has(agent.id)))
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

    /** Verdadeiro só quando a sessão comprovadamente não existe mais. */
    async end(id: string): Promise<boolean> {
      // Uma ligação em andamento (`new-session -A`) pode recriar a sessão logo depois: tenta de novo.
      for (let i = 0; i < 3; i++) {
        await wsl('tmux', '-L', SOCKET, 'kill-session', '-t', `=${id}`)
        await new Promise(r => setTimeout(r, 300))
        const ids = await alive()
        if (ids && !ids.has(id)) return true
      }
      return false
    }
  }
}
