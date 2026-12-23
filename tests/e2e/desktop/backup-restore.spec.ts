/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { expect, Page, test } from "@playwright/test";
import * as fs from "node:fs";
import path from "node:path";
import { createBrowserBackupArchive } from "../../../src/browser/backup/browserBackupArchive";
import { BackupSource } from "../../../src/types/BackupSource";
import { NoteType } from "../../../src/types/NoteType";
import { BackupArchiveReader } from "../../../electron/storage/BackupArchiveReader";
import { launchTestElectronApp, removeTestUserDataDir, TestElectronApp } from "../../utils/e2e/electronApp";
import { getTestMainWindowState, setTestMainWindowBounds } from "../../utils/e2e/mainWindowState";

const backupFileName = "axion-notes-backup.zip";
const archivedNote: NoteType = {
  bgcolor: "yellow",
  content: "This note is included in the archive.",
  createdOn: new Date("2026-11-07T10:00:00.000Z"),
  id: "backup-restore-archived-note",
  lastModifiedOn: new Date("2026-11-07T10:00:00.000Z"),
  title: "Archived E2E note"
};
const laterNote: NoteType = {
  bgcolor: "indigo",
  content: "This note was created after the archive.",
  createdOn: new Date("2026-11-07T11:00:00.000Z"),
  id: "backup-restore-later-note",
  lastModifiedOn: new Date("2026-11-07T11:00:00.000Z"),
  title: "Later E2E note"
};
const backupWindowBounds = { height: 640, width: 900, x: 40, y: 60 };

