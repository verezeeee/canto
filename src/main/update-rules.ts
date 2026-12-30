import { spawn } from 'node:child_process'
import { statfs } from 'node:fs/promises'

const REPO = '/verezeeee/canto/'

/** Endereços que a atualização pode acessar. `testFeed` só existe em pacotes de teste. */
export function isUpdateUrl(url: string, testFeed = ''): boolean {
  if (testFeed && url.startsWith(testFeed)) return true
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return false
  }
  if (u.protocol !== 'https:' || u.port) return false
  return (u.hostname === 'github.com' && u.pathname.startsWith(REPO)) || u.hostname.endsWith('.githubusercontent.com')
}

/** Abre o instalador sem pedir privilégio de administrador: se o Windows ou o antivírus barrar, fica barrado. */
export function startInstaller(file: string): Promise<boolean> {
  return new Promise(resolve => {
    const child = spawn(file, ['--updated'], { detached: true, stdio: 'ignore' })
    child.once('error', () => resolve(false))
    child.once('spawn', () => {
      child.unref()
      resolve(true)
    })
  })
}

/** O pacote, os arquivos extraídos e a cópia final somam perto de 1 GB. */
const ROOM = 1.5 * 2 ** 30

/** O instalador remove a versão antiga antes de copiar a nova: disco cheio no meio deixaria o usuário sem o app. */
export async function hasRoom(path: string, measure: (path: string) => Promise<{ bavail: number; bsize: number }> = statfs): Promise<boolean> {
  try {
    const { bavail, bsize } = await measure(path)
    return bavail * bsize >= ROOM
  } catch {
    return true
  }
}
