import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { createInbox } from '../src/main/requests'
import type { Request } from '../src/shared/agents'

let dir: string
beforeEach(async () => void (dir = await mkdtemp(join(tmpdir(), 'pedidos-'))))
afterEach(() => rm(dir, { recursive: true, force: true }))
const put = (name: string, r: unknown) => writeFile(join(dir, name), typeof r === 'string' ? r : JSON.stringify(r))
const add = (id: string) => ({ type: 'add', id, text: id, agent: 'agente-01' })

test('entrega em ordem de nome e apaga depois de confirmado', async () => {
  await put('002.json', add('b'))
  await put('001.json', add('a'))
  const seen: string[] = []
  await createInbox(dir, async r => (seen.push((r as { id: string }).id), true)).drain()
  expect(seen).toEqual(['a', 'b'])
  expect(await readdir(dir)).toEqual([])
})
test('sem confirmação o pedido fica e a ordem é mantida', async () => {
  await put('001.json', add('a'))
  await put('002.json', add('b'))
  const seen: string[] = []
  let ok = false
  const inbox = createInbox(dir, async r => (seen.push((r as { id: string }).id), ok))
  await inbox.drain()
  expect(await readdir(dir)).toEqual(['001.json', '002.json'])
  ok = true
  await inbox.drain()
  expect(seen).toEqual(['a', 'a', 'b'])
  expect(await readdir(dir)).toEqual([])
})
test('inválido é descartado, temporário é ignorado', async () => {
  await put('001.json', '{meio')
  await put('002.json.tmp', add('x'))
  await put('003.json', add('c'))
  const seen: Request[] = []
  await createInbox(dir, async r => (seen.push(r), true)).drain()
  expect(seen).toEqual([add('c')])
  expect(await readdir(dir)).toEqual(['002.json.tmp'])
})
test('chamadas simultâneas não entregam duas vezes', async () => {
  await put('001.json', add('a'))
  let n = 0
  const inbox = createInbox(dir, async () => (n++, await new Promise(r => setTimeout(r, 20)), true))
  await Promise.all([inbox.drain(), inbox.drain(), inbox.drain()])
  expect(n).toBe(1)
})
const state = (event: string) => ({ type: 'state', event, agent: 'agente-01' })
test('nota sem confirmação não segura os avisos de estado', async () => {
  await put('001.json', add('a'))
  await put('002.json', state('Stop'))
  await put('003.json', add('b'))
  const seen: string[] = []
  await createInbox(dir, async r => (seen.push(r.type === 'state' ? r.event : r.id), r.type === 'state')).drain()
  expect(seen).toEqual(['a', 'Stop'])
  expect(await readdir(dir)).toEqual(['001.json', '003.json'])
})
test('arquivo ilegível não segura os outros', async () => {
  await mkdir(join(dir, '001.json'))
  await put('002.json', state('Stop'))
  await createInbox(dir, async () => true).drain()
  expect(await readdir(dir)).toEqual(['001.json'])
})
