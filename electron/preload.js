const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('healthsyncDesktop', {
  isDesktop: true,
  platform: process.platform,
  getConfig: () => ipcRenderer.invoke('desktop:get-config'),
  getPrinters: () => ipcRenderer.invoke('desktop:get-printers'),
  printSilent: (options = {}) => ipcRenderer.invoke('desktop:print', options),
});
