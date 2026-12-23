/**
 * Copyright (c) 2023-2026 SolisWare and contributors.
 * 
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { app, BrowserWindow, dialog, Menu, session } from "electron";
import * as path from "path";
import { createMenubar } from "./menu";
import { channels } from "./ipc/channels";
import { isDev } from "./utils/isDev";
import { isMac } from './utils/Platform';
import * as fs from 'node:fs';
import appVersionConfig from "../app-version-config.json";
import { AppVersionResolver } from "../src/utils/app-version/AppVersionResolver";
import { createMainWindow } from "./windows/createMainWindow";
import { saveMainWindowState } from "./windows/mainWindowState";
import { closeNoteWindows } from "./windows/createNoteWindow";
import { closeSettingsWindow } from "./windows/createSettingsWindow";
import { createSplashWindow } from "./windows/createSplashWindow";
import { getAppIconPath } from "./utils/appIcon";
import { registerIpcHandlers } from "./ipc/registerIpcHandlers";
import { setElectronLanguage, translate } from "./utils/electronI18n";
import { AppSettings } from "../src/settings/AppSettings";
import { NoteLayoutPreference } from "../src/settings/NoteLayoutPreference";
import { defaultAppSettings } from "../src/settings/defaultSettings";
import { resolvePreferredSupportedLanguageCode } from "../src/i18n/languageConfig";
import { resolvePreferredDateFormat } from "../src/utils/dt-formatter/dateFormatConfig";
import { resolvePreferredTimeFormat } from "../src/utils/dt-formatter/timeFormatConfig";
import { BruteForceProtectionService } from "./security/BruteForceProtectionService";
import { EncryptionKeyService } from "./security/EncryptionKeyService";
import { EncryptionService } from "./security/EncryptionService";
import { LockMarkerService } from "./security/LockMarkerService";
import { LockStateService } from "./security/LockStateService";
import { PasswordService } from "./security/PasswordService";
import { NoteService } from "./storage/NoteService";
import { BackupService } from "./storage/BackupService";
import { BackupArchiveService } from "./storage/BackupArchiveService";
import { BackupStateStorage } from "./storage/BackupStateStorage";
import { BackupArchiveReader } from "./storage/BackupArchiveReader";
import { RestoreService } from "./storage/RestoreService";
import { RestoreStateStorage } from "./storage/RestoreStateStorage";
import { RestoreCheckpointService } from "./storage/RestoreCheckpointService";
import { ClipboardPrivacyService } from "./security/ClipboardPrivacyService";
import { registerClipboardPrivacyShutdown } from "./security/clipboardPrivacyShutdown";
import { registerStorageMigrationGuard } from "./storage/StorageMigrationGuard";
import { registerNoteShutdownGuard } from "./storage/NoteShutdownGuard";
import { SettingsService } from "./storage/SettingsService";

if (process.env.AXION_NOTES_E2E_USER_DATA_DIR) {
  app.setPath("userData", process.env.AXION_NOTES_E2E_USER_DATA_DIR);
}

const appDir = path.join(app.getPath("userData"));
const appDataDir = path.join(appDir, 'data');
const appBackupDir = path.join(appDir, 'backup');
const appSecurityDir = path.join(appDir, 'security');
const appSettingsDir = path.join(appDir, 'settings');
const appSettingsFilePath = path.join(appSettingsDir, 'app-settings.json');
const lockMarkerPath = path.join(appDir, '.lock');
const encryptionRecordPath = path.join(appSecurityDir, 'encryption.json');
const mainWindowStateFilePath = path.join(appSettingsDir, 'main-window-state.json');
const bruteForceProtectionRecordPath = path.join(appSecurityDir, 'brute-force-protection.json');
const passwordRecordPath = path.join(appSecurityDir, 'password.json');
let currentSettings: AppSettings | undefined;
let lockStateService: LockStateService | undefined;
let mainWindow: BrowserWindow | undefined;
let settingsService: SettingsService | undefined;

async function loadAppSettings(settingsService: SettingsService, refreshFromDisk = false): Promise<{ settings: AppSettings; hasSettingsFile: boolean }> {
  const settings = refreshFromDisk
    ? await settingsService.refreshSettings()
    : await settingsService.getSettings();

  return {
    settings: {
      ...defaultAppSettings,
      ...settings,
      ...(!settings ? {
        dateFormat: resolvePreferredDateFormat([app.getLocale()]),
        language: resolvePreferredSupportedLanguageCode([app.getLocale()]),
        timeFormat: resolvePreferredTimeFormat([app.getLocale()])
      } : {})
    },
    hasSettingsFile: Boolean(settings)
  };
}

// Create the 'data' directory if it doesn't exist.
if (!fs.existsSync(appDataDir)) {
  fs.mkdirSync(appDataDir, { recursive: true });
}
// Create the 'settings' directory if it doesn't exist.
if (!fs.existsSync(appSettingsDir)) {
  fs.mkdirSync(appSettingsDir, { recursive: true });
}
// Create the 'security' directory if it doesn't exist.
if (!fs.existsSync(appSecurityDir)) {
  fs.mkdirSync(appSecurityDir, { recursive: true });
}

// Load variables from ".env" file and merge with "process.env"
// FOR DEV MODE ONLY!
if (isDev) {
  // Load dotenv only in development so production packages do not require it.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  require("dotenv").config();
}

app.on("web-contents-created", (_event, contents) => {
  contents.on("will-attach-webview", (event) => {
    event.preventDefault();
  });
});

function registerSessionSecurityHandlers(): void {
  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });
}

function installApplicationMenu(): void {
  Menu.setApplicationMenu(createMenubar({
    onLockNotes: () => {
      lockStateService?.lock().catch((err) => {
        console.warn("Failed to lock notes from menu:", err);
      });
    },
    onSecureLock: () => {
      lockStateService?.secureLock().then((didSecureLock) => {
        if (!didSecureLock) {
          return;
        }

        BrowserWindow.getAllWindows().forEach((window) => {
          if (!window.webContents.isDestroyed()) {
            window.webContents.send(channels.security.onSecureLockComplete);
          }
        });
      }).catch((err) => {
        console.warn("Failed to securely lock notes from menu:", err);
        dialog.showErrorBox(translate("secureLock"), translate("secureLockFailed"));
      });
    }
  }));
}

// This method is called when Electron has finished the initialization
// and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.on("ready", async () => {
  registerSessionSecurityHandlers();

  settingsService = new SettingsService(appSettingsFilePath);
  const { settings: initialSettings, hasSettingsFile } = await loadAppSettings(settingsService);

  currentSettings = initialSettings;
  await setElectronLanguage(initialSettings.language);
  const bruteForceProtectionService = new BruteForceProtectionService(bruteForceProtectionRecordPath);
  const encryptionService = new EncryptionService();
  const encryptionKeyService = new EncryptionKeyService(encryptionService);
  const lockMarkerService = new LockMarkerService(lockMarkerPath);
  const noteService = new NoteService(appDataDir, encryptionRecordPath, encryptionService, encryptionKeyService);
  const backupStateStorage = new BackupStateStorage(appBackupDir);
  const backupService = new BackupService(backupStateStorage);
  const backupArchiveService = new BackupArchiveService(
    appBackupDir,
    backupStateStorage,
    noteService,
    settingsService,
    mainWindowStateFilePath,
    () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        saveMainWindowState(mainWindow, mainWindowStateFilePath);
      }
    }
  );
  const backupArchiveReader = new BackupArchiveReader();
  const restoreStateStorage = new RestoreStateStorage(appBackupDir);
  const restoreCheckpointService = new RestoreCheckpointService(appBackupDir, backupArchiveService, backupArchiveReader);
  const restoreService = new RestoreService(noteService, settingsService, restoreStateStorage, mainWindowStateFilePath, undefined, undefined, undefined, restoreCheckpointService);
  const clipboardPrivacyService = new ClipboardPrivacyService(
    undefined,
    undefined,
    undefined,
    getClipboardClearDelayMilliseconds
  );
  clipboardPrivacyService.applyClearDelay(initialSettings.clipboardClearDelay);
  registerStorageMigrationGuard(noteService);
  const restart = registerNoteShutdownGuard(noteService, settingsService, reopenMainWindow);
  registerClipboardPrivacyShutdown(clipboardPrivacyService);
  const passwordService = new PasswordService(passwordRecordPath);
  lockStateService = new LockStateService(passwordService, bruteForceProtectionService, lockMarkerService, noteService);

  await lockStateService.initialize(initialSettings);
  lockStateService.onLockStateChange((lockState) => {
    if (lockState.isLocked) {
      if (currentSettings?.clearCopiedTextOnLockEnabled) {
        clipboardPrivacyService.clearTrackedNoteCopy();
      }

      closeNoteWindows();
      closeSettingsWindow();
    }
  });

  if (!hasSettingsFile) {
    settingsService.setSettings(initialSettings);
  }

  installApplicationMenu();

  if (isMac) {
    app.dock?.setIcon(getAppIconPath());
  }

  const splashWindow = createSplashWindow();

  registerIpcHandlers({
    appDir,
    appBackupDir,
    backupArchiveService,
    backupArchiveReader,
    clipboardPrivacyService,
    backupService,
    appDataDir,
    appSecurityDir,
    lockStateService,
    mainWindowStateFilePath,
    noteService,
    onSettingsChange: (settings: AppSettings) => {
      currentSettings = settings;
    },
    passwordService,
    restart,
    restoreService,
    restoreCheckpointService,
    restoreStateStorage,
    settingsService
  });
  mainWindow = createMainWindow({
    mainWindowStateFilePath,
    initialNoteLayout: currentSettings?.noteLayout ?? NoteLayoutPreference.GRID,
    lockStateService,
    splashWindow
  });
});

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (!isMac) {
    app.quit();
  }
});

// On macOS it's common to re-create a window in the app 
// when the dock icon is clicked and there are no other windows opened.
app.on('activate', reopenMainWindow);

async function reopenMainWindow(): Promise<void> {
  if (BrowserWindow.getAllWindows().length === 0) {
    if (!lockStateService || !settingsService) {
      return;
    }

    let settings = currentSettings ?? (await loadAppSettings(settingsService)).settings;

    if (settings.lockScreenEnabled || lockStateService.getIsLocked()) {
      settings = (await loadAppSettings(settingsService, true)).settings;
      currentSettings = settings;

      await lockStateService.refreshLockState(settings);
    }

    const splashWindow = createSplashWindow();

    mainWindow = createMainWindow({
      mainWindowStateFilePath,
      initialNoteLayout: settings.noteLayout,
      lockStateService,
      splashWindow
    });
  }
}

function getClipboardClearDelayMilliseconds(clearDelay: number): number {
  const e2eClearDelay = process.env.AXION_NOTES_E2E_CLIPBOARD_CLEAR_DELAY_MS;
  const e2eClearDelayMilliseconds = e2eClearDelay ? Number(e2eClearDelay) : undefined;

  if (process.env.AXION_NOTES_E2E_USER_DATA_DIR
      && Number.isFinite(e2eClearDelayMilliseconds)
      && e2eClearDelayMilliseconds! >= 0) {
    return e2eClearDelayMilliseconds!;
  }

  return clearDelay * 1_000;
}

// "About" dialog window customization
app.setAboutPanelOptions({
  applicationName: "Axion Notes",
  applicationVersion: AppVersionResolver.getCombinedVersion(appVersionConfig),
  ...(AppVersionResolver.getAboutVersion(appVersionConfig) ? { version: AppVersionResolver.getAboutVersion(appVersionConfig) } : {}),
  authors: [
    "SolisWare"
  ],
  copyright: "Copyright © 2023-2026 SolisWare and contributors.\nAll rights reserved."
});
