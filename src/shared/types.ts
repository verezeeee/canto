import type { Agent } from './agents'

/** `by`: nome do agente que criou. */
export type Reminder = { id: string; text: string; done: boolean; by?: string }

export type Scene = {
  elements: unknown[]
  appState: { scrollX: number; scrollY: number; zoom: number }
  files: Record<string, unknown>
}

/** `agents` não existe em notas gravadas até a 0.2.0. */
export type Notes = { version: 1; reminders: Reminder[]; scene: Scene; agents?: Agent[] }
export type LoadResult = { notes: Notes; warning: string | null }
export type SaveResult = { ok: true } | { ok: false; warning: string }

export const emptyNotes = (): Notes => ({
  version: 1,
  reminders: [],
  scene: { elements: [], appState: { scrollX: 0, scrollY: 0, zoom: 1 }, files: {} }
})

export type Activity = { pinned: boolean; dragging: boolean; editing: boolean }

export type CantoApi = {
  load(): Promise<LoadResult>
  save(notes: Notes): Promise<SaveResult>
  activity(a: Activity): void
  requestClose(): void
  onCount(cb: (n: number) => void): void
  onOpen(cb: (focusInput: boolean) => void): void
  onClosing(cb: () => void): void
  onFlush(cb: () => Promise<boolean>): void
}
