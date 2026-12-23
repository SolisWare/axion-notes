/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { resolveSystemTheme, SystemTheme } from "../theme/SystemTheme";
import i18n from "../i18n/i18n";
import { AppVersionConfig } from "../utils/app-version/AppVersionConfig";
import { AppVersionResolver } from "../utils/app-version/AppVersionResolver";
import { type UnlockResult } from "../types/UnlockResult";
import { UserAgent } from "../utils/UserAgent";
import { browserBackupApi } from "./backup/browserBackupApi";
import { browserRestoreApi } from "./backup/browserRestoreApi";
import { settingsApi } from "./storage/settingsApi";
import { storageApi } from "./storage/storageApi";

const noop = () => {};
const unsubscribe = () => {};
const noteSortRequestEventName = "axion-notes:note-sort-request";
const noteSortAppliedEventName = "axion-notes:note-sort-applied";

function getBrowserSystemTheme(): SystemTheme {
  return resolveSystemTheme(window.matchMedia("(prefers-color-scheme: dark)").matches);
}

function getBrowserVersionLabel(): string {
  const appVersionConfig = import.meta.env.VITE_APP_VERSION_CONFIG;
  const webLabel = i18n.t("web");

  if (!appVersionConfig) {
    return webLabel;
  }

  return `${webLabel} ${AppVersionResolver.getShortDisplayVersion(JSON.parse(appVersionConfig) as AppVersionConfig)}`;
}

export function installBrowserApi(): void {
  if (window.api) {
    return;
  }

  window.api = {
    appWindow: {
      onShutdownProgress: () => unsubscribe,
      close: noop,
      readyToShow: noop,
      restart: () => window.location.reload(),
      setAlwaysOnTop: noop,
      setLayout: noop
    },
    backup: browserBackupApi,
    clipboard: {
      trackNoteCopy: noop
    },
    restore: browserRestoreApi,
    storage: storageApi,
    menu: {
      onMenuNewNote: () => unsubscribe,
      onMenuSetNoteLayout: () => unsubscribe,
      onMenuSetNoteSortOrder: () => unsubscribe,
      onMenuResortNotes: () => unsubscribe,
      onMenuShowWelcome: () => unsubscribe,
      onMenuSelectNote: () => unsubscribe,
      onMenuSelectAllNotes: () => unsubscribe,
      onMenuCancelNoteSelection: () => unsubscribe,
      onMenuDeleteAllNotes: () => unsubscribe,
      onMenuRichTextFormat: () => unsubscribe,
      setDeleteAllNotesEnabled: noop,
      setEditSelectionState: noop,
      setNoteSelectionState: noop,
      setRichTextFormatState: noop,
      setNewNoteEnabled: noop
    },
    noteSort: {
      requestSort: () => {
        window.dispatchEvent(new Event(noteSortRequestEventName));
        window.dispatchEvent(new Event(noteSortAppliedEventName));
      },
      onSortRequest: (callback) => {
        const listener = () => callback();
        window.addEventListener(noteSortRequestEventName, listener);

        return () => {
          window.removeEventListener(noteSortRequestEventName, listener);
        };
      },
      onSortApplied: (callback) => {
        const listener = () => callback();
        window.addEventListener(noteSortAppliedEventName, listener);

        return () => {
          window.removeEventListener(noteSortAppliedEventName, listener);
        };
      }
    },
    noteWindow: {
      open: noop,
      onClosed: () => unsubscribe
    },
    security: {
      changePassword: async () => false,
      clearPassword: async () => false,
      disableEncryption: async () => false,
      enableEncryption: async () => false,
      getLockState: async () => ({
        isLocked: false,
        isRecoveryRequired: false
      }),
      getSecurityFolderLocation: async () => "",
      hasPassword: async () => false,
      lock: async () => false,
      onEncryptionProgress: () => unsubscribe,
      onLockStateChange: () => unsubscribe,
      onSecureLockComplete: () => unsubscribe,
      onSecureLockProgress: () => unsubscribe,
      setPassword: async () => false,
      unlock: async (): Promise<UnlockResult> => ({ status: "invalidPassword" as UnlockResult["status"] }),
      verifyPassword: async () => false
    },
    settings: settingsApi,
    version: {
      getShortDisplayVersion: getBrowserVersionLabel
    },
    systemTheme: {
      onThemeChange: (callback) => {
        const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
        const listener = (event: MediaQueryListEvent) => {
          callback(resolveSystemTheme(event.matches));
        };

        callback(getBrowserSystemTheme());
        mediaQuery.addEventListener("change", listener);

        return () => {
          mediaQuery.removeEventListener("change", listener);
        };
      }
    },
    os: {
      isMac: UserAgent.isMac,
      isWindows: UserAgent.isWindows
    }
  };
}
