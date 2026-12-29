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
