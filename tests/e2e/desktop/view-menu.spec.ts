/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 *
 * @author Michael Polowczuk
 */
import { expect, test } from "@playwright/test";
import { NoteLayoutPreference } from "../../../src/settings/NoteLayoutPreference";
import { launchTestElectronApp, removeTestUserDataDir, TestElectronApp } from "../../utils/e2e/electronApp";

test.describe("View menu", () => {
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

  test("switches between grid and list views", async () => {
    desktopApp = await launchTestElectronApp();
    userDataDir = desktopApp.userDataDir;

    await desktopApp.page.getByRole("button", { name: "Get Started" }).click();
    await expect(desktopApp.page.getByText("You don't have any notes yet!")).toBeVisible();

    await clickViewMenuItem(desktopApp, "listView");

    await expect.poll(() => getMainWindowIsResizable(desktopApp!)).toBe(false);
    await expect.poll(() => getViewMenuItemState(desktopApp!, "listView")).toEqual({ checked: true, label: "List view" });
    await expect.poll(() => getViewMenuItemState(desktopApp!, "gridView")).toEqual({ checked: false, label: "Grid view" });

    await clickViewMenuItem(desktopApp, "gridView");

    await expect.poll(() => getMainWindowIsResizable(desktopApp!)).toBe(true);
    await expect.poll(() => getViewMenuItemState(desktopApp!, "gridView")).toEqual({ checked: true, label: "Grid view" });
    await expect.poll(() => getViewMenuItemState(desktopApp!, "listView")).toEqual({ checked: false, label: "List view" });
  });

  test("unfolds a list note and preserves the expanded state after reloading", async () => {
    desktopApp = await launchTestElectronApp();
    userDataDir = desktopApp.userDataDir;

    await desktopApp.page.getByRole("button", { name: "Get Started" }).click();
    await desktopApp.page.evaluate(async () => {
      await window.api.storage.setNote({
        bgcolor: "yellow",
        content: "Folded list note content",
        createdOn: new Date("2026-12-01T12:00:00.000Z"),
        id: "folded-list-note",
        isFolded: true,
        lastModifiedOn: new Date("2026-12-01T12:00:00.000Z"),
        title: "Folded list note"
      });
    });
    await expect.poll(async () => {
      return desktopApp!.page.evaluate(async () => {
        return (await window.api.storage.getNotes()).find((note) => note.id === "folded-list-note")?.isFolded;
      });
    }).toBe(true);
    await desktopApp.page.evaluate(async (noteLayout) => {
      const settings = await window.api.settings.getSettings();

      if (!settings) {
        throw new Error("Could not load app settings.");
      }

      window.api.settings.setSettings({ ...settings, noteLayout });
    }, NoteLayoutPreference.LIST);
    await expect.poll(async () => {
      return desktopApp!.page.evaluate(async () => (await window.api.settings.getSettings())?.noteLayout);
    }).toBe(NoteLayoutPreference.LIST);
    await desktopApp.page.reload();

    const foldedNoteContent = desktopApp.page.getByText("Folded list note content");
    await expect(foldedNoteContent).toBeVisible();
    const unfoldButton = desktopApp.page.getByTestId("note-list-unfold-button");
    await expect(unfoldButton).toBeVisible();
    await unfoldButton.click();

    await expect(desktopApp.page.getByPlaceholder("Title")).toHaveValue("Folded list note");
    await expect.poll(async () => {
      return desktopApp!.page.evaluate(async () => {
        return (await window.api.storage.getNotes()).find((note) => note.id === "folded-list-note")?.isFolded;
      });
    }).toBe(false);

    await desktopApp.page.reload();
    await expect(desktopApp.page.getByPlaceholder("Title")).toHaveValue("Folded list note");
  });
});

async function clickViewMenuItem(desktopApp: TestElectronApp, menuItemId: string): Promise<void> {
  await desktopApp.app.evaluate(({ BrowserWindow, Menu }, id) => {
    const menuItem = Menu.getApplicationMenu()?.getMenuItemById(id);
    const mainWindow = BrowserWindow.getAllWindows().find((window) =>
      !window.isDestroyed() && window.webContents.getURL().includes("#/main")
    );

    if (!menuItem) {
      throw new Error(`Could not find the ${id} View menu item.`);
    }

    if (!mainWindow) {
      throw new Error("Could not find the main Axion Notes window.");
    }

    mainWindow.focus();
    menuItem.click(undefined as never, undefined as never, undefined as never);
  }, menuItemId);
}

async function getMainWindowIsResizable(desktopApp: TestElectronApp): Promise<boolean | undefined> {
  return desktopApp.app.evaluate(({ BrowserWindow }) => {
    return BrowserWindow.getAllWindows()
      .find((window) => !window.isDestroyed() && window.webContents.getURL().includes("#/main"))
      ?.isResizable();
  });
}

async function getViewMenuItemState(desktopApp: TestElectronApp, menuItemId: string): Promise<{ checked: boolean; label: string } | undefined> {
  return desktopApp.app.evaluate(({ Menu }, id) => {
    const menuItem = Menu.getApplicationMenu()?.getMenuItemById(id);

    return menuItem
      ? { checked: menuItem.checked, label: menuItem.label }
      : undefined;
  }, menuItemId);
}
