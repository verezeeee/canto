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

const missing = (date: string) => `O arquivo de notas sumiu. Abri a cópia de ${date}.`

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
    await writeFile(tmp, JSON.stringify(notes), { flush: true })
    await retry(() => rename(tmp, main))
  }

  async function fromCopy(): Promise<{ notes: Notes; date: string } | null> {
    for (const name of await listCopies()) {
      const notes = parse(await retry(() => readFile(join(copies, name), 'utf8')).catch(() => ''))
      if (!notes) continue
      await retry(() => copyFile(join(copies, name), main))
      const [, month, day] = COPY.exec(name)!
      return { notes, date: `${day}/${month}` }
    }
    return null
  }

  async function read(): Promise<LoadResult> {
    const body = await readMain()
    const notes = body === null ? null : parse(body)
    if (notes) return { notes, warning: null }
    if (body !== null) await retry(() => rename(main, join(dir, `notas.corrompido-${Date.now()}.json`)))
    const copy = await fromCopy()
    if (copy) return { notes: copy.notes, warning: body === null ? missing(copy.date) : recovered(copy.date) }
    return { notes: emptyNotes(), warning: body === null ? null : NO_COPY }
  }

  /** Leituras e gravações em fila: nunca se cruzam. */
  function enqueue<T>(job: () => Promise<T>): Promise<T> {
    const result = queue.then(job)
    queue = result.catch(() => {})
    return result
  }

  return {
    load: (): Promise<LoadResult> => enqueue(read),
    idle: (): Promise<unknown> => queue,
    save: (notes: Notes): Promise<SaveResult> =>
      enqueue(async (): Promise<SaveResult> => {
        try {
          await mkdir(dir, { recursive: true })
          await dailyCopy().catch(() => {}) // sem cópia do dia, ainda vale gravar
          await write(notes)
          return { ok: true }
        } catch {
          return { ok: false, warning: SAVE_FAILED }
        }
      })
  }
}
