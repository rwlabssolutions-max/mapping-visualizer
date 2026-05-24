import { app, shell, BrowserWindow, ipcMain, dialog } from 'electron'
import { join } from 'path'
import { readFileSync, writeFileSync } from 'fs'

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1100,
    minHeight: 720,
    show: false,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  ipcMain.handle('save-project', async (_, data: string) => {
    const { filePath, canceled } = await dialog.showSaveDialog({
      title: 'Save Project',
      defaultPath: 'project.tmv.json',
      filters: [
        { name: 'TMV Project', extensions: ['json'] },
        { name: 'All Files', extensions: ['*'] }
      ]
    })
    if (canceled || !filePath) return { success: false }
    writeFileSync(filePath, data, 'utf-8')
    return { success: true, filePath }
  })

  ipcMain.handle('load-project', async () => {
    const { filePaths, canceled } = await dialog.showOpenDialog({
      title: 'Load Project',
      filters: [{ name: 'TMV Project', extensions: ['json'] }],
      properties: ['openFile']
    })
    if (canceled || filePaths.length === 0) return { success: false }
    const data = readFileSync(filePaths[0], 'utf-8')
    return { success: true, data }
  })

  ipcMain.handle('import-spec', async () => {
    const { filePaths, canceled } = await dialog.showOpenDialog({
      title: 'Import Mapping Spec',
      filters: [
        { name: 'Mapping files', extensions: ['md', 'yaml', 'yml', 'json'] },
        { name: 'All Files', extensions: ['*'] }
      ],
      properties: ['openFile']
    })
    if (canceled || filePaths.length === 0) return { success: false }
    const data = readFileSync(filePaths[0], 'utf-8')
    const ext = filePaths[0].endsWith('.yaml') || filePaths[0].endsWith('.yml') ? 'yaml' : 'md'
    return { success: true, data, ext }
  })

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
