import { expect, test } from 'vitest'
import { agentFrames, fitFont, gridFor, toScene, TOOLS } from '../src/renderer/scene'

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
test('peças de agente: ignora apagadas, repetidas e as de agente desconhecido', () => {
  const el = (id: string, agentId: string, isDeleted = false) => ({ id, isDeleted, x: 1, y: 2, width: 3, height: 4, customData: { agentId } })
  const frames = agentFrames([el('x', 'a', true), el('1', 'a'), el('2', 'a'), el('3', 'z'), { id: '4', isDeleted: false, x: 0, y: 0, width: 1, height: 1 }], new Set(['a']))
  expect(frames).toEqual([{ agentId: 'a', elementId: '1', x: 1, y: 2, width: 3, height: 4 }])
})
test('colunas e linhas saem do tamanho a 100% e a letra cabe em qualquer zoom', () => {
  const cell = { width: 0.6, height: 1.2 } // por px de fonte
  const g = gridFor(560, 330, cell)
  expect(g).toEqual({ cols: 71, rows: 20 })
  for (const z of [0.6, 0.75, 1, 1.37, 2]) {
    const f = fitFont(g, 560 * z, 330 * z, cell)
    expect(g.cols * f * cell.width).toBeLessThanOrEqual(560 * z)
    expect(g.rows * Math.ceil(f * cell.height)).toBeLessThanOrEqual(330 * z)
    expect(f).toBeGreaterThan(11 * z)
  }
  expect(gridFor(5, 5, cell)).toEqual({ cols: 20, rows: 4 })
})