test.describe("Backup restore", () => {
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

  test("replaces later notes with the selected managed backup", async () => {
    desktopApp = await launchTestElectronApp();
    userDataDir = desktopApp.userDataDir;

    await desktopApp.page.getByRole("button", { name: "Get Started" }).click();
    await setNote(desktopApp.page, archivedNote);
    await expectNotes(desktopApp.page, [archivedNote]);

    const settingsPage = await openSettings(desktopApp);
    await settingsPage.getByRole("button", { name: "Backups" }).click();
    await setUpBackups(settingsPage);
    await settingsPage.getByRole("button", { name: "Create backup" }).click();
    await expect(settingsPage.getByRole("status")).toHaveText("Backup created");

    await setNote(desktopApp.page, laterNote);
    await expectNotes(desktopApp.page, [archivedNote, laterNote]);

    const archivePath = path.join(userDataDir, "backup", backupFileName);
    await configureRestoreArchive(desktopApp, archivePath);
    await preventRestartForInspection(desktopApp);

    await settingsPage.getByRole("button", { name: "Restore backup…" }).click();

    const reviewDialog = settingsPage.getByRole("dialog", { name: "Restore backup…" }).filter({
      has: settingsPage.getByRole("radio", { name: "Replace current notes" })
    });
    await expect(reviewDialog.getByRole("radio", { name: "Add backup notes" })).toBeChecked();
    await expect(reviewDialog.getByRole("radio", { name: "Restore backup preferences" })).toBeChecked();
    await expect(reviewDialog.getByRole("button", { name: "Restore backup…" })).toBeEnabled();
    await reviewDialog.getByRole("radio", { name: "Replace current notes" }).check();
    await reviewDialog.getByRole("radio", { name: "Restore backup preferences" }).check();
    await expect(reviewDialog.getByRole("radio", { name: "Replace current notes" })).toBeChecked();
    await expect(reviewDialog.getByRole("radio", { name: "Restore backup preferences" })).toBeChecked();
    await reviewDialog.getByRole("button", { name: "Restore backup…" }).click();
    await expect(reviewDialog).toBeHidden();

    const confirmationDialog = settingsPage.getByRole("dialog", { name: "Restore backup…" }).filter({
      hasText: "This replaces data according to the selected restore options."
    });
    await confirmationDialog.getByRole("button", { name: "Restore backup…" }).click();

    await expect.poll(() => settingsPage.evaluate(async () => window.api.restore.getState())).toMatchObject({
      lastRestoredAt: expect.any(String),
      version: 1
    });
    await expectNotes(desktopApp.page, [archivedNote]);
    await expect(settingsPage.getByRole("button", { name: "Restore checkpoint…" })).toBeVisible();
    await preventRestartForInspection(desktopApp);
    await settingsPage.getByRole("button", { name: "Restore checkpoint…" }).click();
    await settingsPage.getByRole("dialog", { name: "Restore checkpoint…" }).getByRole("button", { name: "Restore checkpoint…" }).click();

    await expectNotes(desktopApp.page, [archivedNote, laterNote]);
  });

  test("captures current main-window bounds in a backup without requiring an app restart", async () => {
    desktopApp = await launchTestElectronApp();
    userDataDir = desktopApp.userDataDir;

    await desktopApp.page.getByRole("button", { name: "Get Started" }).click();
    await setTestMainWindowBounds(desktopApp, backupWindowBounds);
    const currentWindowState = await getTestMainWindowState(desktopApp);

    const settingsPage = await openSettings(desktopApp);
    await settingsPage.getByRole("button", { name: "Backups" }).click();
    await setUpBackups(settingsPage);
    await settingsPage.getByRole("button", { name: "Create backup" }).click();
    await expect(settingsPage.getByRole("status")).toHaveText("Backup created");

    await expect(new BackupArchiveReader().readArchive(path.join(userDataDir, "backup", backupFileName))).resolves.toMatchObject({
      mainWindowState: currentWindowState
    });
  });

  test("saves a copy of the managed backup and deletes only the managed archive", async () => {
    desktopApp = await launchTestElectronApp();
    userDataDir = desktopApp.userDataDir;
    const managedArchivePath = path.join(userDataDir, "backup", backupFileName);
    const exportedArchivePath = path.join(userDataDir, "exported-backup.zip");

    await desktopApp.page.getByRole("button", { name: "Get Started" }).click();
    await setNote(desktopApp.page, archivedNote);

    const settingsPage = await openSettings(desktopApp);
    await settingsPage.getByRole("button", { name: "Backups" }).click();
    await setUpBackups(settingsPage);
    await settingsPage.getByRole("button", { name: "Create backup" }).click();
    await expect(settingsPage.getByRole("status")).toHaveText("Backup created");

    await desktopApp.app.evaluate(({ dialog }, destinationPath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: destinationPath }) as never;
    }, exportedArchivePath);
    await settingsPage.getByRole("button", { name: "Save a copy…" }).click();
    await expect(settingsPage.getByRole("status")).toHaveText("Backup copy saved");
    await expect(fs.promises.readFile(exportedArchivePath)).resolves.toEqual(await fs.promises.readFile(managedArchivePath));

    await settingsPage.getByRole("button", { name: "Delete backup" }).click();
    const confirmationDialog = settingsPage.getByRole("dialog", { name: "Delete Backup" });
    await confirmationDialog.getByRole("button", { name: "Delete backup" }).click();
    await expect(settingsPage.getByRole("status")).toHaveText("Backup deleted");
    await expect(fs.promises.access(managedArchivePath)).rejects.toMatchObject({ code: "ENOENT" });
    await expect(fs.promises.access(exportedArchivePath)).resolves.toBeUndefined();
    await expect(settingsPage.getByRole("button", { name: "Save a copy…" })).toHaveCount(0);
  });

  test("omits deselected preferences and main-window state from the managed archive", async () => {
    desktopApp = await launchTestElectronApp();
    userDataDir = desktopApp.userDataDir;

    await desktopApp.page.getByRole("button", { name: "Get Started" }).click();
    await setNote(desktopApp.page, archivedNote);

    const settingsPage = await openSettings(desktopApp);
    await settingsPage.getByRole("button", { name: "Backups" }).click();
    await setUpBackups(settingsPage);
    await settingsPage.getByRole("button", { name: "Options..." }).click();
    const optionsDialog = settingsPage.getByRole("dialog", { name: "Backup Options" });
    await optionsDialog.getByRole("checkbox", { name: "App preferences" }).uncheck();
    await optionsDialog.getByRole("checkbox", { name: "Main-window layout" }).uncheck();
    await optionsDialog.getByRole("button", { name: "Save" }).click();
    await expect(optionsDialog).toBeHidden();

    await settingsPage.getByRole("button", { name: "Create backup" }).click();
    await expect(settingsPage.getByRole("status")).toHaveText("Backup created");

    await expect(new BackupArchiveReader().readArchive(path.join(userDataDir, "backup", backupFileName))).resolves.toMatchObject({
      appSettings: undefined,
      contentSelection: { appSettings: false, mainWindowState: false },
      mainWindowState: undefined,
      notes: [expect.objectContaining({ id: archivedNote.id })]
    });
  });

  test("restores an external backup without configuring backup creation", async () => {
    desktopApp = await launchTestElectronApp();
    userDataDir = desktopApp.userDataDir;

    await desktopApp.page.getByRole("button", { name: "Get Started" }).click();

    const settingsPage = await openSettings(desktopApp);
    await settingsPage.getByRole("button", { name: "Backups" }).click();
    await expect(settingsPage.getByRole("button", { name: "Set up backups" })).toBeVisible();

    const archivePath = await writeExternalBackupArchive(userDataDir);
    await configureRestoreArchive(desktopApp, archivePath);
    await preventRestartForInspection(desktopApp);
    await settingsPage.getByRole("button", { name: "Restore backup…" }).click();

    const confirmationDialog = await settingsPage.getByRole("dialog", { name: "Restore backup…" });
    await confirmationDialog.getByRole("button", { name: "Restore backup…" }).click();

    await expectNotes(desktopApp.page, [archivedNote]);
    await expect.poll(() => settingsPage.evaluate(async () => window.api.backup.getState())).toBeUndefined();
  });

  test("skips merge choices when the selected backup already matches the app", async () => {
    desktopApp = await launchTestElectronApp();
    userDataDir = desktopApp.userDataDir;

    await desktopApp.page.getByRole("button", { name: "Get Started" }).click();
    await setNote(desktopApp.page, archivedNote);

    const settingsPage = await openSettings(desktopApp);
    await settingsPage.getByRole("button", { name: "Backups" }).click();
    await setUpBackups(settingsPage);
    await settingsPage.getByRole("button", { name: "Create backup" }).click();
    await expect(settingsPage.getByRole("status")).toHaveText("Backup created");

    await configureRestoreArchive(desktopApp, path.join(userDataDir, "backup", backupFileName));
    await preventRestartForInspection(desktopApp);
    await settingsPage.getByRole("button", { name: "Restore backup…" }).click();

    const confirmationDialog = await settingsPage.getByRole("dialog", { name: "Restore backup…" });
    await expect(confirmationDialog).toHaveAccessibleDescription("This replaces data according to the selected restore options. Axion Notes will restart when the restore is complete.");
    await expect(settingsPage.getByText("This backup contains 1 notes.")).toHaveCount(0);
    await confirmationDialog.getByRole("button", { name: "Restore backup…" }).click();

    await expectNotes(desktopApp.page, [archivedNote]);
    await expect.poll(async () => (await desktopApp!.page.getByPlaceholder("Title").first().boundingBox())?.x).toBeLessThanOrEqual(50);
  });

  test("adds a distinct copy when a backup note conflicts with a current note", async () => {
    desktopApp = await launchTestElectronApp();
    userDataDir = desktopApp.userDataDir;

    await desktopApp.page.getByRole("button", { name: "Get Started" }).click();
    await setNote(desktopApp.page, archivedNote);

    const settingsPage = await openSettings(desktopApp);
    await settingsPage.getByRole("button", { name: "Backups" }).click();
    await setUpBackups(settingsPage);
    await settingsPage.getByRole("button", { name: "Create backup" }).click();
    await expect(settingsPage.getByRole("status")).toHaveText("Backup created");

    await setNote(desktopApp.page, { ...archivedNote, content: "This is the current version of the note." });
    await configureRestoreArchive(desktopApp, path.join(userDataDir, "backup", backupFileName));
    await preventRestartForInspection(desktopApp);
    await settingsPage.getByRole("button", { name: "Restore backup…" }).click();

    const reviewDialog = await settingsPage.getByRole("dialog", { name: "Restore backup…" });
    await expect(reviewDialog.getByRole("radio", { name: "Add backup notes" })).toBeChecked();
    await reviewDialog.getByRole("button", { name: "Restore backup…" }).click();
    await settingsPage.getByRole("dialog", { name: "Restore backup…" }).getByRole("button", { name: "Restore backup…" }).click();

    await expect.poll(async () => getStoredNotes(desktopApp!.page)).toEqual(expect.arrayContaining([
      expect.objectContaining({ content: archivedNote.content, title: archivedNote.title }),
      expect.objectContaining({ content: "This is the current version of the note.", id: archivedNote.id, title: archivedNote.title })
    ]));
    await expect.poll(async () => (await getStoredNotes(desktopApp!.page)).length).toBe(2);
  });
});

