import { expect, test } from 'vitest'
import { applyRequest, badgeAlert, nextState, parseRequest, type AgentState } from '../src/shared/agents'
import { emptyNotes, type Notes } from '../src/shared/types'

const run = (s: AgentState, ...events: Parameters<typeof nextState>[1][]) => events.reduce(nextState, s)

test('estados seguem os avisos do Claude', () => {
  expect(run('ready', 'UserPromptSubmit')).toBe('working')
  expect(run('ready', 'UserPromptSubmit', 'PreToolUse', 'PermissionRequest')).toBe('waiting')
  expect(run('waiting', 'PostToolUse')).toBe('working')
  expect(run('working', 'Stop')).toBe('done')
  expect(run('done', 'UserPromptSubmit')).toBe('working')
  expect(run('ended', 'SessionStart')).toBe('ready')
})
test('responder permissão volta a trabalhar; digitar em outros estados não muda', () => {
  expect(run('waiting', 'answered')).toBe('working')
  expect(run('done', 'answered')).toBe('done')
})
test('interrupção só vale para quem estava ativo', () => {
  expect(run('working', 'interrupted')).toBe('ready')
  expect(run('waiting', 'interrupted')).toBe('ready')
  expect(run('done', 'interrupted')).toBe('done')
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
