import type { Scene } from '../shared/types'

export const TOOLS = [
  { type: 'selection', label: 'Selecionar' },
  { type: 'rectangle', label: 'Retângulo' },
  { type: 'diamond', label: 'Losango' },
  { type: 'ellipse', label: 'Elipse' },
  { type: 'arrow', label: 'Seta' },
  { type: 'freedraw', label: 'Lápis' },
  { type: 'text', label: 'Texto' },
  { type: 'eraser', label: 'Borracha' }
] as const

export type ToolType = (typeof TOOLS)[number]['type']

type Element = { isDeleted: boolean; fileId?: string | null }
type View = { scrollX: number; scrollY: number; zoom: { value: number } }

export function toScene(elements: readonly Element[], view: View, files: Record<string, unknown>): Scene {
  const kept = elements.filter(e => !e.isDeleted)
  const used = new Set(kept.map(e => e.fileId))
  return {
    elements: kept,
    appState: { scrollX: view.scrollX, scrollY: view.scrollY, zoom: view.zoom.value },
    files: Object.fromEntries(Object.entries(files).filter(([id]) => used.has(id)))
  }
}

export type Frame = { agentId: string; elementId: string; x: number; y: number; width: number; height: number }
type Box = Omit<Frame, 'agentId' | 'elementId'> & { id: string; angle?: number; isDeleted: boolean; customData?: Record<string, unknown> }

/** Uma peça por agente: cópia feita no Excalidraw não vira segundo terminal. */
export function agentFrames(elements: readonly Box[], known: Set<string>): Frame[] {
  const frames = new Map<string, Frame>()
  for (const { id, isDeleted, customData, x, y, width, height } of elements) {
    const agentId = customData?.agentId
    if (isDeleted || typeof agentId !== 'string' || !known.has(agentId) || frames.has(agentId)) continue
    frames.set(agentId, { agentId, elementId: id, x, y, width, height })
  }
  return [...frames.values()]
}

/** Tamanho de uma letra, em múltiplos do tamanho da fonte. */
export type Cell = { width: number; height: number }
export type Grid = { cols: number; rows: number }
export const FONT_SIZE = 13

export function gridFor(width: number, height: number, cell: Cell): Grid {
  return {
    cols: Math.max(20, Math.floor(width / (FONT_SIZE * cell.width))),
    rows: Math.max(4, Math.floor(height / Math.ceil(FONT_SIZE * cell.height)))
  }
}

/** Maior letra em que a grade inteira cabe. */
export function fitFont(grid: Grid, width: number, height: number, cell: Cell): number {
  let size = Math.floor((width / grid.cols / cell.width) * 4) / 4
  while (size > 4 && grid.rows * Math.ceil(size * cell.height) > height) size -= 0.25
  return size
}

/** Nota adesiva: retângulo do Excalidraw com o conteúdo em `customData`; quem desenha é `StickyCard`. */
export type Sticky = Turned & { id: string; text: string; links: string[]; by?: string }

/** `links`: ids dos agentes ligados por corda. Mesma leitura de `stickies` em notas_mcp.py. */
export function stickiesOf(elements: readonly Box[]): Sticky[] {
  return elements
    .filter(e => !e.isDeleted && e.customData?.sticky === true)
    .map(({ id, x, y, width, height, angle, customData: c }) => ({
      id, x, y, width, height,
      ...(angle && { angle }),
      text: typeof c?.text === 'string' ? c.text : '',
      links: Array.isArray(c?.links) ? c.links.filter(l => typeof l === 'string') : [],
      ...(typeof c?.by === 'string' && { by: c.by })
    }))
}

export type Point = { x: number; y: number }
export type Rect = Point & { width: number; height: number }
/** Retângulo girado em torno do próprio centro, em radianos. */
export type Turned = Rect & { angle?: number }

const middle = (r: Rect): Point => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 })
function turn(p: Point, around: Point, angle: number): Point {
  const [dx, dy, cos, sin] = [p.x - around.x, p.y - around.y, Math.cos(angle), Math.sin(angle)]
  return { x: around.x + dx * cos - dy * sin, y: around.y + dx * sin + dy * cos }
}

/** Nova altura sem mover o canto onde o texto começa: o giro é em torno do centro, que desce ao crescer. */
export function growTo(r: Turned, height: number): Point & { height: number } {
  if (!r.angle) return { x: r.x, y: r.y, height }
  const from = turn(r, middle(r), r.angle)
  const to = turn(r, middle({ ...r, height }), r.angle)
  return { x: r.x + from.x - to.x, y: r.y + from.y - to.y, height }
}
const STEP = 20
/** Espaço para a seta aparecer entre as peças. */
const MARGIN = 40