async function setNote(page: Page, note: NoteType): Promise<void> {
  await page.evaluate((noteToSave) => {
    window.api.storage.setNote(noteToSave);
  }, note);
}

async function expectNotes(page: Page, expectedNotes: NoteType[]): Promise<void> {
  await expect.poll(async () => getStoredNotes(page)).toEqual(expectedNotes.map((note) => ({
    content: note.content,
    id: note.id,
    title: note.title
  })));
}

async function getStoredNotes(page: Page): Promise<Array<Pick<NoteType, "content" | "id" | "title">>> {
  return page.evaluate(async () => (await window.api.storage.getNotes()).map((note) => ({
    content: note.content,
    id: note.id,
    title: note.title
  })));
}

async function openSettings(desktopApp: TestElectronApp): Promise<Page> {
  const settingsPagePromise = desktopApp.app.waitForEvent("window");

  await desktopApp.app.evaluate(({ Menu }) => {
    const settingsMenuItem = Menu.getApplicationMenu()?.getMenuItemById("settings");

    if (!settingsMenuItem) {
      throw new Error("Could not find the Settings menu item.");
    }

    settingsMenuItem.click(undefined as never, undefined as never, undefined as never);
  });

  const settingsPage = await settingsPagePromise;
  await settingsPage.waitForLoadState("domcontentloaded");
  return settingsPage;
}

