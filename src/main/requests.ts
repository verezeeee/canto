import { readFile, readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { parseRequest, type Request } from '../shared/agents'

/** Entrega os pedidos em ordem. O arquivo só some depois de `deliver` confirmar. */
export function createInbox(dir: string, deliver: (r: Request) => Promise<boolean>) {
  let running: Promise<void> | null = null

  async function run(): Promise<void> {
    const names = (await readdir(dir)).filter(n => n.endsWith('.json')).sort()
    let notesBlocked = false
    for (const name of names) {
      const file = join(dir, name)
      try {
        const request = parseRequest(await readFile(file, 'utf8'))
        if (request && request.type !== 'state') {
          // Pedidos de nota mantêm a ordem entre si; avisos de estado não esperam por eles.
          if (notesBlocked) continue
          if (!(await deliver(request))) {
            notesBlocked = true
            continue
          }
        } else if (request) await deliver(request)
        await rm(file, { force: true })
      } catch {
        // arquivo preso: fica para a próxima passada
      }
    }
  }

  return {
    drain(): Promise<void> {
      running ??= run()
        .catch(() => {})
        .finally(() => (running = null))
      return running
    }
  }
}
