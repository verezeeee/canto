import { ipcMain, type WebContents } from 'electron'
import { join } from 'node:path'
import { advance, badgeAlert, isAgentId, type Agent, type Request, type Signal, type Status } from '../shared/agents'
import type { AttachResult, Notes, OpenAgent, OpenResult } from '../shared/types'
import { createInbox } from './requests'
import { createSessions } from './sessions'
import { cleanName, keyEvent } from './wsl'

const INBOX_MS = 300
const INTERRUPT_MS = 3000
const QUIET_MS = 6000
const ACK_MS = 5000

type Host = {
  userData: string
  scripts: string
  page(): WebContents
  panelOpen(): boolean
  onAlert(alert: ReturnType<typeof badgeAlert>): void
}

const size = (n: unknown, fallback: number) => (Number.isInteger(n) ? Math.min(Math.max(n as number, 2), 500) : fallback)

export function setupAgents(host: Host) {
  const agents = new Map<string, Agent>()
  const statuses = new Map<string, Status>()
  const interrupts = new Map<string, ReturnType<typeof setTimeout>>()
  const lastSign = new Map<string, number>()
  /** Abertos nesta execução do Canto. */
  const opened = new Set<string>()
  let loadedOnce = false
  let unseen = false
  let ackId = 0

  const send = (channel: string, ...args: unknown[]) => {
    const page = host.page()
    if (!page.isDestroyed()) page.send(channel, ...args)
  }
  const refresh = () => host.onAlert(badgeAlert([...agents.values()].map(a => a.state), unseen))

  function setStatus(id: string, status: Status): void {
    const agent = agents.get(id)
    const { state } = status
    if (agent) statuses.set(id, status)
    if (!agent || agent.state === state) return
    agents.set(id, { ...agent, state })
    if (state === 'done' && !host.panelOpen()) unseen = true
    send('agent-state', id, state)
    refresh()
  }

  function signal(id: string, s: Signal): void {
    const status = statuses.get(id)
    if (!status) return
    clearTimeout(interrupts.get(id))
    // Sem ligação não há tela para observar: o silêncio não diria nada.
    if (lastSign.has(id)) lastSign.set(id, Date.now())
    setStatus(id, advance(status, s))
  }

  const sessions = createSessions(host.userData, host.scripts, {
    onData: (id, data) => {
      lastSign.set(id, Date.now())
      send('agent-data', id, data)
    },
    onExit: (id, ended) => {
      lastSign.delete(id)
      if (ended) setStatus(id, { state: 'ended' })
      else send('agent-detached', id)
    }
  })

  /** A página é a dona das notas: ela aplica, grava e confirma. */
  function deliver(request: Request): Promise<boolean> {
    if (request.type === 'state') {
      signal(request.agent, request)
      return Promise.resolve(true)
    }
    return new Promise(resolve => {
      const channel = `request-done-${++ackId}`
      const limit = setTimeout(() => finish(false), ACK_MS)
      const finish = (ok: boolean) => {
        clearTimeout(limit)
        ipcMain.removeAllListeners(channel)
        resolve(ok)
      }
      ipcMain.once(channel, (_e, ok) => finish(ok === true))
      send('request', channel, request)
    })
  }

  const inbox = createInbox(join(host.userData, 'pedidos'), deliver)
  const poll = setInterval(() => {
    // Antes de as notas carregarem ninguém é conhecido, e os avisos se perderiam.
    if (!loadedOnce) return
    void inbox.drain()
    for (const [id, at] of lastSign) if (Date.now() - at > QUIET_MS) signal(id, { event: 'quiet' })
  }, INBOX_MS)

  /** Sessões que acabaram com o Canto fechado, inclusive as fora do quadro. */
  async function reconcile(): Promise<void> {
    await inbox.drain()
    const before = new Set(agents.keys())
    const ids = before.size ? await sessions.alive() : null
    // Quem foi aberto enquanto o WSL respondia não está na lista, mas está vivo.
    if (ids) for (const id of before) if (!ids.has(id) && !opened.has(id)) setStatus(id, { state: 'ended' })
  }

  ipcMain.handle('agent-folders', () => sessions.folders())

  ipcMain.handle('agent-open', async (_e, a: OpenAgent, cols: number, rows: number): Promise<OpenResult> => {
    const name = cleanName(String(a?.name ?? ''))
    if (!isAgentId(a?.id) || !['claude', 'terminal'].includes(a.kind)) return { ok: false, error: 'Pedido inválido.' }
    if (!name) return { ok: false, error: 'Dê um nome de até 40 letras.' }
    const checked = await sessions.checkFolder(String(a.folder ?? ''))
    if ('error' in checked) return { ok: false, error: checked.error }
    const agent: Agent = { id: a.id, name, folder: checked.folder, kind: a.kind, state: 'ready' }
    agents.set(agent.id, agent)
    statuses.set(agent.id, { state: 'ready' })
    opened.add(agent.id)
    sessions.attach(agent, size(cols, 80), size(rows, 24))
    send('agent-state', agent.id, 'ready')
    refresh()
    return { ok: true, agent }
  })

  /** Religa ao que já existe; nunca cria sessão nova. */
  ipcMain.handle('agent-attach', async (_e, id: string, cols: number, rows: number): Promise<AttachResult> => {
    const agent = agents.get(id)
    if (!agent) return 'ended'
    const ids = await sessions.alive()
    if (!ids) return 'unreachable'
    if (!ids.has(id)) {
      setStatus(id, { state: 'ended' })
      return 'ended'
    }
    sessions.attach(agent, size(cols, 80), size(rows, 24))
    return 'ok'
  })

  ipcMain.on('agent-write', (_e, id: string, data: string) => {
    const agent = agents.get(id)
    if (!agent || typeof data !== 'string') return
    sessions.write(id, data)
    if (agent.kind !== 'claude') return
    const key = keyEvent(data)
    if (key === 'answered' && agent.state === 'waiting') signal(id, { event: key })
    if (key === 'interrupted') {
      clearTimeout(interrupts.get(id))
      interrupts.set(id, setTimeout(() => signal(id, { event: key }), INTERRUPT_MS))
    }
  })
  ipcMain.on('agent-resize', (_e, id: string, cols: number, rows: number) => {
    if (agents.has(id)) sessions.resize(id, size(cols, 80), size(rows, 24))
  })
  ipcMain.handle('agent-end', async (_e, id: string): Promise<boolean> => {
    if (!agents.has(id)) return true
    if (!(await sessions.end(id))) return false
    clearTimeout(interrupts.get(id))
    for (const map of [agents, statuses, lastSign]) map.delete(id)
    refresh()
    return true
  })

  return {
    /** Notas carregadas do disco: conhece os agentes e o último estado de cada um. */
    loaded(notes: Notes): void {
      for (const a of notes.agents ?? []) {
        if (!isAgentId(a.id) || agents.has(a.id)) continue
        agents.set(a.id, a)
        statuses.set(a.id, { state: a.state })
      }
      refresh()
      if (loadedOnce) return
      loadedOnce = true
      void reconcile()
    },
    seen(): void {
      unseen = false
      refresh()
    },
    stop(): void {
      clearInterval(poll)
      for (const t of interrupts.values()) clearTimeout(t)
    }
  }
}
