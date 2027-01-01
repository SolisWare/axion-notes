/**
 * Copyright (c) 2027 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { expect, Page } from "@playwright/test";
import type { TestElectronApp } from "./electronApp";

export async function clickNativeMenuItem(desktopApp: TestElectronApp, menuItemId: string): Promise<void> {
  await expect.poll(() => desktopApp.app.evaluate(({ Menu }, id) => {
    const item = Menu.getApplicationMenu()?.getMenuItemById(id);
    if (!item?.enabled) {
      return false;
    }

    item.click(undefined as never, undefined as never, undefined as never);
    return true;
  }, menuItemId), { message: `Waiting for menu item "${menuItemId}" to be enabled` }).toBe(true);
}

export async function openWindowFromMenu(desktopApp: TestElectronApp, menuItemId: string): Promise<Page> {
  const [page] = await Promise.all([
    desktopApp.app.waitForEvent("window"),
    clickNativeMenuItem(desktopApp, menuItemId)
  ]);
  await page.waitForLoadState("domcontentloaded");
  return page;
}

export function openSettings(desktopApp: TestElectronApp): Promise<Page> {
  return openWindowFromMenu(desktopApp, "settings");
}
