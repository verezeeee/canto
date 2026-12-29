import { add, toggle } from './reminders'
import type { Notes } from './types'

export type AgentKind = 'claude' | 'terminal'
export type AgentState = 'ready' | 'working' | 'waiting' | 'done' | 'ended'
export type Agent = { id: string; name: string; folder: string; kind: AgentKind; state: AgentState }

/** Hooks do Claude Code que interessam. `Notification` chega atrasado e fica de fora. */
export const HOOKS = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PermissionRequest', 'Stop'] as const
export type Hook = (typeof HOOKS)[number]
/** O Claude não avisa quando a permissão é respondida nem quando é interrompido: vem do teclado. */
export type AgentEvent = Hook | 'answered' | 'interrupted'

export type Request =
  | { type: 'add'; id: string; text: string; agent: string }
  | { type: 'complete'; id: string; agent: string }
  | { type: 'state'; event: Hook; agent: string }

const MAX_TEXT = 2000

export const isAgentId = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9-]{8,36}$/.test(id)

export function nextState(state: AgentState, event: AgentEvent): AgentState {
  switch (event) {
    case 'SessionStart':
      return 'ready'
    case 'UserPromptSubmit':
    case 'PreToolUse':
    case 'PostToolUse':
      return 'working'
    case 'PermissionRequest':
      return 'waiting'
    case 'Stop':
      return 'done'
    case 'answered':
      return state === 'waiting' ? 'working' : state
    case 'interrupted':
      return state === 'working' || state === 'waiting' ? 'ready' : state
  }
}

export function badgeAlert(states: AgentState[], unseen: boolean): 'waiting' | 'done' | null {
  if (states.includes('waiting')) return 'waiting'
  return unseen && states.includes('done') ? 'done' : null
}

export function parseRequest(body: string): Request | null {
  let r: Record<string, unknown>
  try {
    r = JSON.parse(body)
  } catch {
    return null
  }
  if (!r || !isAgentId(r.agent)) return null
  const agent = r.agent
  if (r.type === 'state') {
    return HOOKS.includes(r.event as Hook) ? { type: 'state', event: r.event as Hook, agent } : null
  }
  if (typeof r.id !== 'string' || !r.id || r.id.length > 64) return null
  if (r.type === 'complete') return { type: 'complete', id: r.id, agent }
  if (r.type === 'add' && typeof r.text === 'string' && r.text.trim() && r.text.length <= MAX_TEXT) {
    return { type: 'add', id: r.id, text: r.text, agent }
  }
  return null
}

/** Aplicar duas vezes o mesmo pedido dá o mesmo resultado. */
export function applyRequest(notes: Notes, r: Exclude<Request, { type: 'state' }>): Notes {
  const found = notes.reminders.find(x => x.id === r.id)
  if (r.type === 'complete') {
    return found && !found.done ? { ...notes, reminders: toggle(notes.reminders, r.id) } : notes
  }
  if (found) return notes
  const by = notes.agents?.find(a => a.id === r.agent)?.name
  const [created, ...rest] = add(notes.reminders, r.text, r.id)
  return { ...notes, reminders: [by ? { ...created, by } : created, ...rest] }
}
