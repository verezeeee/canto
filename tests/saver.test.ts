import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createSaver } from '../src/renderer/saver'
import { emptyNotes, type Notes, type SaveResult } from '../src/shared/types'

const notes = (text: string): Notes => ({ ...emptyNotes(), reminders: [{ id: text, text, done: false }] })
beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

function setup(...results: SaveResult[]) {
  const save = vi.fn(async (_: Notes): Promise<SaveResult> => results.shift() ?? { ok: true })
  const onWarning = vi.fn()
  return { save, onWarning, saver: createSaver(save, onWarning) }
}

test('grava só a última, 500 ms após a última mudança', async () => {
  const { save, saver } = setup()
  saver.change(notes('a'))
  await vi.advanceTimersByTimeAsync(400)
  saver.change(notes('b'))
  await vi.advanceTimersByTimeAsync(499)
  expect(save).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  expect(save.mock.calls).toEqual([[notes('b')]])
})
test('flush grava já, e sem pendência não grava', async () => {
  const { save, saver } = setup()
  await saver.flush()
  expect(save).not.toHaveBeenCalled()
  saver.change(notes('a'))
  await saver.flush()
  await vi.advanceTimersByTimeAsync(1000)
  expect(save).toHaveBeenCalledTimes(1)
})
test('falha avisa e continua pendente; sucesso limpa o aviso', async () => {
  const { save, saver, onWarning } = setup({ ok: false, warning: 'falhou' })
  saver.change(notes('a'))
  await saver.flush()
  expect(onWarning).toHaveBeenLastCalledWith('falhou')
  await saver.flush()
  expect(save).toHaveBeenCalledTimes(2)
  expect(onWarning).toHaveBeenLastCalledWith(null)
})
test('mudança durante a gravação não se perde', async () => {
  const { save, saver } = setup()
  saver.change(notes('a'))
  const first = saver.flush()
  saver.change(notes('b'))
  await first
  await vi.advanceTimersByTimeAsync(500)
  expect(save.mock.calls.at(-1)).toEqual([notes('b')])
})

const deferred = () => {
  const calls: { text: string; done(r: SaveResult): void }[] = []
  const save = (n: Notes) => new Promise<SaveResult>(done => calls.push({ text: n.reminders[0].text, done }))
  return { calls, saver: createSaver(save, () => {}) }
}
const tick = () => vi.advanceTimersByTimeAsync(0)
const bad: SaveResult = { ok: false, warning: 'x' }

test('flush espera a gravação em curso', async () => {
  const { calls, saver } = deferred()
  saver.change(notes('a'))
  void saver.flush()
  let finished = false
  const second = saver.flush().then(ok => ((finished = true), ok))
  await tick()
  expect(finished).toBe(false)
  calls[0].done({ ok: true })
  expect(await second).toBe(true)
})
test('versão antiga que falhou nunca passa por cima da nova', async () => {
  const { calls, saver } = deferred()
  saver.change(notes('a'))
  void saver.flush()
  saver.change(notes('b'))
  const last = saver.flush()
  calls[0].done(bad)
  await tick()
  calls[1].done({ ok: true })
  expect(await last).toBe(true)
  await saver.flush()
  expect(calls.map(c => c.text)).toEqual(['a', 'b'])
})
test('flush informa quando a última versão não foi gravada', async () => {
  const { saver } = setup(bad)
  saver.change(notes('a'))
  expect(await saver.flush()).toBe(false)
})