async function setUpBackups(settingsPage: Page): Promise<void> {
  await settingsPage.getByRole("button", { name: "Set up backups" }).click();

  const optionsDialog = settingsPage.getByRole("dialog", { name: "Backup Options" });
  await expect(optionsDialog.getByRole("checkbox", { name: "App preferences" })).toBeChecked();
  await expect(optionsDialog.getByRole("checkbox", { name: "Main-window layout" })).toBeChecked();
  await optionsDialog.getByRole("button", { name: "Save" }).click();
  await expect(optionsDialog).toBeHidden();
}

async function writeExternalBackupArchive(userDataDir: string): Promise<string> {
  const archivePath = path.join(userDataDir, "external-axion-notes-backup.zip");
  const archive = await createBrowserBackupArchive({
    contentSelection: { appSettings: false, mainWindowState: false },
    createdAt: "2026-11-07T12:00:00.000Z",
    notes: [archivedNote],
    source: BackupSource.DESKTOP
  });

  await fs.promises.writeFile(archivePath, archive);
  return archivePath;
}

async function configureRestoreArchive(desktopApp: TestElectronApp, archivePath: string): Promise<void> {
  await desktopApp.app.evaluate(({ dialog }, selectedArchivePath) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [selectedArchivePath]
    }) as never;
  }, archivePath);
}

async function preventRestartForInspection(desktopApp: TestElectronApp): Promise<void> {
  await desktopApp.app.evaluate(({ app }) => {
    app.prependOnceListener("before-quit", (event) => event.preventDefault());
    app.relaunch = () => undefined;
  });
}
