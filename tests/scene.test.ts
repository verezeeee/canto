import { expect, test } from 'vitest'
import { toScene, TOOLS } from '../src/renderer/scene'

const view = { scrollX: 10, scrollY: -5, zoom: { value: 1.5 } }

test('guarda só o que existe e o que é usado', () => {
  const kept = { id: 'a', isDeleted: false, fileId: 'f1' }
  const scene = toScene([kept, { id: 'b', isDeleted: true, fileId: 'f2' }], view, { f1: 1, f2: 2, f3: 3 })
  expect(scene).toEqual({ elements: [kept], appState: { scrollX: 10, scrollY: -5, zoom: 1.5 }, files: { f1: 1 } })
})
test('oito ferramentas, na ordem', () => {
  expect(TOOLS.map(t => t.label)).toEqual([
    'Selecionar', 'Retângulo', 'Losango', 'Elipse', 'Seta', 'Lápis', 'Texto', 'Borracha'
  ])
  expect(TOOLS.map(t => t.type)).toEqual([
    'selection', 'rectangle', 'diamond', 'ellipse', 'arrow', 'freedraw', 'text', 'eraser'
  ])
})
