import type { Notes, SaveResult } from '../shared/types'

const DELAY_MS = 500

export function createSaver(save: (n: Notes) => Promise<SaveResult>, onWarning: (w: string | null) => void) {
  let pending: Notes | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  async function flush(): Promise<void> {
    clearTimeout(timer)
    const notes = pending
    if (!notes) return
    pending = null
    const result = await save(notes)
    if (!result.ok) pending ??= notes
    onWarning(result.ok ? null : result.warning)
  }

  return {
    change(notes: Notes): void {
      pending = notes
      clearTimeout(timer)
      timer = setTimeout(() => void flush(), DELAY_MS)
    },
    flush
  }
}
