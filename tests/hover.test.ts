import { expect, test } from 'vitest'
import { closeByUser, closed, focusLost, isHeld, openByShortcut, step, type HoverInput, type HoverState } from '../src/main/hover'

const at = (now: number, o: Partial<HoverInput> = {}): HoverInput => ({
  now, overBadge: false, overPanel: false, hold: false, ...o
})
const run = (s: HoverState, ...xs: HoverInput[]) => xs.reduce(step, s)
const B = { overBadge: true }
const P = { overPanel: true }

test('abre aos 200 ms, não antes', () => {
  expect(run(closed, at(0, B), at(199, B)).open).toBe(false)
  expect(run(closed, at(0, B), at(200, B)).open).toBe(true)
})
test('passagem rápida zera a contagem', () => {
  expect(run(closed, at(0, B), at(100), at(150, B), at(300, B)).open).toBe(false)
})
test('fecha 400 ms depois de sair', () => {
  const s = run(openByShortcut(), at(0, P), at(100))
  expect(step(s, at(499)).open).toBe(true)
  expect(step(s, at(500)).open).toBe(false)
})
test('voltar ao painel cancela o fechamento', () => {
  expect(run(openByShortcut(), at(0, P), at(100), at(300, P), at(550)).open).toBe(true)
})
test('hold impede fechar e reinicia a contagem', () => {
  const s = run(openByShortcut(), at(0, P), at(100), at(900, { hold: true }))
  expect(s.open).toBe(true)
  expect(run(s, at(1000), at(1399)).open).toBe(true)
  expect(run(s, at(1000), at(1400)).open).toBe(false)
})
test('aberto por atalho com mouse longe não fecha', () => {
  expect(run(openByShortcut(), at(0), at(60000)).open).toBe(true)
})
test('aberto por hover já conta como entrado', () => {
  expect(run(closed, at(0, B), at(200, B), at(300), at(700)).open).toBe(false)
})
test('edição só segura com foco; alfinete e arrasto sempre', () => {
  const f = { pinned: false, dragging: false, editing: false, focused: false }
  expect(isHeld(f)).toBe(false)
  expect(isHeld({ ...f, editing: true })).toBe(false)
  expect(isHeld({ ...f, editing: true, focused: true })).toBe(true)
  expect(isHeld({ ...f, pinned: true })).toBe(true)
  expect(isHeld({ ...f, dragging: true })).toBe(true)
})
test('fechado pelo usuário só reabre depois de o mouse sair do canto', () => {
  const s = run(closeByUser(), at(0, B), at(5000, B))
  expect(s.open).toBe(false)
  expect(run(s, at(5050), at(5100, B), at(5300, B)).open).toBe(true)
})
test('aberto por atalho volta a poder fechar quando perde o foco', () => {
  const s = focusLost(run(openByShortcut(), at(0)))
  expect(run(s, at(100), at(499)).open).toBe(true)
  expect(run(s, at(100), at(500)).open).toBe(false)
  expect(focusLost(closed)).toEqual(closed)
})
