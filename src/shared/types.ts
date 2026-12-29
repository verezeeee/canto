export type Reminder = { id: string; text: string; done: boolean }

export type Scene = {
  elements: unknown[]
  appState: { scrollX: number; scrollY: number; zoom: number }
  files: Record<string, unknown>
}

export type Notes = { version: 1; reminders: Reminder[]; scene: Scene }
export type LoadResult = { notes: Notes; warning: string | null }
export type SaveResult = { ok: true } | { ok: false; warning: string }

export const emptyNotes = (): Notes => ({
  version: 1,
  reminders: [],
  scene: { elements: [], appState: { scrollX: 0, scrollY: 0, zoom: 1 }, files: {} }
})
