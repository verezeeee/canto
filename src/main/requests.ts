import { readFile, readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { parseRequest, type Request } from '../shared/agents'

/** Entrega os pedidos em ordem. O arquivo só some depois de `deliver` confirmar. */
export function createInbox(dir: string, deliver: (r: Request) => Promise<boolean>) {
  let running: Promise<void> | null = null

  async function run(): Promise<void> {
    const names = (await readdir(dir)).filter(n => n.endsWith('.json')).sort()
    for (const name of names) {
      const file = join(dir, name)
      const request = parseRequest(await readFile(file, 'utf8'))
      if (request && !(await deliver(request))) return
      await rm(file, { force: true })
    }
  }

  return {
    /** Erro de leitura (arquivo preso) deixa o resto para a próxima passada. */
    drain(): Promise<void> {
      running ??= run()
        .catch(() => {})
        .finally(() => (running = null))
      return running
    }
  }
}
