const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  platform: process.platform,
  saveVault: (data) => ipcRenderer.invoke('lifelog:save-vault', data),
  loadVault: () => ipcRenderer.invoke('lifelog:load-vault'),
  saveAttachment: (id, data) => ipcRenderer.invoke('lifelog:save-attachment', { id, data }),
  loadAttachment: (id) => ipcRenderer.invoke('lifelog:load-attachment', id),
  deleteAttachment: (id) => ipcRenderer.invoke('lifelog:delete-attachment', id),
  getStorageInfo: () => ipcRenderer.invoke('lifelog:get-storage-info'),
  openStorageFolder: () => ipcRenderer.invoke('lifelog:open-storage-folder'),
  saveAutoBackup: (opts) => ipcRenderer.invoke('lifelog:save-auto-backup', opts),
  openAutoBackupFolder: () => ipcRenderer.invoke('lifelog:open-auto-backup-folder'),
  openTimerPopout: () => ipcRenderer.invoke('lifelog:open-timer-popout'),
  focusMainWindow: () => ipcRenderer.invoke('lifelog:focus-main-window'),
  hideMainWindow: () => ipcRenderer.invoke('lifelog:hide-main-window'),

  // Native SQLite operations
  dbInit: () => ipcRenderer.invoke('lifelog:db-init'),
  dbLoadAll: () => ipcRenderer.invoke('lifelog:db-load-all'),
  dbSaveRow: (table, row) => ipcRenderer.invoke('lifelog:db-save-row', { table, row }),
  dbDeleteRow: (table, id) => ipcRenderer.invoke('lifelog:db-delete-row', { table, id }),
  dbBatchSave: (table, rows) => ipcRenderer.invoke('lifelog:db-batch-save', { table, rows }),
  dbReconcile: (table, activeIds, idCol) => ipcRenderer.invoke('lifelog:db-reconcile', { table, activeIds, idCol }),
  dbWipeAll: () => ipcRenderer.invoke('lifelog:db-wipe-all'),
  dbExportBackup: () => ipcRenderer.invoke('lifelog:db-export-backup'),
  dbImportBackup: () => ipcRenderer.invoke('lifelog:db-import-backup'),

  // Same-WiFi Direct LAN Sync IPC
  lanSyncStart: () => ipcRenderer.invoke('lifelog:lan-sync-start'),
  lanSyncStop: () => ipcRenderer.invoke('lifelog:lan-sync-stop'),
  lanSyncStatus: () => ipcRenderer.invoke('lifelog:lan-sync-status'),
  lanSyncPushDelta: (payload) => ipcRenderer.invoke('lifelog:lan-sync-push-delta', payload),
  lanSyncPullIncoming: () => ipcRenderer.invoke('lifelog:lan-sync-pull-incoming'),
});
