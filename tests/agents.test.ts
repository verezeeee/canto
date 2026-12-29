import { expect, test } from 'vitest'
import { advance, applyRequest, badgeAlert, parseRequest, type AgentEvent, type AgentState, type Hook, type Signal, type Status } from '../src/shared/agents'
import { emptyNotes, type Notes } from '../src/shared/types'

const run = (state: AgentState, ...events: (AgentEvent | Signal)[]): AgentState =>
  events.reduce<Status>((s, e) => advance(s, typeof e === 'string' ? { event: e } : e), { state }).state
const tool = (event: Hook, tool: string, toolId?: string): Signal => ({ event, tool, toolId })

test('estados seguem os avisos do Claude', () => {
  expect(run('ready', 'UserPromptSubmit')).toBe('working')
  expect(run('ready', tool('PreToolUse', 'Bash', '1'), tool('PermissionRequest', 'Bash'))).toBe('waiting')
  expect(run('working', 'Stop')).toBe('done')
  expect(run('done', 'UserPromptSubmit')).toBe('working')
})
test('ferramenta paralela que termina não apaga a espera', () => {
  const asked = [tool('PreToolUse', 'Bash', '1'), tool('PermissionRequest', 'Bash')]
  expect(run('working', ...asked, tool('PreToolUse', 'Read', '2'), tool('PostToolUse', 'Read', '2'))).toBe('waiting')
  expect(run('working', ...asked, tool('PostToolUse', 'Bash', '9'))).toBe('waiting')
  expect(run('working', ...asked, tool('PostToolUse', 'Bash', '1'))).toBe('working')
  expect(run('working', ...asked, 'Stop')).toBe('done')
})
test('responder permissão volta a trabalhar; pergunta de várias telas espera até o fim', () => {
  expect(run('working', tool('PermissionRequest', 'Bash'), 'answered')).toBe('working')
  const question = [tool('PreToolUse', 'AskUserQuestion', '3'), tool('PermissionRequest', 'AskUserQuestion')]
  expect(run('working', ...question, 'answered', 'answered')).toBe('waiting')
  expect(run('working', ...question, 'answered', tool('PostToolUse', 'AskUserQuestion', '3'))).toBe('working')
  expect(run('done', 'answered')).toBe('done')
})
test('interrupção e silêncio só valem para quem estava ativo', () => {
  expect(run('working', 'interrupted')).toBe('ready')
  expect(run('waiting', 'interrupted')).toBe('ready')
  expect(run('done', 'interrupted')).toBe('done')
  expect(run('working', 'quiet')).toBe('ready')
  expect(run('waiting', 'quiet')).toBe('waiting')
})
test('aviso atrasado não ressuscita agente encerrado', () => {
  expect(run('ended', tool('PostToolUse', 'Bash', '1'))).toBe('ended')
  expect(run('ended', 'Stop')).toBe('ended')
  expect(run('ended', 'SessionStart')).toBe('ready')
})
test('badge: esperando ganha de terminou', () => {
  expect(badgeAlert(['ready', 'working'], true)).toBeNull()
  expect(badgeAlert(['done'], true)).toBe('done')
  expect(badgeAlert(['done'], false)).toBeNull()
  expect(badgeAlert(['done', 'waiting'], true)).toBe('waiting')
})

const base = (): Notes => ({
  ...emptyNotes(),
  reminders: [{ id: 'a', text: 'a', done: false }],
  agents: [{ id: 'agente-01', name: 'frete', folder: '/x', kind: 'claude', state: 'ready' }]
})
test('adicionar guarda quem pediu, em uma linha, e não duplica', () => {
  const add = { type: 'add', id: 'p1', text: ' ver\n log ', agent: 'agente-01' } as const
  const once = applyRequest(base(), add)
  expect(once.reminders[0]).toEqual({ id: 'p1', text: 'ver log', done: false, by: 'frete' })
  expect(applyRequest(once, add)).toBe(once)
})
test('concluir marca, repetir não reabre, id desconhecido não faz nada', () => {
  const done = applyRequest(base(), { type: 'complete', id: 'a', agent: 'agente-01' })
  expect(done.reminders[0].done).toBe(true)
  expect(applyRequest(done, { type: 'complete', id: 'a', agent: 'agente-01' })).toBe(done)
  expect(applyRequest(done, { type: 'complete', id: 'zz', agent: 'agente-01' })).toBe(done)
})
test('pedido malformado é recusado', () => {
  for (const bad of ['', '[]', '{"type":"rm","id":"a","agent":"agente-01"}', '{"type":"add","id":"x","agent":"agente-01"}',
    '{"type":"add","id":"x","text":"  ","agent":"agente-01"}', '{"type":"state","event":"Notification","agent":"agente-01"}',
    '{"type":"state","event":"Stop","agent":"../x"}', JSON.stringify({ type: 'add', id: 'x', text: 'y'.repeat(2001), agent: 'agente-01' })]) {
    expect(parseRequest(bad), bad).toBeNull()
  }
  expect(parseRequest('{"type":"state","event":"Stop","agent":"agente-01"}')).toEqual({ type: 'state', event: 'Stop', agent: 'agente-01' })
})
test('aviso de estado aceita ferramenta e recusa campo estranho', () => {
  const base = { type: 'state', event: 'PreToolUse', agent: 'agente-01' }
  expect(parseRequest(JSON.stringify({ ...base, tool: 'Bash', toolId: 'toolu_1' }))).toEqual({ ...base, tool: 'Bash', toolId: 'toolu_1' })
  expect(parseRequest(JSON.stringify({ ...base, tool: '', toolId: 5 }))).toEqual(base)
})
