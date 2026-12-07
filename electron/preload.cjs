const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('endenDesktop', {
  load: () => ipcRenderer.invoke('enden:load'),
  save: (snapshot) => ipcRenderer.invoke('enden:save', snapshot),
})
