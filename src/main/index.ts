import { app, BrowserWindow, dialog, globalShortcut, ipcMain, Menu, protocol, screen, session, Tray } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { isCorner, type Corner } from '../shared/corner'
import { openCount } from '../shared/reminders'
import type { Activity, BadgeInfo, Notes } from '../shared/types'
import { setupAgents } from './agents'
import { badgeBounds, contains, panelBounds } from './bounds'
import { closeByUser, closed, focusLost, isHeld, openByShortcut, step, type HoverState } from './hover'
import { isAllowed, resolveAsset } from './protocol'
import { createStore } from './store'

const POLL_MS = 50
const FOLD_MS = 180
const FLUSH_LIMIT_MS = 1000
const SHORTCUT = 'Control+Alt+N'
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json'
}
const resource = (name: string) => join(__dirname, '../../resources', name)

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }
])

if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => openPanel(true))
  void app.whenReady().then(start)
} else {
  app.quit()
}

let badge: BrowserWindow
let panel: BrowserWindow
let tray: Tray
let state: HoverState = closed
let activity: Activity = { pinned: false, dragging: false, editing: false }
let hiding: ReturnType<typeof setTimeout> | undefined
let badgeInfo: BadgeInfo = { count: 0, alert: null }
let agents: ReturnType<typeof setupAgents> | undefined
let quitting = false
let focusOnLoad = false

const configFile = () => join(app.getPath('userData'), 'config.json')

type Config = { hideInCapture: boolean; expanded: boolean; corner: Corner }

function readConfig(): Config {
  const base: Config = { hideInCapture: true, expanded: false, corner: 'top-left' }
  try {
    return { ...base, ...JSON.parse(readFileSync(configFile(), 'utf8')) }
  } catch {
    return base
  }
}

function writeConfig(part: Partial<Config>): void {
  writeFileSync(configFile(), JSON.stringify({ ...readConfig(), ...part }))
}

function setHidden(hidden: boolean): void {
  for (const w of [badge, panel]) w.setContentProtection(hidden)
}

function makeWindow(page: string, focusable: boolean): BrowserWindow {
  const w = new BrowserWindow({
    show: false,
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    focusable,
    title: 'Canto',
    icon: resource('icon.png'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  })
  w.setAlwaysOnTop(true, 'screen-saver')
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  w.webContents.on('will-navigate', e => e.preventDefault())
  w.webContents.on('render-process-gone', () => !quitting && w.webContents.reload())
  w.on('close', e => {
    if (quitting) return
    e.preventDefault()
    if (w === panel) closePanel(closeByUser())
  })
  void w.loadURL(`app://canto/${page}`)
  return w
}

function place(): void {
  const { workArea } = screen.getPrimaryDisplay()
  badge.setBounds(badgeBounds(workArea))
  panel.setBounds(panelBounds(workArea, readConfig().expanded))
}

function openPanel(focus: boolean): void {
  if (!panel) return
  agents?.seen()
  if (focus) state = openByShortcut()
  focusOnLoad = focus
  clearTimeout(hiding)
  hiding = undefined
  if (focus) {
    panel.show()
    panel.focus()
  } else {
    panel.showInactive()
  }
  panel.webContents.send('open', focus)
  badge.hide()
}

function closePanel(next: HoverState): void {
  state = next
  if (hiding || !panel.isVisible()) return
  panel.webContents.send('closing')
  hiding = setTimeout(() => {
    hiding = undefined
    // blur() ativa a próxima janela da pilha. Fora do "sempre no topo", ela é o programa anterior,
    // e não a barra de tarefas.
    const returnFocus = panel.isFocused()
    if (returnFocus) {
      panel.setAlwaysOnTop(false)
      panel.blur()
    }
    panel.hide()
    if (returnFocus) panel.setAlwaysOnTop(true, 'screen-saver')
    badge.showInactive()
  }, FOLD_MS)
}

function tick(): void {
  const cursor = screen.getCursorScreenPoint()
  const wasOpen = state.open
  state = step(state, {
    now: Date.now(),
    overBadge: contains(badge.getBounds(), cursor),
    overPanel: contains(panel.getBounds(), cursor),
    hold: isHeld({ ...activity, focused: panel.isFocused() })
  })
  if (state.open && !wasOpen) openPanel(false)
  if (!state.open && wasOpen) closePanel(state)
}

function updateBadge(part: Partial<BadgeInfo>): void {
  badgeInfo = { ...badgeInfo, ...part }
  if (!badge.isDestroyed()) badge.webContents.send('badge', badgeInfo)
}

/** O atalho também fecha: dentro de um terminal, Esc vai para o agente. */
function togglePanel(): void {
  if (state.open && panel.isFocused()) closePanel(closeByUser())
  else openPanel(true)
}

function buildTray(shortcutOk: boolean): void {
  tray = new Tray(resource('tray.png'))
  tray.setToolTip('Canto')
  tray.on('click', () => openPanel(true))
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: shortcutOk ? 'Abrir' : 'Abrir (atalho Ctrl+Alt+N em uso)', click: () => openPanel(true) },
      { type: 'separator' },
      {
        label: 'Ocultar no compartilhamento',
        type: 'checkbox',
        checked: readConfig().hideInCapture,
        click: item => {
          setHidden(item.checked)
          writeConfig({ hideInCapture: item.checked })
        }
      },
      {
        label: 'Iniciar com o Windows',
        type: 'checkbox',
        enabled: app.isPackaged,
        checked: app.isPackaged && app.getLoginItemSettings().openAtLogin,
        click: item => app.setLoginItemSettings({ openAtLogin: item.checked })
      },
      { type: 'separator' },
      { label: 'Sair', click: () => app.quit() }
    ])
  )
}

