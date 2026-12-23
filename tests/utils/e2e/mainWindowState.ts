/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { TestElectronApp } from "./electronApp";
import { AppWindowBounds } from "../../../src/settings/AppWindowBounds";

export type TestMainWindowState = {
  bounds: AppWindowBounds;
  isMaximized: boolean;
};

export async function getTestMainWindowState(desktopApp: TestElectronApp): Promise<TestMainWindowState> {
  return desktopApp.app.evaluate(({ BrowserWindow }) => {
    const mainWindow = BrowserWindow.getAllWindows().find((window) => !window.isDestroyed() && !window.webContents.getURL().endsWith("/splash.html"));

    if (!mainWindow) {
      throw new Error("Could not find the main Axion Notes window.");
    }

    const bounds = mainWindow.isMaximized() ? mainWindow.getNormalBounds() : mainWindow.getBounds();

    return {
      bounds,
      isMaximized: mainWindow.isMaximized()
    };
  });
}

export async function setTestMainWindowBounds(desktopApp: TestElectronApp, bounds: AppWindowBounds): Promise<void> {
  await desktopApp.app.evaluate(({ BrowserWindow }, newBounds) => {
    const mainWindow = BrowserWindow.getAllWindows().find((window) => !window.isDestroyed() && !window.webContents.getURL().endsWith("/splash.html"));

    if (!mainWindow) {
      throw new Error("Could not find the main Axion Notes window.");
    }

    mainWindow.setBounds(newBounds);
  }, bounds);
}
