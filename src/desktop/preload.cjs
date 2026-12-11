const { contextBridge, ipcRenderer } = require("electron");
const service = ipcRenderer.sendSync("translator-local-service");
if (service) contextBridge.exposeInMainWorld("__vnRevivalLocalBridge", service);

contextBridge.exposeInMainWorld("__coc1Movie", {
  confirm: token => ipcRenderer.invoke("coc1-movie-ready", token),
  rollBack: token => ipcRenderer.send("coc1-movie-failed", token)
});
