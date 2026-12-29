import { copyFile, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { emptyNotes, type LoadResult, type Notes, type SaveResult } from '../shared/types'

const KEEP = 7
const COPY = /^notas-\d{4}-(\d{2})-(\d{2})\.json$/

const NO_COPY =
  'O arquivo de notas estava danificado e não havia cópia. O original está guardado na pasta do Canto.'
const SAVE_FAILED = 'Não consegui salvar. Vou tentar de novo na próxima mudança.'
const recovered = (date: string) =>
  `O arquivo de notas estava danificado. Abri a cópia de ${date} e guardei o original na pasta do Canto.`

const hasCode = (e: unknown, ...codes: string[]) => codes.includes((e as NodeJS.ErrnoException)?.code ?? '')

/** Antivírus e indexador do Windows seguram o arquivo por instantes. */
async function retry<T>(fn: () => Promise<T>): Promise<T> {
  for (let left = 2; ; left--) {
    try {
      return await fn()
    } catch (e) {
      if (left === 0 || !hasCode(e, 'EPERM', 'EBUSY', 'EACCES')) throw e
      await new Promise(r => setTimeout(r, 50))
    }
  }
}

function parse(body: string): Notes | null {
  try {
    const n = JSON.parse(body)
    const ok = n?.version === 1 && Array.isArray(n.reminders) && Array.isArray(n.scene?.elements)
    if (!ok) return null
    const base = emptyNotes().scene
    return { ...n, scene: { ...base, ...n.scene, appState: { ...base.appState, ...n.scene.appState } } }
  } catch {
    return null
  }
}

function localDay(): string {
  const d = new Date()
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
}

export function createStore(dir: string, today: () => string = localDay) {
  const main = join(dir, 'notas.json')
  const tmp = `${main}.tmp`
  const copies = join(dir, 'copias')
  let queue: Promise<unknown> = Promise.resolve()
  let copiedOn = ''

  async function listCopies(): Promise<string[]> {
    try {
      return (await readdir(copies)).filter(n => COPY.test(n)).sort().reverse()
    } catch (e) {
      if (hasCode(e, 'ENOENT')) return []
      throw e
    }
  }

  async function readMain(): Promise<string | null> {
    try {
      return await retry(() => readFile(main, 'utf8'))
    } catch (e) {
      if (hasCode(e, 'ENOENT')) return null
      throw e
    }
  }

  async function dailyCopy(): Promise<void> {
    const day = today()
    if (copiedOn === day) return
    const name = `notas-${day}.json`
    const existing = await listCopies()
    if (!existing.includes(name)) {
      const body = await readMain()
      if (body === null || !parse(body)) return
      await mkdir(copies, { recursive: true })
      await writeFile(join(copies, name), body)
    }
    copiedOn = day
    for (const old of (await listCopies()).slice(KEEP)) await rm(join(copies, old), { force: true })
  }

  async function write(notes: Notes): Promise<void> {
    await writeFile(tmp, JSON.stringify(notes))
    await retry(() => rename(tmp, main))
  }

  return {
    async load(): Promise<LoadResult> {
      const body = await readMain()
      if (body === null) return { notes: emptyNotes(), warning: null }
      const notes = parse(body)
      if (notes) return { notes, warning: null }

      await retry(() => rename(main, join(dir, `notas.corrompido-${Date.now()}.json`)))
      for (const name of await listCopies()) {
        const copy = parse(await readFile(join(copies, name), 'utf8').catch(() => ''))
        if (!copy) continue
        await copyFile(join(copies, name), main)
        const [, month, day] = COPY.exec(name)!
        return { notes: copy, warning: recovered(`${day}/${month}`) }
      }
      return { notes: emptyNotes(), warning: NO_COPY }
    },

    save(notes: Notes): Promise<SaveResult> {
      const job = queue.then(async (): Promise<SaveResult> => {
        try {
          await mkdir(dir, { recursive: true })
          await dailyCopy().catch(() => {}) // sem cópia do dia, ainda vale gravar
          await write(notes)
          return { ok: true }
        } catch {
          return { ok: false, warning: SAVE_FAILED }
        }
      })
      queue = job
      return job
    }
  }
}
