export const CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const
/** Canto do painel em que ficam os lembretes. */
export type Corner = (typeof CORNERS)[number]

export const isCorner = (v: unknown): v is Corner => CORNERS.includes(v as Corner)

/** Canto mais próximo de um ponto do painel. */
export const nearestCorner = (p: { x: number; y: number }, size: { width: number; height: number }): Corner =>
  `${p.y < size.height / 2 ? 'top' : 'bottom'}-${p.x < size.width / 2 ? 'left' : 'right'}`

/** Canto vizinho na direção da seta. Outras teclas não mudam nada. */
export function cornerByKey(corner: Corner, key: string): Corner {
  const [row, side] = corner.split('-')
  if (key === 'ArrowUp' || key === 'ArrowDown') return `${key === 'ArrowUp' ? 'top' : 'bottom'}-${side}` as Corner
  if (key === 'ArrowLeft' || key === 'ArrowRight') return `${row}-${key === 'ArrowLeft' ? 'left' : 'right'}` as Corner
  return corner
}
