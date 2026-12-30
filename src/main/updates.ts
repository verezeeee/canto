import { app, session } from 'electron'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { NsisUpdater } from 'electron-updater'
import { isUpdateUrl } from './update-rules'

/** Preenchido só ao gerar um pacote de teste; ver electron.vite.config.mts. */
declare const __TEST_FEED__: string

const EVERY_MS = 6 * 60 * 60 * 1000
const FIRST_MS = __TEST_FEED__ ? 1000 : 15_000
/** Esperas depois de falhas seguidas: rede fora, ou antivírus segurando o arquivo recém-baixado. */
const RETRY_MS = __TEST_FEED__ ? [3000, 3000, 3000] : [60_000, 5 * 60_000, 30 * 60_000]

export type Ready = { version: string; file: string }
export type CheckResult = { kind: 'latest' } | { kind: 'downloading'; version: string } | { kind: 'ready'; version: string } | { kind: 'failed' }

/** Procura e baixa versões novas nas releases do GitHub. Instalar é sempre decisão do usuário. */
export function setupUpdates(options: { automatic(): boolean; onReady(ready: Ready): void }) {
  const updater = new NsisUpdater(
    __TEST_FEED__ ? { provider: 'generic', url: __TEST_FEED__ } : { provider: 'github', owner: 'verezeeee', repo: 'canto' }
  )
  updater.logger = null
  updater.autoDownload = true
  updater.autoInstallOnAppQuit = false
  updater.allowPrerelease = false
  updater.allowDowngrade = false
  updater.disableWebInstaller = true
  // Mesma sessão que o electron-updater usa por dentro.
  const { webRequest } = session.fromPartition('electron-updater', { cache: false })
  webRequest.onBeforeRequest((d, done) => done({ cancel: !isUpdateUrl(d.url, __TEST_FEED__) }))
  // Identificador da instalação, para liberar versões aos poucos. Não usamos; que não saia daqui.
  webRequest.onBeforeSendHeaders((d, done) => {
    const kept = Object.entries(d.requestHeaders).filter(([name]) => name.toLowerCase() !== 'x-user-staging-id')
    done({ requestHeaders: Object.fromEntries(kept) })
  })

  let ready: Ready | null = null
  let failures = 0
  let retry: ReturnType<typeof setTimeout> | undefined
  updater.on('error', e => {
    console.error('atualização:', e.message)
    void writeFile(join(app.getPath('userData'), 'atualizacao-erro.txt'), `${new Date().toISOString()} ${e.stack ?? e.message}\n`).catch(() => {})
    const wait = RETRY_MS[failures++]
    clearTimeout(retry)
    if (wait) retry = setTimeout(automatic, wait)
  })
  updater.on('update-downloaded', e => {
    failures = 0
    if (ready?.version === e.version) return
    ready = { version: e.version, file: e.downloadedFile }
    options.onReady(ready)
  })

  const check = async (): Promise<CheckResult> => {
    try {
      const found = await updater.checkForUpdates()
      if (!found?.isUpdateAvailable) {
        failures = 0
        return { kind: 'latest' }
      }
      found.downloadPromise?.catch(() => {})
      const { version } = found.updateInfo
      return { kind: ready?.version === version ? 'ready' : 'downloading', version }
    } catch {
      return { kind: 'failed' }
    }
  }
  const automatic = () => void (options.automatic() && check())
  if (app.isPackaged) {
    setTimeout(automatic, FIRST_MS)
    setInterval(() => {
      failures = 0
      automatic()
    }, EVERY_MS)
  }
  return { check, ready: () => ready }
}
