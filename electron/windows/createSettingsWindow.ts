/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { BrowserWindow } from "electron";
import * as path from "path";
import { isDev } from "../utils/isDev";
import { getAppIconPath, getWindowIconPath } from "../utils/appIcon";
import { isMac } from "../utils/Platform";
import { translate } from "../utils/electronI18n";
import { dev, production } from "./routes";
import { blockProductionDevTools } from "../utils/devTools";
import { getAppIndexFilePath, getAppWindowWebPreferences, registerWindowNavigationGuards } from "./windowSecurity";
import { ElectronWindowId } from "../../src/types/ElectronWindowId";

let settingsWindow: BrowserWindow | null = null;

function focusSettingsWindow(window: BrowserWindow): void {
  if (window.isMinimized()) {
    window.restore();
  }

  window.show();
  window.moveTop();
  window.focus();
}

export function createSettingsWindow(): BrowserWindow {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    focusSettingsWindow(settingsWindow);
    return settingsWindow;
  }

  const windowTitle = `Axion Notes — ${translate("settings")}`;

  const createdSettingsWindow = new BrowserWindow({
    width: 730,
    height: 572,
    minWidth: 600,
    minHeight: 420,
    show: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    autoHideMenuBar: true,
    icon: isMac ? getAppIconPath() : getWindowIconPath(),
    title: windowTitle,
    webPreferences: getAppWindowWebPreferences(path.join(__dirname, "../preload/preload.js"))
  });
  settingsWindow = createdSettingsWindow;

  createdSettingsWindow.setMenu(null);
  createdSettingsWindow.setMenuBarVisibility(false);
  blockProductionDevTools(createdSettingsWindow);
  registerWindowNavigationGuards(createdSettingsWindow, { allowedFilePaths: [getAppIndexFilePath()] });

  createdSettingsWindow.once("ready-to-show", () => {
    createdSettingsWindow.show();
  });

  createdSettingsWindow.on("closed", () => {
    if (settingsWindow === createdSettingsWindow) {
      settingsWindow = null;
    }
  });

  createdSettingsWindow.on("page-title-updated", (event) => {
    event.preventDefault();
    createdSettingsWindow.setTitle(windowTitle);
  });

  if (isDev) {
    createdSettingsWindow.loadURL(dev(ElectronWindowId.SETTINGS));
  } else {
    createdSettingsWindow.loadFile(...production(ElectronWindowId.SETTINGS));
  }

  return createdSettingsWindow;
}

export function closeSettingsWindow(): void {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.close();
  }
}
