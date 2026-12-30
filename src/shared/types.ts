import type { Agent, AgentState, NotesRequest } from './agents'
import type { Corner } from './corner'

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

export type OpenAgent = Pick<Agent, 'id' | 'name' | 'folder' | 'kind'>
export type OpenResult = { ok: true; agent: Agent } | { ok: false; error: string }
export type AttachResult = 'ok' | 'ended' | 'unreachable'
export type BadgeInfo = { count: number; alert: 'waiting' | 'done' | null }

export type AgentsApi = {
  folders(): Promise<string[]>
  open(a: OpenAgent, cols: number, rows: number): Promise<OpenResult>
  attach(id: string, cols: number, rows: number): Promise<AttachResult>
  write(id: string, data: string): void
  resize(id: string, cols: number, rows: number): void
  /** Falso: não deu para confirmar que acabou. */
  end(id: string): Promise<boolean>
  onData(cb: (id: string, data: string) => void): void
  onState(cb: (id: string, state: AgentState) => void): void
  onDetached(cb: (id: string) => void): void
  onRequest(cb: (r: NotesRequest) => Promise<boolean>): void
}

export type CantoApi = {
  agents: AgentsApi
  expanded(): Promise<boolean>
  setExpanded(on: boolean): void
  corner(): Promise<Corner>
  setCorner(corner: Corner): void
  /** Versão já baixada, pronta para instalar. */
  onUpdate(cb: (version: string) => void): void
  installUpdate(): void
  load(): Promise<LoadResult>
  save(notes: Notes): Promise<SaveResult>
  activity(a: Activity): void
  requestClose(): void
  onBadge(cb: (b: BadgeInfo) => void): void
  onOpen(cb: (focusInput: boolean) => void): void
  onClosing(cb: () => void): void
  onFlush(cb: () => Promise<boolean>): void
}
