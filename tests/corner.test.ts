import { expect, test } from 'vitest'
import { cornerByKey, isCorner, nearestCorner } from '../src/shared/corner'

test('solta no canto mais próximo', () => {
  const size = { width: 1000, height: 600 }
  expect(nearestCorner({ x: 100, y: 100 }, size)).toBe('top-left')
  expect(nearestCorner({ x: 900, y: 100 }, size)).toBe('top-right')
  expect(nearestCorner({ x: 499, y: 301 }, size)).toBe('bottom-left')
  expect(nearestCorner({ x: 2000, y: 900 }, size)).toBe('bottom-right')
})
test('setas levam ao canto vizinho e param na borda', () => {
  expect(cornerByKey('top-left', 'ArrowRight')).toBe('top-right')
  expect(cornerByKey('top-right', 'ArrowDown')).toBe('bottom-right')
  expect(cornerByKey('bottom-right', 'ArrowLeft')).toBe('bottom-left')
  expect(cornerByKey('top-left', 'ArrowUp')).toBe('top-left')
  expect(cornerByKey('top-left', 'a')).toBe('top-left')
})
test('config estranha não vira canto', () => {
  expect(isCorner('bottom-left')).toBe(true)
  for (const v of ['middle', '', null, 3, {}]) expect(isCorner(v)).toBe(false)
})
