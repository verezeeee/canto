import { expect, test } from 'vitest'
import { isAllowed, resolveAsset } from '../src/main/protocol'

test('resolve dentro da raiz', () => {
  expect(resolveAsset('/r', 'app://canto/panel.html')).toBe('/r/panel.html')
  expect(resolveAsset('/r', 'app://canto/fonts/a%20b.woff2?x=1')).toBe('/r/fonts/a b.woff2')
})
test('recusa fuga da raiz, outro host e URL malformada', () => {
  expect(resolveAsset('/r', 'app://canto/%2e%2e%2fetc/passwd')).toBeNull()
  expect(resolveAsset('/r', 'app://canto/%2e%2e%2frx/a')).toBeNull()
  expect(resolveAsset('/r', 'app://outro/panel.html')).toBeNull()
  expect(resolveAsset('/r', 'app://canto/%zz')).toBeNull()
})
test('só esquemas internos', () => {
  for (const u of ['app://canto/a.js', 'devtools://x', 'data:text/plain,a', 'blob:app://canto/1']) expect(isAllowed(u)).toBe(true)
  for (const u of ['https://esm.sh/x', 'http://localhost', 'file:///c:/x', 'ws://x', 'app://outro/a']) expect(isAllowed(u)).toBe(false)
})
