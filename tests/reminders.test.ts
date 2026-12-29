import { expect, test } from 'vitest'
import { add, clearDone, openCount, toggle } from '../src/shared/reminders'

const r = (id: string, done = false) => ({ id, text: id, done })

test('adiciona no topo, em uma linha', () =>
  expect(add([r('a')], '  ligar\r\n para X ', 'b')).toEqual([{ id: 'b', text: 'ligar para X', done: false }, r('a')]))
test('vazio não cria', () => expect(add([r('a')], ' \n ', 'b')).toEqual([r('a')]))
test('feito desce, reaberto volta antes dos feitos', () => {
  expect(toggle([r('a'), r('b'), r('c', true)], 'a').map(x => x.id)).toEqual(['b', 'a', 'c'])
  expect(toggle([r('b'), r('a', true), r('c', true)], 'c').map(x => x.id)).toEqual(['b', 'c', 'a'])
})
test('limpa e conta', () => {
  expect(clearDone([r('a'), r('b', true)])).toEqual([r('a')])
  expect(openCount([r('a'), r('b', true)])).toBe(1)
})
