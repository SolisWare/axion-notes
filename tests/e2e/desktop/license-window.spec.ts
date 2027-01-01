/**
 * Copyright (c) 2026-2027 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { expect, test } from "@playwright/test";
import { launchTestElectronApp, removeTestUserDataDir, TestElectronApp } from "../../utils/e2e/electronApp";
import { clickNativeMenuItem, openWindowFromMenu } from "../../utils/e2e/electronMenu";

test.describe("License window", () => {
  let desktopApp: TestElectronApp | undefined;
  let userDataDir: string | undefined;

  test.afterEach(async () => {
    await desktopApp?.close();
    desktopApp = undefined;

    if (userDataDir) {
      await removeTestUserDataDir(userDataDir);
      userDataDir = undefined;
    }
  });

  test("opens the native license window from Help and reuses it", async () => {
    desktopApp = await launchTestElectronApp();
    userDataDir = desktopApp.userDataDir;

    const licenseWindow = await openWindowFromMenu(desktopApp, "viewLicense");
    await expect(licenseWindow.getByRole("heading", { name: "Axion Notes License Notice" })).toBeVisible();

    await clickNativeMenuItem(desktopApp, "viewLicense");
    await expect.poll(() => getOpenLicenseWindowCount(desktopApp!)).toBe(1);
  });
});

async function getOpenLicenseWindowCount(desktopApp: TestElectronApp): Promise<number> {
  return desktopApp.app.evaluate(({ BrowserWindow }) => {
    return BrowserWindow.getAllWindows().filter((window) => {
      return !window.isDestroyed() && window.webContents.getURL().includes("#/license");
    }).length;
  });
}
