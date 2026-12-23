/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { expect, Page, test } from "@playwright/test";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

test.describe("Web backup restore", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());
  });

  test("adds backup notes by default when current notes exist", async ({ page }) => {
    await openNotesView(page);
    await page.getByRole("button", { name: "New note" }).click();
    await page.getByPlaceholder("Title").fill("Current note");
    await page.locator(".ProseMirror").fill("Current content");

    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("button", { name: "Backups" }).click();

    const fileChooserPromise = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Restore backup…" }).click();
    const fileChooser = await fileChooserPromise;
    await fileChooser.setFiles({
      buffer: createBackupArchive(),
      mimeType: "application/zip",
      name: "axion-notes-backup.zip"
    });

    const restoreDialog = page.getByRole("dialog", { name: "Restore backup…" });
    await expect(restoreDialog).toBeVisible();
    await expect(restoreDialog.getByText("This backup contains 1 notes.")).toBeVisible();
    await expect(restoreDialog.getByRole("radio", { name: "Add backup notes" })).toBeChecked();
    await restoreDialog.getByRole("button", { name: "Restore backup…" }).click();

    const confirmationDialog = page.getByRole("dialog", { name: "Restore backup…" });
    await expect(confirmationDialog).toHaveAccessibleDescription("This replaces data according to the selected restore options. Axion Notes will restart when the restore is complete.");
    await confirmationDialog.getByRole("button", { name: "Restore backup…" }).click();

    await expect(page.getByRole("button", { name: /Current note/ }).getByPlaceholder("Title")).toHaveValue("Current note");
    const noteTitles = page.getByPlaceholder("Title");
    await expect(noteTitles).toHaveCount(2);
    await expect.poll(() => noteTitles.evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value))).toEqual(
      expect.arrayContaining(["Current note", "Restored note"])
    );
    await expect(page.locator(".ProseMirror").filter({ hasText: "Restored content" })).toBeVisible();
  });

  test("downloads a backup archive containing current notes and browser-safe preferences", async ({ page }) => {
    await openNotesView(page);
    await page.getByRole("button", { name: "New note" }).click();
    await page.getByPlaceholder("Title").fill("Downloaded note");
    await page.locator(".ProseMirror").fill("Downloaded content");

    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("button", { name: "Backups" }).click();
    await page.getByRole("button", { name: "Set up backups" }).click();
    await page.getByRole("dialog", { name: "Backup Options" }).getByRole("button", { name: "Save" }).click();

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download backup" }).click();
    const download = await downloadPromise;
    const stream = await download.createReadStream();

    if (!stream) {
      throw new Error("Could not read the downloaded backup archive.");
    }

    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.from(chunk));
    }

    const archiveEntries = unzipSync(Buffer.concat(chunks));
    const manifest = JSON.parse(strFromU8(archiveEntries["manifest.json"])) as Record<string, unknown>;
    const notes = JSON.parse(strFromU8(archiveEntries["notes.json"])) as Array<Record<string, unknown>>;

    expect(download.suggestedFilename()).toMatch(/^axion-notes-backup-.+\.zip$/);
    expect(manifest).toMatchObject({
      contentSelection: { appSettings: true, mainWindowState: false },
      source: "web",
      version: 1
    });
    expect(notes).toEqual([expect.objectContaining({ content: "Downloaded content", title: "Downloaded note" })]);
    expect(Object.hasOwn(archiveEntries, "app-preferences.json")).toBe(true);
    expect(Object.hasOwn(archiveEntries, "main-window-state.json")).toBe(false);
  });
});

function createBackupArchive(): Buffer {
  const files = {
    "manifest.json": strToU8(JSON.stringify({
      version: 1,
      createdAt: "2026-11-07T12:00:00.000Z",
      contentSelection: { appSettings: false, mainWindowState: false }
    })),
    "notes.json": strToU8(JSON.stringify([{
      bgcolor: "yellow",
      content: "Restored content",
      createdOn: "2026-11-07T10:00:00.000Z",
      id: "restored-note",
      lastModifiedOn: "2026-11-07T11:00:00.000Z",
      title: "Restored note"
    }])),
    "note-order.json": strToU8(JSON.stringify(["restored-note"]))
  };

  return Buffer.from(zipSync(files));
}

async function openNotesView(page: Page): Promise<void> {
  await page.goto("/welcome");
  await page.getByRole("button", { name: "Get Started" }).click();
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByText("You don't have any notes yet!")).toBeVisible();
}
