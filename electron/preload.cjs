const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  platform: process.platform,
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximizeWindow: () => ipcRenderer.invoke('window:toggle-maximize'),
  isWindowMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  onMaximizedChange: (callback) => {
    const listener = (_event, isMax) => callback(isMax);
    ipcRenderer.on('window:maximized-change', listener);
    return () => ipcRenderer.removeListener('window:maximized-change', listener);
  },
  openImageDialog: () => ipcRenderer.invoke('dialog:open-image'),
  saveImageDialog: (payload) => ipcRenderer.invoke('dialog:save-image', payload),
  readClipboardImage: () => ipcRenderer.invoke('clipboard:read-image'),
  getPendingOpenFiles: () => ipcRenderer.invoke('app:get-pending-open-files'),
  onOpenFile: (callback) => {
    const listener = (_event, file) => callback(file);
    ipcRenderer.on('app:open-file', listener);
    return () => ipcRenderer.removeListener('app:open-file', listener);
  },
  notifyRendererReady: () => ipcRenderer.send('app:renderer-ready'),
});
