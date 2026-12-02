import { ipcMain, dialog, BrowserWindow } from 'electron'
import path from 'node:path'
import fs from 'node:fs/promises'
import type { MboxFilters } from '../types/ipc.js'
import * as mbox from '../services/MboxService.js'

export function registerIPCHandlers(): void {
  ipcMain.handle('mbox:openDialog', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Open mbox file',
      properties: ['openFile'],
      filters: [
        { name: 'Mbox / mail archive', extensions: ['mbox', 'mbx', 'eml', ''] },
        { name: 'All files', extensions: ['*'] },
      ],
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })

  ipcMain.handle('mbox:parse', async (event, filePath: string) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const { count } = await mbox.parseMbox(filePath, (done) => {
      win?.webContents.send('mbox:progress', done)
    })
    return { filePath, fileName: path.basename(filePath), count }
  })

  // Reopen last session's archive from the on-disk index (no re-parse).
  ipcMain.handle('mbox:restore', () => mbox.restoreLast())

  ipcMain.handle('mbox:query', (_event, filters: MboxFilters) => mbox.query(filters))

  ipcMain.handle('mbox:getMessage', (_event, id: number) => mbox.getMessage(id))

  ipcMain.handle('mbox:getSenders', () => mbox.getSenders())

  ipcMain.handle('mbox:getLabels', () => mbox.getLabels())

  ipcMain.handle('mbox:saveAttachment', async (event, id: number, index: number) => {
    const att = await mbox.getAttachmentContent(id, index)
    if (!att) return null
    const win = BrowserWindow.fromWebContents(event.sender)
    const result = await dialog.showSaveDialog(win!, {
      title: 'Save attachment',
      defaultPath: att.filename,
    })
    if (result.canceled || !result.filePath) return null
    await fs.writeFile(result.filePath, att.content)
    return result.filePath
  })

  ipcMain.handle('mbox:close', () => mbox.close())
}
