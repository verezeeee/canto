import { expect, test } from 'vitest'
import { agentFrames, fitFont, freeSpot, gridFor, cordEnds, fitView, keepInView, stickiesOf, toScene, TOOLS } from '../src/renderer/scene'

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

test('notas adesivas: texto, autor e ligações; ignora apagadas e caixas comuns', () => {
  const el = (id: string, customData?: object, isDeleted = false) => ({ id, isDeleted, x: 1, y: 2, width: 3, height: 4, customData })
  const all = [el('1', { sticky: true, text: 'oi', links: ['a', 5, 'b'], by: 'x' }), el('2', { sticky: true }), el('3', { sticky: true }, true), el('4')]
  const at = { x: 1, y: 2, width: 3, height: 4 }
  expect(stickiesOf(all as never)).toEqual([{ id: '1', ...at, text: 'oi', links: ['a', 'b'], by: 'x' }, { id: '2', ...at, text: '', links: [] }])
})
test('lugar livre: o pedido, se vago; senão o mais perto sem encostar', () => {
  const size = { width: 100, height: 100 }
  expect(freeSpot([], size, { x: 5, y: 7 })).toEqual({ x: 5, y: 7 })
  const taken = [{ x: 0, y: 0, width: 300, height: 300 }]
  const spot = freeSpot(taken, size, { x: 100, y: 180 })
  expect(spot.x + 100 <= -20 || spot.x >= 320 || spot.y + 100 <= -20 || spot.y >= 320).toBe(true)
  expect(freeSpot(taken, size, { x: 100, y: 180 }, { x: -200, y: -200, width: 550, height: 550 })).toEqual({ x: -140, y: 180 })
})
test('corda prende no meio dos lados mais próximos', () => {
  const a = { x: 0, y: 0, width: 100, height: 100 }
  expect(cordEnds(a, { x: 300, y: 0, width: 100, height: 100 })).toEqual([{ x: 100, y: 50 }, { x: 300, y: 50 }])
  expect(cordEnds(a, { x: 0, y: 300, width: 100, height: 100 })).toEqual([{ x: 50, y: 100 }, { x: 50, y: 300 }])
  expect(cordEnds(a, { x: -80, y: 50, width: 0, height: 0 })).toEqual([{ x: 0, y: 50 }, { x: -80, y: 50 }])
})
test('enquadrar: afasta o zoom só o necessário e centra na área livre', () => {
  const area = { x: 300, y: 64, width: 600, height: 500 }
  const box = { x: 0, y: 0, width: 600, height: 1000 }
  const v = fitView([box], area, 1, 0.4)!
  expect(v).toEqual({ zoom: 0.5, scrollX: 900, scrollY: 128 })
  expect((box.x + v.scrollX) * v.zoom).toBe(450)
  expect(fitView([{ ...box, height: 100 }], area, 1, 0.4)!.zoom).toBe(1)
  expect(fitView([box], area, 1, 0.6)).toBeNull()
})

test('rolagem para antes de o conteúdo sumir de vista', () => {
  const area = { x: 300, y: 64, width: 800, height: 500 }
  const content = { x: 0, y: 0, width: 400, height: 200 }
  const at = (scrollX: number, scrollY: number, zoom = 1) => ({ scrollX, scrollY, zoom })
  // Dentro do limite nada muda, inclusive com o conteúdo cortado pela borda.
  expect(keepInView(content, area, at(500, 200), at(500, 200))).toBeNull()
  expect(keepInView(content, area, at(-20, 200), at(0, 200))).toBeNull()
  // Longe demais: sobram 80 px do conteúdo na área livre, dos quatro lados.
  expect(keepInView(content, area, at(-9000, -9000), at(500, 200))).toEqual({ scrollX: -20, scrollY: -56 })
  expect(keepInView(content, area, at(9000, 9000), at(500, 200))).toEqual({ scrollX: 1020, scrollY: 484 })
  expect(keepInView(content, area, at(-9000, 200, 0.5), at(500, 200, 0.5))).toEqual({ scrollX: 360, scrollY: 200 })
})
test('quem já estava longe não é puxado, só não vai mais longe', () => {
  const area = { x: 300, y: 64, width: 800, height: 500 }
  const content = { x: 0, y: 0, width: 400, height: 200 }
  const before = { scrollX: 3000, scrollY: 200, zoom: 1 }
  expect(keepInView(content, area, { ...before, scrollX: 2900 }, before)).toBeNull()
  expect(keepInView(content, area, { ...before, scrollX: 3100 }, before)).toEqual({ scrollX: 3000, scrollY: 200 })
})
