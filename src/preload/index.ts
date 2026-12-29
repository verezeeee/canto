import { contextBridge, ipcRenderer } from 'electron'
import type { CantoApi } from '../shared/types'

const api: CantoApi = {
  load: () => ipcRenderer.invoke('load'),
  save: notes => ipcRenderer.invoke('save', notes),
  activity: a => ipcRenderer.send('activity', a),
  requestClose: () => ipcRenderer.send('request-close'),
  onCount: cb => void ipcRenderer.on('count', (_e, n: number) => cb(n)),
  onOpen: cb => void ipcRenderer.on('open', (_e, focusInput: boolean) => cb(focusInput)),
  onClosing: cb => void ipcRenderer.on('closing', () => cb()),
  onFlush: cb => void ipcRenderer.on('flush', () => void cb().then(ok => ipcRenderer.send('flushed', ok)))
}

contextBridge.exposeInMainWorld('canto', api)
