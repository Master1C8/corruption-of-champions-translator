const { contextBridge, ipcRenderer } = require("electron");
const service = ipcRenderer.sendSync("translator-local-service");
if (service) contextBridge.exposeInMainWorld("__vnRevivalLocalBridge", service);
