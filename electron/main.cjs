const { app, BrowserWindow, ipcMain, net, protocol } = require('electron')
const { promises: fs } = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

protocol.registerSchemesAsPrivileged([{ scheme: 'enden', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }])

const savePath = () => path.join(app.getPath('userData'), 'enden-world.json')

async function createWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#0b1720',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  if (process.env.ENDEN_DEV_URL) await window.loadURL(process.env.ENDEN_DEV_URL)
  else await window.loadURL('enden://app/index.html')
}

app.whenReady().then(() => {
  const bundle = path.join(__dirname, '..', 'dist')
  protocol.handle('enden', (request) => {
    const url = new URL(request.url)
    if (url.host !== 'app') return new Response('Origen desconocido', { status: 404 })
    const file = path.resolve(bundle, '.' + decodeURIComponent(url.pathname))
    const relative = path.relative(bundle, file)
    if (relative.startsWith('..') || path.isAbsolute(relative)) return new Response('Ruta inválida', { status: 400 })
    return net.fetch(pathToFileURL(file).toString())
  })
  ipcMain.handle('enden:load', async () => {
    try { return JSON.parse(await fs.readFile(savePath(), 'utf8')) }
    catch (error) {
      if (error.code === 'ENOENT') return null
      throw error
    }
  })
  let queuedSave = Promise.resolve()
  ipcMain.handle('enden:save', (_event, snapshot) => {
    if (!snapshot || typeof snapshot !== 'object' || !snapshot.world || !snapshot.world.entities) return
    queuedSave = queuedSave.catch(() => {}).then(async () => {
      await fs.mkdir(path.dirname(savePath()), { recursive: true })
      const temporary = savePath() + '.tmp'
      await fs.writeFile(temporary, JSON.stringify(snapshot))
      await fs.rename(temporary, savePath())
    })
    return queuedSave
  })
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
