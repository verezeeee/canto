import { add, toggle } from './reminders'
import type { Notes } from './types'

export type AgentKind = 'claude' | 'terminal'
export type AgentState = 'ready' | 'working' | 'waiting' | 'done' | 'ended'
export type Agent = { id: string; name: string; folder: string; kind: AgentKind; state: AgentState }

/** Hooks do Claude Code que interessam. `Notification` chega atrasado e fica de fora. */
export const HOOKS = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PermissionRequest', 'Stop'] as const
export type Hook = (typeof HOOKS)[number]
/**
 * O Claude não avisa quando a permissão é respondida ou negada, nem quando é interrompido.
 * `answered` e `interrupted` vêm do teclado; `quiet`, da tela parada: trabalhando, ele sempre a redesenha.
 */
export type AgentEvent = Hook | 'answered' | 'interrupted' | 'quiet'
export type Signal = { event: AgentEvent; tool?: string; toolId?: string }
/** `asking`: ferramenta que espera resposta. `calls`: última chamada de cada ferramenta. */
export type Status = { state: AgentState; asking?: { tool?: string; toolId?: string }; calls?: Record<string, string> }

export type Request =
  | { type: 'add'; id: string; text: string; agent: string }
  | { type: 'complete'; id: string; agent: string }
  | { type: 'note'; id: string; text: string; agent: string }
  | { type: 'state'; event: Hook; agent: string; tool?: string; toolId?: string }

/** Pedidos que mudam as notas; quem aplica é a página. */
export type NotesRequest = Exclude<Request, { type: 'state' }>

const MAX_TEXT = 2000

export const isAgentId = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9-]{8,36}$/.test(id)

/** Perguntas têm várias telas: um Enter não encerra. */
const QUESTIONS = ['AskUserQuestion', 'ExitPlanMode']

export function advance(s: Status, { event, tool, toolId }: Signal): Status {
  if (event === 'SessionStart') return { state: 'ready' }
  if (s.state === 'ended') return s
  const calls = event === 'PreToolUse' && tool && toolId ? { ...s.calls, [tool]: toolId } : s.calls
  switch (event) {
    case 'UserPromptSubmit':
      return { state: 'working' }
    case 'PreToolUse':
      return s.state === 'waiting' ? { ...s, calls } : { state: 'working', calls }
    case 'PostToolUse': {
      const asked = s.asking
      const other = asked?.tool !== tool || (asked?.toolId !== undefined && asked.toolId !== toolId)
      return s.state === 'waiting' && other ? s : { state: 'working', calls }
    }
    case 'PermissionRequest':
      return { state: 'waiting', calls, asking: { tool, toolId: tool && calls?.[tool] } }
    case 'Stop':
      return { state: 'done' }
    case 'answered':
      return s.state === 'waiting' && !QUESTIONS.includes(s.asking?.tool ?? '') ? { state: 'working', calls } : s
    case 'interrupted':
      return s.state === 'working' || s.state === 'waiting' ? { state: 'ready' } : s
    case 'quiet':
      return s.state === 'working' ? { state: 'ready' } : s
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
    if (!HOOKS.includes(r.event as Hook)) return null
    const text = (v: unknown) => typeof v === 'string' && v !== '' && v.length <= 200
    return {
      type: 'state',
      event: r.event as Hook,
      agent,
      ...(text(r.tool) && { tool: r.tool as string }),
      ...(text(r.toolId) && { toolId: r.toolId as string })
    }
  }
  if (typeof r.id !== 'string' || !r.id || r.id.length > 64) return null
  if (r.type === 'complete') return { type: 'complete', id: r.id, agent }
  if ((r.type === 'add' || r.type === 'note') && typeof r.text === 'string' && r.text.trim() && r.text.length <= MAX_TEXT) {
    return { type: r.type, id: r.id, text: r.text, agent }
  }
  return null
}

/** Aplicar duas vezes o mesmo pedido dá o mesmo resultado. */
export function applyRequest(notes: Notes, r: Exclude<NotesRequest, { type: 'note' }>): Notes {
  const found = notes.reminders.find(x => x.id === r.id)
  if (r.type === 'complete') {
    return found && !found.done ? { ...notes, reminders: toggle(notes.reminders, r.id) } : notes
  }
  if (found) return notes
  const by = notes.agents?.find(a => a.id === r.agent)?.name
  const [created, ...rest] = add(notes.reminders, r.text, r.id)
  return { ...notes, reminders: [by ? { ...created, by } : created, ...rest] }
}
