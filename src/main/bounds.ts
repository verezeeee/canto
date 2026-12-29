export type Rect = { x: number; y: number; width: number; height: number }

const BADGE = 56
const PANEL = { width: 960, height: 600 }

function anchor(wa: Rect, width: number, height: number): Rect {
  const w = Math.min(width, wa.width)
  const h = Math.min(height, wa.height)
  return { x: wa.x + wa.width - w, y: wa.y + wa.height - h, width: w, height: h }
}

export const badgeBounds = (workArea: Rect): Rect => anchor(workArea, BADGE, BADGE)
export const panelBounds = (workArea: Rect): Rect => anchor(workArea, PANEL.width, PANEL.height)

export function contains(r: Rect, p: { x: number; y: number }): boolean {
  return p.x >= r.x && p.x < r.x + r.width && p.y >= r.y && p.y < r.y + r.height
}
