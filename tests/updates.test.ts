import { expect, test } from 'vitest'
import { hasRoom, isUpdateUrl, startInstaller } from '../src/main/update-rules'

test('atualização só fala com o GitHub, por https', () => {
  for (const ok of [
    'https://github.com/verezeeee/canto/releases.atom',
    'https://github.com/verezeeee/canto/releases/download/v1.0.0/latest.yml',
    'https://release-assets.githubusercontent.com/x?y=1',
    'https://objects.githubusercontent.com/x'
  ]) expect(isUpdateUrl(ok), ok).toBe(true)
  for (const bad of [
    'http://github.com/verezeeee/canto/releases.atom',
    'https://github.com/outro/canto/releases.atom',
    'https://github.com/verezeeee/canto-falso/releases.atom',
    'https://github.com.exemplo.com/verezeeee/canto/',
    'https://exemplo.com/githubusercontent.com',
    'https://githubusercontent.com.exemplo.com/x',
    'https://github.com@exemplo.com/verezeeee/canto/',
    'file:///c:/x.exe',
    'nada'
  ]) expect(isUpdateUrl(bad), bad).toBe(false)
})
test('endereço de teste só vale quando o pacote foi feito para isso', () => {
  expect(isUpdateUrl('http://127.0.0.1:8123/latest.yml')).toBe(false)
  expect(isUpdateUrl('http://127.0.0.1:8123/latest.yml', 'http://127.0.0.1:8123/')).toBe(true)
  expect(isUpdateUrl('http://127.0.0.1:9000/latest.yml', 'http://127.0.0.1:8123/')).toBe(false)
})
test('instalador que não abre devolve falso, sem derrubar o app', async () => {
  expect(await startInstaller('/caminho/que/nao/existe.exe')).toBe(false)
  expect(await startInstaller('/bin/true')).toBe(true)
})
test('sem espaço não instala: o instalador apaga a versão antiga antes de copiar a nova', async () => {
  const disk = (free: number) => async () => ({ bavail: free / 4096, bsize: 4096 })
  expect(await hasRoom('/', disk(85 * 2 ** 20))).toBe(false)
  expect(await hasRoom('/', disk(3 * 2 ** 30))).toBe(true)
  // Sem conseguir medir, não impede.
  expect(await hasRoom('/', async () => { throw new Error('x') })).toBe(true)
})
