// The only bridge between the sandboxed renderer and the main process.
// Exposes a fixed set of functions; no Node APIs or raw ipcRenderer.
import { contextBridge, ipcRenderer } from 'electron';
import { CHANNELS, type DesktopApi } from '../main/ipc';

const api: DesktopApi = {
  importSample: (name, bytes) => ipcRenderer.invoke(CHANNELS.importSample, name, bytes),
  openProject: (path) => ipcRenderer.invoke(CHANNELS.openProject, path),
  saveProject: (req) => ipcRenderer.invoke(CHANNELS.saveProject, req),
  autosaveWrite: (text) => ipcRenderer.invoke(CHANNELS.autosaveWrite, text),
  autosaveRecover: () => ipcRenderer.invoke(CHANNELS.autosaveRecover),
  saveWav: (name, bytes) => ipcRenderer.invoke(CHANNELS.saveWav, name, bytes),
  saveMidi: (name, bytes) => ipcRenderer.invoke(CHANNELS.saveMidi, name, bytes),
  saveBeat: (name, code) => ipcRenderer.invoke(CHANNELS.saveBeat, name, code),
  saveStems: (name, files) => ipcRenderer.invoke(CHANNELS.saveStems, name, files),
  appInfo: () => ipcRenderer.invoke(CHANNELS.appInfo),
  showInFolder: (path) => ipcRenderer.invoke(CHANNELS.showInFolder, path),
  kitList: () => ipcRenderer.invoke(CHANNELS.kitList),
  kitDownload: (name) => ipcRenderer.invoke(CHANNELS.kitDownload, name),
  onKitProgress: (cb) => {
    ipcRenderer.on(CHANNELS.kitProgress, (_e, p) => cb(p));
  },
  settingsGet: () => ipcRenderer.invoke(CHANNELS.settingsGet),
  settingsSet: (patch) => ipcRenderer.invoke(CHANNELS.settingsSet, patch),
  folderAdd: () => ipcRenderer.invoke(CHANNELS.folderAdd),
  folderRemove: (path) => ipcRenderer.invoke(CHANNELS.folderRemove, path),
  folderList: () => ipcRenderer.invoke(CHANNELS.folderList),
  folderRead: (folder, file) => ipcRenderer.invoke(CHANNELS.folderRead, folder, file),
  onBeforeClose: (cb) => {
    ipcRenderer.on(CHANNELS.beforeClose, () => cb());
  },
  closeReady: () => ipcRenderer.invoke(CHANNELS.closeReady),
  closePending: () => ipcRenderer.invoke(CHANNELS.closePending),
  launchFile: () => ipcRenderer.invoke(CHANNELS.launchFile),
  onOpenFile: (cb) => {
    ipcRenderer.on(CHANNELS.openFile, (_e, path) => cb(path));
  },
  log: (level, message) => ipcRenderer.invoke(CHANNELS.log, level, message),
  showLog: () => ipcRenderer.invoke(CHANNELS.showLog),
  onUpdateState: (cb) => {
    ipcRenderer.on(CHANNELS.updateState, (_e, s) => cb(s));
  },
  updateGet: () => ipcRenderer.invoke(CHANNELS.updateGet),
  updateCheck: () => ipcRenderer.invoke(CHANNELS.updateCheck),
  updateDownload: () => ipcRenderer.invoke(CHANNELS.updateDownload),
  updateInstall: () => ipcRenderer.invoke(CHANNELS.updateInstall),
};

contextBridge.exposeInMainWorld('bdb', api);
