import { ipcMain, type WebContents } from 'electron'
import { join } from 'node:path'
import { badgeAlert, isAgentId, nextState, type Agent, type AgentEvent, type AgentState, type Request } from '../shared/agents'
import type { Notes, OpenAgent, OpenResult } from '../shared/types'
import { createInbox } from './requests'
import { createSessions } from './sessions'
import { cleanName, keyEvent } from './wsl'

const INBOX_MS = 300
const INTERRUPT_MS = 3000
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
  const interrupts = new Map<string, ReturnType<typeof setTimeout>>()
  let unseen = false
  let ackId = 0

  const send = (channel: string, ...args: unknown[]) => {
    const page = host.page()
    if (!page.isDestroyed()) page.send(channel, ...args)
  }
  const refresh = () => host.onAlert(badgeAlert([...agents.values()].map(a => a.state), unseen))

  function setState(id: string, state: AgentState): void {
    const agent = agents.get(id)
    if (!agent || agent.state === state) return
    agents.set(id, { ...agent, state })
    if (state === 'done' && !host.panelOpen()) unseen = true
    send('agent-state', id, state)
    refresh()
  }

  function event(id: string, e: AgentEvent): void {
    const agent = agents.get(id)
    if (!agent) return
    clearTimeout(interrupts.get(id))
    setState(id, nextState(agent.state, e))
  }

  const sessions = createSessions(host.userData, host.scripts, {
    onData: (id, data) => send('agent-data', id, data),
    onExit: (id, alive) => (alive ? send('agent-detached', id) : setState(id, 'ended'))
  })

  /** A página é a dona das notas: ela aplica, grava e confirma. */
  function deliver(request: Request): Promise<boolean> {
    if (request.type === 'state') {
      event(request.agent, request.event)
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
  const poll = setInterval(() => void inbox.drain(), INBOX_MS)

  ipcMain.handle('agent-folders', () => sessions.folders())

  ipcMain.handle('agent-open', async (_e, a: OpenAgent, cols: number, rows: number): Promise<OpenResult> => {
    const name = cleanName(String(a?.name ?? ''))
    if (!isAgentId(a?.id) || !['claude', 'terminal'].includes(a.kind)) return { ok: false, error: 'Pedido inválido.' }
    if (!name) return { ok: false, error: 'Dê um nome de até 40 letras.' }
    const checked = await sessions.checkFolder(String(a.folder ?? ''))
    if ('error' in checked) return { ok: false, error: checked.error }
    const agent: Agent = { id: a.id, name, folder: checked.folder, kind: a.kind, state: 'ready' }
    agents.set(agent.id, agent)
    sessions.attach(agent, size(cols, 80), size(rows, 24))
    send('agent-state', agent.id, 'ready')
    refresh()
    return { ok: true, agent }
  })

  /** Religa ao que já existe; nunca cria sessão nova. */
  ipcMain.handle('agent-attach', async (_e, id: string, cols: number, rows: number): Promise<boolean> => {
    const agent = agents.get(id)
    if (!agent) return false
    if (!(await sessions.alive()).has(id)) {
      setState(id, 'ended')
      return false
    }
    sessions.attach(agent, size(cols, 80), size(rows, 24))
    return true
  })

  ipcMain.on('agent-write', (_e, id: string, data: string) => {
    const agent = agents.get(id)
    if (!agent || typeof data !== 'string') return
    sessions.write(id, data)
    if (agent.kind !== 'claude') return
    const key = keyEvent(data)
    if (key === 'answered' && agent.state === 'waiting') event(id, key)
    if (key === 'interrupted') {
      clearTimeout(interrupts.get(id))
      interrupts.set(id, setTimeout(() => event(id, key), INTERRUPT_MS))
    }
  })
  ipcMain.on('agent-resize', (_e, id: string, cols: number, rows: number) => {
    if (agents.has(id)) sessions.resize(id, size(cols, 80), size(rows, 24))
  })
  ipcMain.handle('agent-end', async (_e, id: string) => {
    if (!agents.has(id)) return
    await sessions.end(id)
    clearTimeout(interrupts.get(id))
    agents.delete(id)
    refresh()
  })

  return {
    /** Notas carregadas do disco: conhece os agentes e o último estado de cada um. */
    loaded(notes: Notes): void {
      for (const a of notes.agents ?? []) if (isAgentId(a.id) && !agents.has(a.id)) agents.set(a.id, a)
      refresh()
    },
    seen(): void {
      unseen = false
      refresh()
    },
    stop(): Promise<void> {
      clearInterval(poll)
      for (const t of interrupts.values()) clearTimeout(t)
      return sessions.detachAll()
    }
  }
}
