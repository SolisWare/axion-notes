/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { expect, Locator, Page, test } from "@playwright/test";

const noteTitle = "Web note window";
const initialContent = "Initial note content";
const updatedContent = "Updated in the web note window";

test.describe("Web note window dialog", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());
  });

  test("opens a note in a named dialog, saves edits, and returns to the notes board", async ({ page }) => {
    await openNotesView(page);
    await page.getByRole("button", { name: "New note" }).click();
    await page.getByPlaceholder("Title").fill(noteTitle);
    await page.locator(".ProseMirror").fill(initialContent);

    const note = page.getByPlaceholder("Title").locator("xpath=ancestor::div[contains(@class, 'MuiPaper-root')]");
    await note.click({ button: "right" });
    await expect(page.locator("[data-note-context-menu='true']")).toBeVisible();
    await page.getByText("Open in new window", { exact: true }).click();

    const dialog = page.getByRole("dialog", { name: "Note" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByPlaceholder("Title")).toHaveValue(noteTitle);

    const dialogEditor = dialog.locator(".ProseMirror");
    await expect(dialogEditor).toHaveText(initialContent);
    await replaceEditorText(dialogEditor, updatedContent);
    await dialog.getByRole("button", { name: "Close" }).click();

    await expect(dialog).not.toBeVisible();
    await expect(page.locator(".ProseMirror")).toHaveText(updatedContent);

    await page.reload();

    await expect(page.getByPlaceholder("Title")).toHaveValue(noteTitle);
    await expect(page.locator(".ProseMirror")).toHaveText(updatedContent);
  });

  test("warns about unsaved edits and retries the latest version after storage recovers", async ({ page }) => {
    await openNotesView(page);
    await page.getByRole("button", { name: "New note" }).click();
    const title = page.getByPlaceholder("Title", { exact: true });
    await title.fill(noteTitle);
    await page.evaluate(() => {
      const setItem = Storage.prototype.setItem;
      sessionStorage.setItem("simulateQuotaError", "true");
      Storage.prototype.setItem = function (key, value) {
        if (key.startsWith("solisware.axion-notes.notes.") && sessionStorage.getItem("simulateQuotaError")) {
          throw new DOMException("Storage full", "QuotaExceededError");
        }
        setItem.call(this, key, value);
      };
    });

    await title.click({ button: "right" });
    await page.getByText("Open in new window", { exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Note" });
    await dialog.getByPlaceholder("Title").fill("Unsaved edit");
    await expect(dialog.getByRole("alert")).toBeVisible();
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(title).toHaveValue("Unsaved edit");
    await title.fill("Latest edit");
    const retry = page.getByRole("button", { name: "Retry" });
    await retry.click();
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page.evaluate(() => window.dispatchEvent(new Event("beforeunload", { cancelable: true })))).resolves.toBe(false);

    await page.evaluate(() => sessionStorage.removeItem("simulateQuotaError"));
    await retry.click();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await page.reload();
    await expect(title).toHaveValue("Latest edit");
  });

  test("keeps new notes below pinned notes after reordering and recoloring notes", async ({ page }) => {
    const firstTitle = "First context note";
    const secondTitle = "Second context note";

    await openNotesView(page);
    await page.getByRole("button", { name: "New note" }).click();
    await page.getByPlaceholder("Title").fill(firstTitle);
    await expect.poll(() => page.evaluate(async () => {
      return (await window.api.storage.getNotes()).map((note) => note.title);
    })).toContain(firstTitle);
    await page.getByRole("button", { name: "New note" }).click();
    await page.getByPlaceholder("Title").first().fill(secondTitle);

    const titles = page.getByPlaceholder("Title");
    await expect.poll(() => page.evaluate(async () => {
      return (await window.api.storage.getNotes()).map((note) => note.title);
    })).toEqual(expect.arrayContaining([firstTitle, secondTitle]));
    const secondNoteId = await page.evaluate(async (title) => {
      return (await window.api.storage.getNotes()).find((note) => note.title === title)?.id;
    }, secondTitle);

    if (!secondNoteId) {
      throw new Error("Could not identify the second note in storage.");
    }

    const secondNote = titles.first().locator("xpath=ancestor::div[contains(@class, 'MuiPaper-root')]");
    await secondNote.click({ button: "right" });
    await page.getByRole("menuitem", { name: "Move to bottom" }).click();

    await expect.poll(() => titles.evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value).filter(Boolean)))
      .toEqual([firstTitle, secondTitle]);

    const movedNote = titles.nth(1).locator("xpath=ancestor::div[contains(@class, 'MuiPaper-root')]");
    await movedNote.click({ button: "right" });
    await page.getByRole("radio", { name: "Green" }).click();

    await expect.poll(() => page.evaluate(async (noteId) => {
      const notes = await window.api.storage.getNotes();
      return notes.find((note) => note.id === noteId)?.bgcolor;
    }, secondNoteId)).toBe("green");
    await page.reload();
    await expect(titles.first()).toHaveValue(firstTitle);
    await expect(titles.nth(1)).toHaveValue(secondTitle);

    await titles.first().click({ button: "right" });
    await page.getByRole("menuitem", { name: "Pin note", exact: true }).click();
    await page.getByRole("button", { name: "New note" }).click();
    await expect(titles.nth(1)).toHaveValue("");
    await titles.nth(1).fill("New in custom order");
    await page.reload();
    await expect.poll(() => page.getByPlaceholder("Title").evaluateAll((inputs) => {
      return inputs.map((input) => (input as HTMLInputElement).value).filter(Boolean);
    })).toEqual([firstTitle, "New in custom order", secondTitle]);
  });
});

async function openNotesView(page: Page): Promise<void> {
  await page.goto("/welcome");
  await page.getByRole("button", { name: "Get Started" }).click();
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByText("You don't have any notes yet!")).toBeVisible();
}

async function replaceEditorText(editor: Locator, text: string): Promise<void> {
  await editor.click();
  await editor.press(process.platform === "darwin" ? "Meta+A" : "Control+A");
  await editor.press("Backspace");
  await editor.type(text);
}
