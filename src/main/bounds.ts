export type Rect = { x: number; y: number; width: number; height: number }

const BADGE = 56
/** Folha de 960 x 600 mais a margem transparente onde cai a sombra. */
const MARGIN = 40
const PANEL = { width: 1000, height: 640 }

function anchor(wa: Rect, width: number, height: number): Rect {
  const w = Math.min(width, wa.width)
  const h = Math.min(height, wa.height)
  return { x: wa.x + wa.width - w, y: wa.y + wa.height - h, width: w, height: h }
}

export const badgeBounds = (workArea: Rect): Rect => anchor(workArea, BADGE, BADGE)
export function panelBounds(workArea: Rect, expanded = false): Rect {
  if (!expanded) return anchor(workArea, PANEL.width, PANEL.height)
  return anchor(workArea, Math.round(workArea.width * 0.9) + MARGIN, Math.round(workArea.height * 0.9) + MARGIN)
}

export function contains(r: Rect, p: { x: number; y: number }): boolean {
  return p.x >= r.x && p.x < r.x + r.width && p.y >= r.y && p.y < r.y + r.height
}
