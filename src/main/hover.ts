export const OPEN_MS = 200
export const CLOSE_MS = 400

/** `since`: início da contagem em curso. `entered`: o mouse já esteve no painel. */
export type HoverState = { open: boolean; since: number | null; entered: boolean }
export type HoverInput = { now: number; overBadge: boolean; overPanel: boolean; hold: boolean }

export const closed: HoverState = { open: false, since: null, entered: false }

export const openByShortcut = (): HoverState => ({ open: true, since: null, entered: false })

export function step(s: HoverState, i: HoverInput): HoverState {
  if (!s.open) {
    if (!i.overBadge) return closed
    const since = s.since ?? i.now
    return i.now - since >= OPEN_MS ? { open: true, since: null, entered: true } : { ...s, since }
  }
  if (i.overPanel) return { open: true, since: null, entered: true }
  if (i.hold || !s.entered) return { ...s, since: null }
  const since = s.since ?? i.now
  return i.now - since >= CLOSE_MS ? closed : { ...s, since }
}

export function isHeld(f: { pinned: boolean; dragging: boolean; editing: boolean; focused: boolean }): boolean {
  return f.pinned || f.dragging || (f.editing && f.focused)
}
