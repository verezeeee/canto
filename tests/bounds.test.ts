import { expect, test } from 'vitest'
import { badgeBounds, contains, panelBounds } from '../src/main/bounds'

const wa = { x: 0, y: 0, width: 1920, height: 1040 }

test('encosta no canto inferior direito', () => {
  expect(badgeBounds(wa)).toEqual({ x: 1864, y: 984, width: 56, height: 56 })
  expect(panelBounds(wa)).toEqual({ x: 920, y: 400, width: 1000, height: 640 })
})
test('ampliada ocupa 90% da área útil, fora a margem', () => {
  expect(panelBounds(wa, true)).toEqual({ x: 152, y: 64, width: 1768, height: 976 })
})
test('limita à área útil e respeita origem deslocada', () => {
  expect(panelBounds({ x: -800, y: 40, width: 800, height: 500 })).toEqual({ x: -800, y: 40, width: 800, height: 500 })
})
test('borda direita e inferior ficam fora', () => {
  const r = { x: 0, y: 0, width: 10, height: 10 }
  expect(contains(r, { x: 9, y: 9 })).toBe(true)
  expect(contains(r, { x: 10, y: 5 })).toBe(false)
  expect(contains(r, { x: 5, y: 10 })).toBe(false)
})
