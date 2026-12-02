import { contextBridge, ipcRenderer } from 'electron'
import type { ElectronAPI } from './types/ipc.js'

const api: ElectronAPI = {
  mbox: {
    openDialog: () => ipcRenderer.invoke('mbox:openDialog'),
    parse: (filePath: string) => ipcRenderer.invoke('mbox:parse', filePath),
    restore: () => ipcRenderer.invoke('mbox:restore'),
    query: (filters) => ipcRenderer.invoke('mbox:query', filters),
    getMessage: (id: number) => ipcRenderer.invoke('mbox:getMessage', id),
    getSenders: () => ipcRenderer.invoke('mbox:getSenders'),
    getLabels: () => ipcRenderer.invoke('mbox:getLabels'),
    saveAttachment: (id: number, index: number) =>
      ipcRenderer.invoke('mbox:saveAttachment', id, index),
    close: () => ipcRenderer.invoke('mbox:close'),
  },
  onParseProgress: (callback: (done: number) => void) => {
    ipcRenderer.on('mbox:progress', (_event, done: number) => callback(done))
  },
}

contextBridge.exposeInMainWorld('electronAPI', api)
