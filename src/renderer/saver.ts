import type { Notes, SaveResult } from '../shared/types'

const DELAY_MS = 500

export function createSaver(save: (n: Notes) => Promise<SaveResult>, onWarning: (w: string | null) => void) {
  let pending: Notes | null = null
  let running: Promise<boolean> | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  async function drain(): Promise<boolean> {
    while (pending) {
      const notes = pending
      pending = null
      const result = await save(notes)
      onWarning(result.ok ? null : result.warning)
      if (!result.ok && !pending) {
        pending = notes
        return false
      }
    }
    return true
  }

  /** Grava o que falta, uma versão por vez. Falso: a última versão não chegou ao disco. */
  function flush(): Promise<boolean> {
    clearTimeout(timer)
    running ??= drain().finally(() => (running = null))
    return running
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
