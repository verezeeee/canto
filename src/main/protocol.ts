import { posix } from 'node:path'

export function resolveAsset(root: string, url: string): string | null {
  try {
    const u = new URL(url)
    if (u.protocol !== 'app:' || u.host !== 'canto') return null
    const path = decodeURIComponent(u.pathname)
    if (path.includes('\\') || path.includes('\0') || path.split('/').includes('..')) return null
    return posix.join(root.replaceAll('\\', '/'), path)
  } catch {
    return null
  }
}

export function isAllowed(url: string): boolean {
  return /^(app:\/\/canto\/|devtools:|data:|blob:app:\/\/canto\/)/.test(url)
}