/** Falso: a última mudança não foi gravada. */
function flushPanel(): Promise<boolean> {
  return new Promise(resolve => {
    const limit = setTimeout(() => resolve(true), FLUSH_LIMIT_MS)
    ipcMain.once('flushed', (_e, ok: boolean) => {
      clearTimeout(limit)
      resolve(ok)
    })
    panel.webContents.send('flush')
  })
}

function confirmLoss(): boolean {
  const choice = dialog.showMessageBoxSync({
    type: 'warning',
    title: 'Canto',
    message: 'Não consegui salvar a última mudança.',
    detail: 'Se sair agora, ela se perde.',
    buttons: ['Voltar', 'Sair sem salvar'],
    defaultId: 0,
    cancelId: 0
  })
  return choice === 1
}

function start(): void {
  // O menu padrão do Electron traz Ctrl+R, que recarregaria a página e perderia o rascunho.
  Menu.setApplicationMenu(null)
  const store = createStore(app.getPath('userData'))
  const root = join(__dirname, '../renderer')

  protocol.handle('app', async req => {
    const path = resolveAsset(root, req.url)
    if (!path) return new Response(null, { status: 403 })
    try {
      return new Response(new Uint8Array(await readFile(path)), {
        headers: { 'content-type': MIME[extname(path)] ?? 'application/octet-stream' }
      })
    } catch {
      return new Response(null, { status: 404 })
    }
  })
  session.defaultSession.webRequest.onBeforeRequest((d, done) => done({ cancel: !isAllowed(d.url) }))
  session.defaultSession.setPermissionRequestHandler((_w, permission, done) =>
    done(permission === 'clipboard-sanitized-write')
  )

  ipcMain.handle('load', async () => {
    const result = await store.load()
    updateBadge({ count: openCount(result.notes.reminders) })
    agents?.loaded(result.notes)
    // A página pode ter carregado depois de o painel abrir.
    if (state.open) panel.webContents.send('open', focusOnLoad)
    return result
  })
  ipcMain.handle('save', (_e, notes: Notes) => {
    updateBadge({ count: openCount(notes.reminders) })
    return store.save(notes)
  })
  ipcMain.on('activity', (_e, a: Activity) => (activity = a))
  ipcMain.handle('expanded', () => readConfig().expanded)
  ipcMain.on('set-expanded', (_e, on: boolean) => {
    writeConfig({ expanded: on === true })
    place()
  })
  ipcMain.handle('corner', () => {
    const { corner } = readConfig()
    return isCorner(corner) ? corner : 'top-left'
  })
  ipcMain.on('set-corner', (_e, corner: unknown) => isCorner(corner) && writeConfig({ corner }))
  ipcMain.on('request-close', () => closePanel(closeByUser()))

  badge = makeWindow('badge.html', false)
  panel = makeWindow('panel.html', true)
  badge.webContents.on('did-finish-load', () => badge.webContents.send('badge', badgeInfo))
  agents = setupAgents({
    userData: app.getPath('userData'),
    scripts: resource('wsl'),
    page: () => panel.webContents,
    panelOpen: () => panel.isVisible(),
    onAlert: alert => updateBadge({ alert })
  })
  setHidden(readConfig().hideInCapture)
  place()
  badge.showInactive()
  for (const e of ['display-metrics-changed', 'display-added', 'display-removed'] as const) {
    screen.on(e as 'display-added', place)
  }

  buildTray(globalShortcut.register(SHORTCUT, togglePanel))
  const poll = setInterval(tick, POLL_MS)

  panel.on('blur', () => (state = focusLost(state)))
  panel.on('query-session-end', () => panel.webContents.send('flush'))
  let leaving = false
  app.on('before-quit', e => {
    if (quitting) return
    e.preventDefault()
    if (leaving) return
    leaving = true
    void flushPanel().then(async ok => {
      await store.idle()
      leaving = false
      if (!ok && !confirmLoss()) return
      // Janelas serão destruídas: nada mais pode tocar nelas.
      quitting = true
      clearInterval(poll)
      clearTimeout(hiding)
      badge.hide()
      panel.hide()
      agents?.stop()
      tray.destroy()
      // Tudo já foi gravado, e as sessões seguem no WSL. app.exit() trava no desmonte nativo do terminal
      // enquanto o vigia do WSL vive; no Windows, kill encerra o processo na hora.
      process.kill(process.pid)
    })
  })
  app.on('will-quit', () => globalShortcut.unregisterAll())
}