/** Lugar mais perto de `at` que não encosta em nada; dentro de `view`, se couber. */
export function freeSpot(taken: readonly Rect[], size: { width: number; height: number }, at: Point, view?: Rect): Point {
  const free = (p: Point) =>
    taken.every(t => p.x + size.width + MARGIN <= t.x || p.x >= t.x + t.width + MARGIN || p.y + size.height + MARGIN <= t.y || p.y >= t.y + t.height + MARGIN)
  const inside = (p: Point) =>
    !view || (p.x >= view.x && p.y >= view.y && p.x + size.width <= view.x + view.width && p.y + size.height <= view.y + view.height)
  let fallback: Point | null = null
  for (let ring = 0; ring <= 100; ring++) {
    let best: Point | null = null
    for (let i = -ring; i <= ring; i++) {
      for (let j = -ring; j <= ring; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue
        const p = { x: at.x + i * STEP, y: at.y + j * STEP }
        if (!free(p)) continue
        if (inside(p) && (!best || Math.hypot(i, j) * STEP < Math.hypot(best.x - at.x, best.y - at.y))) best = p
        fallback ??= p
      }
    }
    if (best) return best
  }
  return fallback ?? at
}

/** Pontas da corda: o par mais próximo entre os meios dos lados das duas peças. */
export function cordEnds(a: Turned, b: Turned): [Point, Point] {
  const sides = (r: Turned): Point[] => {
    const { x, y, width: w, height: h, angle } = r
    const points = [{ x: x + w, y: y + h / 2 }, { x, y: y + h / 2 }, { x: x + w / 2, y: y + h }, { x: x + w / 2, y }]
    return angle ? points.map(p => turn(p, middle(r), angle)) : points
  }
  let best: [Point, Point] | null = null
  let least = Infinity
  for (const p of sides(a)) {
    for (const q of sides(b)) {
      const d = Math.hypot(p.x - q.x, p.y - q.y)
      if (d < least) [least, best] = [d, [p, q]]
    }
  }
  return best!
}

export function contains(r: Turned, point: Point, margin = 0): boolean {
  const p = r.angle ? turn(point, middle(r), -r.angle) : point
  return p.x >= r.x - margin && p.x <= r.x + r.width + margin && p.y >= r.y - margin && p.y <= r.y + r.height + margin
}

/** Rolagem e zoom em que tudo cabe na área livre da tela, sem aproximar. Nulo: só caberia abaixo do mínimo. */
export function fitView(boxes: readonly Rect[], area: Rect, zoom: number, least: number): { zoom: number; scrollX: number; scrollY: number } | null {
  const left = Math.min(...boxes.map(b => b.x))
  const top = Math.min(...boxes.map(b => b.y))
  const width = Math.max(...boxes.map(b => b.x + b.width)) - left
  const height = Math.max(...boxes.map(b => b.y + b.height)) - top
  const z = Math.min(zoom, area.width / width, area.height / height)
  if (z < least) return null
  return {
    zoom: z,
    scrollX: (area.x + area.width / 2) / z - left - width / 2,
    scrollY: (area.y + area.height / 2) / z - top - height / 2
  }
}

export const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y

/** Pedaço do conteúdo que a rolagem sempre deixa à vista, em pixels da tela. */
const KEPT = 80
type Scroll = { scrollX: number; scrollY: number }

/**
 * Rolagem corrigida para o conteúdo não sumir da área livre. Nulo: já está bom. Quem já estava além do limite (por ter
 * apagado o que havia perto, por exemplo) não é puxado de volta, só não vai mais longe.
 */
export function keepInView(content: Rect, area: Rect, view: Scroll & { zoom: number }, before: Scroll): Scroll | null {
  const limit = (start: number, size: number, from: number, length: number, now: number, old: number) => {
    const least = (start + KEPT) / view.zoom - from - length
    const most = (start + size - KEPT) / view.zoom - from
    return Math.max(Math.min(least, old), Math.min(Math.max(most, old), now))
  }
  const scrollX = limit(area.x, area.width, content.x, content.width, view.scrollX, before.scrollX)
  const scrollY = limit(area.y, area.height, content.y, content.height, view.scrollY, before.scrollY)
  const same = Math.abs(scrollX - view.scrollX) * view.zoom < 0.5 && Math.abs(scrollY - view.scrollY) * view.zoom < 0.5
  return same ? null : { scrollX, scrollY }
}
