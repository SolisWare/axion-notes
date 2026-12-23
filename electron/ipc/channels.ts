/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
export const channels = {
  appWindow: {
    close: "appWindow.close",
    onShutdownProgress: "appWindow.onShutdownProgress",
    readyToShow: "appWindow.readyToShow",
    restart: "appWindow.restart",
    setAlwaysOnTop: "appWindow.setAlwaysOnTop",
    setLayout: "appWindow.setLayout"
  },
  backup: {
    createArchive: "backup.createArchive",
    deleteArchive: "backup.deleteArchive",
    getState: "backup.getState",
    initialize: "backup.initialize",
    saveCopy: "backup.saveCopy",
    updateContentSelection: "backup.updateContentSelection"
  },
  clipboard: {
    trackNoteCopy: "clipboard.trackNoteCopy"
  },
  restore: {
    apply: "restore.apply",
    chooseArchive: "restore.chooseArchive",
    getCheckpointState: "restore.getCheckpointState",
    getState: "restore.getState",
    inspect: "restore.inspect",
    onProgress: "restore.onProgress"
  },
  menu: {
    newNote: "menu.newNote",
    setNoteLayout: "menu.setNoteLayout",
    setNoteSortOrder: "menu.setNoteSortOrder",
    resortNotes: "menu.resortNotes",
    showWelcome: "menu.showWelcome",
    selectNote: "menu.selectNote",
    selectAllNotes: "menu.selectAllNotes",
    cancelNoteSelection: "menu.cancelNoteSelection",
    deleteAllNotes: "menu.deleteAllNotes",
    formatRichText: "menu.formatRichText",
    setNewNoteEnabled: "menu.setNewNoteEnabled",
    setDeleteAllNotesEnabled: "menu.setDeleteAllNotesEnabled",
    setEditSelectionState: "menu.setEditSelectionState",
    setNoteSelectionState: "menu.setNoteSelectionState",
    setRichTextFormatState: "menu.setRichTextFormatState"
  },
  noteSort: {
    requestSort: "noteSort.requestSort",
    onSortRequest: "noteSort.onSortRequest",
    onSortApplied: "noteSort.onSortApplied"
  },
  noteWindow: {
    open: "noteWindow.open",
    closed: "noteWindow.closed"
  },
  settings: {
    getSettings: "settings.getSettings",
    getSettingsFolderLocation: "settings.getSettingsFolderLocation",
    setSettings: "settings.setSettings",
    onSettingsChange: "settings.onSettingsChange"
  },
  security: {
    changePassword: "security.changePassword",
    clearPassword: "security.clearPassword",
    disableEncryption: "security.disableEncryption",
    enableEncryption: "security.enableEncryption",
    getSecurityFolderLocation: "security.getSecurityFolderLocation",
    getLockState: "security.getLockState",
    hasPassword: "security.hasPassword",
    lock: "security.lock",
    onEncryptionProgress: "security.onEncryptionProgress",
    onLockStateChange: "security.onLockStateChange",
    onSecureLockComplete: "security.onSecureLockComplete",
    onSecureLockProgress: "security.onSecureLockProgress",
    setPassword: "security.setPassword",
    unlock: "security.unlock",
    verifyPassword: "security.verifyPassword"
  },
  storage: {
    setNote: "storage.setNote",
    setNoteOrder: "storage.setNoteOrder",
    getNotes: "storage.getNotes",
    getNotesWithAccessState: "storage.getNotesWithAccessState",
    getBackupFolderLocation: "storage.getBackupFolderLocation",
    getNotesFolderLocation: "storage.getNotesFolderLocation",
    openAppDataFolder: "storage.openAppDataFolder",
    deleteNote: "storage.deleteNote",
    deleteAllNotes: "storage.deleteAllNotes",
    onNotesChange: "storage.onNotesChange"
  },
  systemTheme: {
    onThemeChange: "systemTheme.onThemeChange"
  }
} as const;
