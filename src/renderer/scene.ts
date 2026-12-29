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
type Box = Omit<Frame, 'agentId' | 'elementId'> & { id: string; isDeleted: boolean; customData?: Record<string, unknown> }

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
