import { contextBridge, ipcRenderer } from 'electron'

export interface ElectronAPI {
  saveProject: (data: string) => Promise<{ success: boolean; filePath?: string }>
  loadProject: () => Promise<{ success: boolean; data?: string }>
}

contextBridge.exposeInMainWorld('electronAPI', {
  saveProject: (data: string) => ipcRenderer.invoke('save-project', data),
  loadProject: () => ipcRenderer.invoke('load-project')
} satisfies ElectronAPI)
