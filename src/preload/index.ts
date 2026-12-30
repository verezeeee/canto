import { contextBridge, ipcRenderer } from 'electron'
import type { CantoApi } from '../shared/types'

const api: CantoApi = {
  agents: {
    folders: () => ipcRenderer.invoke('agent-folders'),
    open: (a, cols, rows) => ipcRenderer.invoke('agent-open', a, cols, rows),
    attach: (id, cols, rows) => ipcRenderer.invoke('agent-attach', id, cols, rows),
    write: (id, data) => ipcRenderer.send('agent-write', id, data),
    resize: (id, cols, rows) => ipcRenderer.send('agent-resize', id, cols, rows),
    end: id => ipcRenderer.invoke('agent-end', id),
    onData: cb => void ipcRenderer.on('agent-data', (_e, id, data) => cb(id, data)),
    onState: cb => void ipcRenderer.on('agent-state', (_e, id, state) => cb(id, state)),
    onDetached: cb => void ipcRenderer.on('agent-detached', (_e, id) => cb(id)),
    onRequest: cb =>
      void ipcRenderer.on('request', (_e, channel: string, r) =>
        void cb(r).then(ok => ipcRenderer.send(channel, ok), () => ipcRenderer.send(channel, false))
      )
  },
  expanded: () => ipcRenderer.invoke('expanded'),
  setExpanded: on => ipcRenderer.send('set-expanded', on),
  corner: () => ipcRenderer.invoke('corner'),
  setCorner: corner => ipcRenderer.send('set-corner', corner),
  onUpdate: cb => void ipcRenderer.on('update', (_e, version: string) => cb(version)),
  installUpdate: () => ipcRenderer.send('install-update'),
  load: () => ipcRenderer.invoke('load'),
  save: notes => ipcRenderer.invoke('save', notes),
  activity: a => ipcRenderer.send('activity', a),
  requestClose: () => ipcRenderer.send('request-close'),
  onBadge: cb => void ipcRenderer.on('badge', (_e, b) => cb(b)),
  onOpen: cb => void ipcRenderer.on('open', (_e, focusInput: boolean) => cb(focusInput)),
  onClosing: cb => void ipcRenderer.on('closing', () => cb()),
  onFlush: cb => void ipcRenderer.on('flush', () => void cb().then(ok => ipcRenderer.send('flushed', ok)))
}

contextBridge.exposeInMainWorld('canto', api)
