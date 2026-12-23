/**
 * Copyright (c) 2026 SolisWare and contributors.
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
import { showShutdownProgress } from "../windows/shutdownProgress";

function chooseAfterFailure(restarting: boolean): "retry" | "cancel" | "discard" {
  const cancel = translate("cancel");
  const action = translate(restarting ? "restartAnyway" : "quitAnyway");
  const choice = dialog.showMessageBoxSync({
    type: "warning",
    message: translate("quitSaveFailedTitle"),
    detail: translate(restarting ? "restartSaveFailed" : "quitSaveFailed"),
    buttons: [translate("retry"), cancel, action],
    defaultId: 0,
    cancelId: 1
  });
  if (choice !== 2) {
    return choice === 0 ? "retry" : "cancel";
  }

  const confirmation = dialog.showMessageBoxSync({
    type: "warning",
    message: translate(restarting ? "restartWithoutSaving" : "quitWithoutSaving"),
    detail: translate("discardUnsavedChangesWarning"),
    buttons: [cancel, action],
    defaultId: 0,
    cancelId: 0
  });
  return confirmation === 1 ? "discard" : "cancel";
}

/** Keeps the process alive for queued edits, including writes sent as windows close. */
export function registerNoteShutdownGuard(
  notes: NoteService,
  settings: SettingsService,
  reopenWindow: () => void
): (options?: AppRestartOptions) => void {
  let saving = false;
  let discardConfirmed = false;
  let restart: AppRestartOptions | undefined;

  function saveBeforeQuit(event: Electron.Event): boolean {
    if (event.defaultPrevented) {
      restart = undefined;
      discardConfirmed = false;
      return false;
    }
    if (saving) {
      event.preventDefault();
      return false;
    }
    if (discardConfirmed || !notes.hasPendingWrites()) {
      return true;
    }

    event.preventDefault();
    void finishSaving();
    return false;
  }

  async function saveChanges(): Promise<void> {
    let hideProgress: (() => void) | undefined;
    const timer = setTimeout(() => {
      hideProgress = showShutdownProgress(restart ? "restart" : "quit");
    }, 500);
    try {
      if (restart) {
        await settings.waitForPendingSettingsWrite();
      }
      await notes.waitForPendingWrites();
    } finally {
      clearTimeout(timer);
      hideProgress?.();
    }
  }

  async function finishSaving(): Promise<void> {
    saving = true;
    try {
      while (true) {
        try {
          await saveChanges();
          break;
        } catch (error) {
          console.error("Could not save changes before quitting:", error);
          const choice = chooseAfterFailure(Boolean(restart));
          if (choice === "discard") {
            discardConfirmed = true;
            break;
          }
          if (choice === "cancel") {
            restart = undefined;
            if (BrowserWindow.getAllWindows().length === 0) {
              reopenWindow();
            }
            return;
          }
        }
      }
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
    if (!saveBeforeQuit(event)) {
      return;
    }
    discardConfirmed = false;
    if (restart) {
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
