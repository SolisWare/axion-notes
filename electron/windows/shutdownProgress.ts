/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { BrowserWindow } from "electron";
import { channels } from "../ipc/channels";
import { isDev } from "../utils/isDev";
import { DEV_SERVER_ORIGIN } from "./routes";
import { getAppIndexFilePath } from "./windowSecurity";

/** Returns a cleanup function for this save attempt only. */
export function showShutdownProgress(action: "quit" | "restart"): () => void {
  const windows = BrowserWindow.getAllWindows().filter((window) => window.isVisible());
  if (windows.length) {
    const send = (state: typeof action | null) => {
      for (const window of windows) {
        if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
          window.webContents.send(channels.appWindow.onShutdownProgress, state);
        }
      }
    };
    send(action);
    return () => send(null);
  }

  // A final beforeunload save can outlive every editor. This window has no
  // preload bridge and renders only the progress dialog, without loading notes.
  const progress = new BrowserWindow({
    width: 480,
    height: 230,
    frame: false,
    show: false,
    resizable: false,
    closable: false,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false }
  });
  const hash = `/shutdown/${action}`;
  const loaded = isDev
    ? progress.loadURL(`${DEV_SERVER_ORIGIN}/#${hash}`)
    : progress.loadFile(getAppIndexFilePath(), { hash });
  loaded.then(() => {
    if (!progress.isDestroyed()) {
      progress.show();
    }
  }).catch((error) => {
    if (!progress.isDestroyed()) {
      console.warn("Could not display shutdown progress:", error);
    }
  });
  return () => {
    if (!progress.isDestroyed()) {
      progress.destroy();
    }
  };
}
