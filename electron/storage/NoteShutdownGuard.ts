/**
 * Copyright (c) 2026 SolisWare.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { app, BrowserWindow, dialog } from "electron";
import { AppRestartOptions } from "../../src/types/AppRestartOptions";
import { translate } from "../utils/electronI18n";
import { suppressMainWindowStateSaveOnClose } from "../windows/mainWindowState";
import { NoteService } from "./NoteService";
import { SettingsService } from "./SettingsService";

/** Keeps the process alive for queued edits, including writes sent as windows close. */
export function registerNoteShutdownGuard(
  notes: NoteService,
  settings: SettingsService,
  reopenWindow: () => void
): (options?: AppRestartOptions) => void {
  let saving = false;
  let restart: AppRestartOptions | undefined;

  function saveBeforeQuit(event: Electron.Event): boolean {
    if (event.defaultPrevented) {
      restart = undefined;
      return false;
    }
    if (saving) {
      event.preventDefault();
      return false;
    }
    if (!notes.hasPendingWrites()) {
      return true;
    }

    event.preventDefault();
    void finishSaving();
    return false;
  }

  async function finishSaving(): Promise<void> {
    saving = true;
    try {
      if (restart) {
        await settings.waitForPendingSettingsWrite();
      }
      await notes.waitForPendingWrites();
    } catch (error) {
      restart = undefined;
      console.error("Could not save changes before quitting:", error);
      if (BrowserWindow.getAllWindows().length === 0) {
        reopenWindow();
      }
      dialog.showErrorBox(translate("quitSaveFailedTitle"), translate("quitSaveFailed"));
      return;
    } finally {
      saving = false;
    }
    app.quit();
  }

  app.on("before-quit", (event) => {
    if (saveBeforeQuit(event) && restart?.preserveMainWindowState) {
      BrowserWindow.getAllWindows().forEach(suppressMainWindowStateSaveOnClose);
    }
  });

  app.on("will-quit", (event) => {
    if (saveBeforeQuit(event) && restart) {
      restart = undefined;
      app.relaunch();
    }
  });

  return (options = {}) => {
    if (saving || restart || notes.getIsStorageMigrationInProgress()) {
      return;
    }
    restart = options;
    void finishSaving();
  };
}
