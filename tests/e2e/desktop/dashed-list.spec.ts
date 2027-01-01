/**
 * Copyright (c) 2026-2027 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { expect, Page, test } from "@playwright/test";
import { launchTestElectronApp, removeTestUserDataDir, TestElectronApp } from "../../utils/e2e/electronApp";
import { clickNativeMenuItem } from "../../utils/e2e/electronMenu";
import { selectAllEditorText } from "../../utils/e2e/editor";

test.describe("Dashed lists", () => {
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

  test("applies and preserves dashed-list formatting after reopening a note window", async () => {
    desktopApp = await launchTestElectronApp();
    userDataDir = desktopApp.userDataDir;

    await desktopApp.page.getByRole("button", { name: "Get Started" }).click();
    await clickNativeMenuItem(desktopApp, "newNote");

    const mainEditor = desktopApp.page.locator(".ProseMirror");
    await expect(mainEditor).toBeVisible();
    await mainEditor.fill("Dashed item");
    const noteId = await getNoteId(desktopApp.page, "Dashed item");
    const noteWindow = await openNoteWindow(desktopApp, noteId);
    const noteEditor = noteWindow.locator(".ProseMirror");

    await expect(noteEditor).toBeVisible();
    await selectAllEditorText(noteEditor);
    await clickNativeMenuItem(desktopApp, "formatDashedList");
    await expect(noteEditor.locator("ul[data-list-marker-type='dash']")).toContainText("Dashed item");

    await closeNoteWindow(noteWindow);
    const reopenedNoteWindow = await openNoteWindow(desktopApp, noteId);

    await expect(reopenedNoteWindow.locator(".ProseMirror ul[data-list-marker-type='dash']")).toContainText("Dashed item");
  });
});

async function closeNoteWindow(noteWindow: Page): Promise<void> {
  const closed = noteWindow.waitForEvent("close");
  await noteWindow.evaluate(() => window.api.appWindow.close());
  await closed;
}

async function getNoteId(page: Page, content: string): Promise<string> {
  await expect.poll(async () => page.evaluate(async (noteContent) => {
    const notes = await window.api.storage.getNotes();
    return notes.find((note) => note.content === noteContent)?.id;
  }, content)).not.toBeUndefined();

  return page.evaluate(async (noteContent) => {
    const notes = await window.api.storage.getNotes();
    const noteId = notes.find((note) => note.content === noteContent)?.id;

    if (!noteId) {
      throw new Error("Could not find the saved note.");
    }

    return noteId;
  }, content);
}

async function openNoteWindow(desktopApp: TestElectronApp, noteId: string): Promise<Page> {
  const noteWindowPromise = desktopApp.app.waitForEvent("window");
  await desktopApp.page.evaluate((id) => window.api.noteWindow.open(id), noteId);
  const noteWindow = await noteWindowPromise;

  await noteWindow.waitForLoadState("domcontentloaded");
  return noteWindow;
}
