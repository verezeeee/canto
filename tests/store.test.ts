import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { createStore } from '../src/main/store'
import { emptyNotes, type Notes } from '../src/shared/types'

let dir: string
let day: string
const store = () => createStore(dir, () => day)
const file = (...p: string[]) => join(dir, ...p)
const notes = (text: string): Notes => ({ ...emptyNotes(), reminders: [{ id: text, text, done: false }] })
const putCopy = async (date: string, body: string) => {
  await mkdir(file('copias'), { recursive: true })
  await writeFile(file('copias', `notas-${date}.json`), body)
}
const preserved = async () => {
  const names = (await readdir(dir)).filter(n => n.startsWith('notas.corrompido-'))
  return Promise.all(names.map(n => readFile(file(n), 'utf8')))
}
const NO_COPY = 'O arquivo de notas estava danificado e não havia cópia. O original está guardado na pasta do Canto.'
const recovered = (d: string) =>
  `O arquivo de notas estava danificado. Abri a cópia de ${d} e guardei o original na pasta do Canto.`

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'canto-'))
  day = '2026-12-29'
})
afterEach(() => rm(dir, { recursive: true, force: true }))

test('primeira execução', async () => {
  expect(await store().load()).toEqual({ notes: emptyNotes(), warning: null })
})
test('grava e relê', async () => {
  expect(await store().save(notes('a'))).toEqual({ ok: true })
  expect(await store().load()).toEqual({ notes: notes('a'), warning: null })
  expect(await readdir(dir)).not.toContain('notas.json.tmp')
})
test('corrompido com cópia', async () => {
  await writeFile(file('notas.json'), '{meio')
  await putCopy('2026-12-28', JSON.stringify(notes('salvo')))
  expect(await store().load()).toEqual({ notes: notes('salvo'), warning: recovered('28/12') })
  expect(await preserved()).toEqual(['{meio'])
})
test('recuperação persiste mesmo sem nova gravação', async () => {
  await writeFile(file('notas.json'), '{meio')
  await putCopy('2026-12-28', JSON.stringify(notes('salvo')))
  await store().load()
  expect(await store().load()).toEqual({ notes: notes('salvo'), warning: null })
})
test('corrompido sem cópia', async () => {
  await writeFile(file('notas.json'), '{meio')
  expect(await store().load()).toEqual({ notes: emptyNotes(), warning: NO_COPY })
  expect(await preserved()).toEqual(['{meio'])
})
test('cópia mais nova também ruim', async () => {
  await writeFile(file('notas.json'), '')
  await putCopy('2026-12-28', 'x')
  await putCopy('2026-12-27', JSON.stringify(notes('antiga')))
  expect(await store().load()).toEqual({ notes: notes('antiga'), warning: recovered('27/12') })
})
test('versão desconhecida', async () => {
  const body = JSON.stringify({ ...notes('futuro'), version: 2 })
  await writeFile(file('notas.json'), body)
  expect(await store().load()).toEqual({ notes: emptyNotes(), warning: NO_COPY })
  expect(await preserved()).toEqual([body])
})
test('arquivo ilegível não vira nota vazia', async () => {
  await mkdir(file('notas.json'))
  await expect(store().load()).rejects.toThrow()
})
test('cópia diária guarda o estado anterior à primeira gravação do dia', async () => {
  await store().save(notes('ontem'))
  await rm(file('copias'), { recursive: true, force: true })
  const s = store()
  await s.save(notes('hoje 1'))
  await s.save(notes('hoje 2'))
  expect(await readdir(file('copias'))).toEqual(['notas-2026-12-29.json'])
  expect(JSON.parse(await readFile(file('copias', 'notas-2026-12-29.json'), 'utf8'))).toEqual(notes('ontem'))
})
test('mantém 7 cópias, as mais novas', async () => {
  const s = store()
  for (let d = 10; d <= 19; d++) {
    day = `2026-12-${d}`
    await s.save(notes(day))
  }
  const kept = (await readdir(file('copias'))).sort()
  expect(kept).toHaveLength(7)
  expect(kept[0]).toBe('notas-2026-12-13.json')
  expect(kept[6]).toBe('notas-2026-12-19.json')
})
test('falha preserva o anterior e a próxima tenta de novo', async () => {
  const s = store()
  await s.save(notes('bom'))
  await mkdir(file('notas.json.tmp'))
  expect(await s.save(notes('novo'))).toEqual({
    ok: false, warning: 'Não consegui salvar. Vou tentar de novo na próxima mudança.'
  })
  expect((await store().load()).notes).toEqual(notes('bom'))
  await rm(file('notas.json.tmp'), { recursive: true })
  expect(await s.save(notes('novo'))).toEqual({ ok: true })
})
test('gravações concorrentes: fica a última', async () => {
  const s = store()
  await Promise.all(Array.from({ length: 20 }, (_, i) => s.save(notes(`n${i}`))))
  expect((await store().load()).notes).toEqual(notes('n19'))
})
test('arquivo sumido com cópia recupera em vez de abrir vazio', async () => {
  await putCopy('2026-12-28', JSON.stringify(notes('salvo')))
  expect(await store().load()).toEqual({
    notes: notes('salvo'), warning: 'O arquivo de notas sumiu. Abri a cópia de 28/12.'
  })
  expect(await store().load()).toEqual({ notes: notes('salvo'), warning: null })
})
test('load espera gravações em curso', async () => {
  const s = store()
  void s.save(notes('a'))
  void s.save(notes('b'))
  expect((await s.load()).notes).toEqual(notes('b'))
})
