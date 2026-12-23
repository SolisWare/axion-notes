/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BruteForceProtectionService } from "../../../../electron/security/BruteForceProtectionService";
import { LockMarkerService } from "../../../../electron/security/LockMarkerService";
import { LockStateService } from "../../../../electron/security/LockStateService";
import { PasswordService } from "../../../../electron/security/PasswordService";
import { defaultAppSettings } from "../../../../src/settings/defaultSettings";
import { EncryptionKeyService } from "../../../../electron/security/EncryptionKeyService";
import { EncryptionService } from "../../../../electron/security/EncryptionService";
import { NoteService } from "../../../../electron/storage/NoteService";
import { NoteType } from "../../../../src/types/NoteType";
import { NoteColorKey } from "../../../../src/theme/NoteColors";

const password = "correct horse battery staple";
const temporaryDirectories: string[] = [];

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(temporaryDirectories.splice(0).map((directory) => fs.promises.rm(directory, { force: true, recursive: true })));
});

describe("NoteService encrypted storage", () => {
  it("persists rapid edits, deletions and order before Secure Lock releases the key", async () => {
    const context = await createEncryptedContext();
    const writtenFiles: string[] = [];
    const service = createService(context, async (source, destination) => {
      writtenFiles.push(await fs.promises.readFile(source, "utf8"));
      await fs.promises.rename(source, destination);
    });
    const lock = await createUnlockedVault(context, service);
    const [first, second] = context.notes;
    const added = { ...first, id: "new-private-id", content: "private addition" };
    for (let revision = 1; revision <= 10; revision++) {
      service.setNote({ ...first, title: `Private revision ${revision}` });
    }
    service.setNote(added);
    service.deleteNote(second.id);
    service.setNoteOrder([added.id, first.id]);

    await expect(lock.secureLock()).resolves.toBe(true);
    expect(service.hasPlaintextCache()).toBe(false);
    expect(service.isEncryptionUnlocked()).toBe(false);
    expect(writtenFiles.length).toBeGreaterThan(10);
    for (const contents of [...writtenFiles, await readTree(context.rootDir)]) {
      expect(contents).not.toMatch(/Private revision|private addition|new-private-id|sensitive checklist item/);
    }
    const restarted = createService(context);
    restarted.applyEncryptionSetting(true);
    await restarted.unlockEncryption(password);
    expect(await restarted.getNotes()).toEqual([added, { ...first, title: "Private revision 10" }]);
  });

  it("retains edits on manifest failure and retries them in order from the lock screen", async () => {
    const context = await createEncryptedContext();
    let diskFull = true;
    const service = createService(context, async (source, destination) => {
      if (diskFull && destination.endsWith("notes.manifest")) {
        throw new Error("Disk full");
      }
      await fs.promises.rename(source, destination);
    });
    const lock = await createUnlockedVault(context, service);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const note = { ...context.notes[0], id: "new-note", title: "First version" };
    service.setNote(note);
    service.setNote({ ...note, title: "Final version" });
    await expect(lock.secureLock()).rejects.toThrow("Disk full");
    expect(lock.getIsLocked()).toBe(true);
    expect(service.hasPlaintextCache()).toBe(true);
    expect(await readTree(context.rootDir)).not.toContain("First version");

    diskFull = false;
    await expect(lock.secureLock()).resolves.toBe(true);
    expect(service.hasPlaintextCache()).toBe(false);
    expect(await fs.promises.readdir(path.join(context.appDataDir, "notes"))).toHaveLength(context.notes.length + 1);
    const restarted = createService(context);
    restarted.applyEncryptionSetting(true);
    await restarted.unlockEncryption(password);
    expect(await restarted.getNotes()).toEqual([...context.notes, { ...note, title: "Final version" }]);
  });

  it("replaces a plaintext note library through a verified staging layout", async () => {
    const context = await createContext();
    await writePlaintextNotes(context.appDataDir, createNotes());
    const replacementNotes = [createNote("replacement", "Replacement", "Restored plaintext note", new Date("2026-11-07T12:00:00.000Z"))];
    const service = createService(context);

    await service.replaceNotes(replacementNotes);

    expect(serializeNotes(await service.getNotes())).toEqual(serializeNotes(replacementNotes));
    expect(serializeNotes(await createService(context).getNotes())).toEqual(serializeNotes(replacementNotes));
  });

  it("reports every write while replacing and persisting a medium-sized plaintext library", async () => {
    const context = await createContext();
    const replacementNotes = createNotesForRestore(128);
    const progress: Array<{ current: number; total: number }> = [];
    const service = createService(context);

    await service.replaceNotes(replacementNotes, undefined, (current, total) => progress.push({ current, total }));

    expect(progress).toHaveLength(129);
    expect(progress[0]).toEqual({ current: 0, total: 128 });
    expect(progress.at(-1)).toEqual({ current: 128, total: 128 });
    expect(progress.map(({ current }) => current)).toEqual(Array.from({ length: 129 }, (_value, index) => index));
    expect(serializeNotes(await createService(context).getNotes())).toEqual(serializeNotes(replacementNotes));
  });

  it("encrypts a complete plaintext vault and restores it exactly after restart and unlock", async () => {
    const context = await createContext();
    const notes = createNotes();
    await writePlaintextNotes(context.appDataDir, notes);
    const service = createService(context);

    await service.enableEncryption(password);

    expect(await service.hasEncryptionRecord()).toBe(true);
    expect(await fs.promises.readdir(context.appDataDir)).toEqual(["notes", "notes.manifest"]);
    expect(await readTree(context.rootDir)).not.toContain("Highly confidential title");
    expect(await readTree(context.rootDir)).not.toContain("sensitive checklist item");

    const restartedService = createService(context);
    restartedService.applyEncryptionSetting(true);
    expect(await restartedService.getNotes()).toEqual([]);

    await restartedService.unlockEncryption(password);
    expect(serializeNotes(await restartedService.getNotes())).toEqual(serializeNotes(notes));
  });

  it("decrypts back to the original plaintext layout without changing notes", async () => {
    const context = await createEncryptedContext();
    const unlockedService = createService(context);
    unlockedService.applyEncryptionSetting(true);
    await unlockedService.unlockEncryption(password);

    const decryptedNotes = await unlockedService.disableEncryption(password);

    expect(serializeNotes(decryptedNotes)).toEqual(serializeNotes(context.notes));
    expect(await fs.promises.readdir(context.appDataDir)).toEqual(["note-1.json", "note-2.json", "note-order.json"]);
    await expect(fs.promises.access(context.encryptionRecordPath)).rejects.toMatchObject({ code: "ENOENT" });

    const restartedService = createService(context);
    expect(serializeNotes(await restartedService.getNotes())).toEqual(serializeNotes(context.notes));
  });

  it("persists encrypted updates, additions, order changes, and deletion across restart", async () => {
    const context = await createEncryptedContext();
    const service = createService(context);
    service.applyEncryptionSetting(true);
    await service.unlockEncryption(password);

    const updatedFirstNote = {
      ...context.notes[0],
      content: "Updated encrypted note content"
    };
    const addedNote = createNote("note-3", "New encrypted note", "Added encrypted note content", new Date("2026-10-29T13:00:00.000Z"));
    await persistAndVerifyEncryptedNotes(context, [updatedFirstNote, context.notes[1]], () => {
      service.setNote(updatedFirstNote);
    });
    await persistAndVerifyEncryptedNotes(context, [updatedFirstNote, context.notes[1], addedNote], () => {
      service.setNote(addedNote);
    });
    await persistAndVerifyEncryptedNotes(context, [addedNote, updatedFirstNote, context.notes[1]], () => {
      service.setNoteOrder([addedNote.id, updatedFirstNote.id, context.notes[1].id]);
    });
    await persistAndVerifyEncryptedNotes(context, [addedNote, updatedFirstNote], () => {
      service.deleteNote(context.notes[1].id);
    });
  }, 15_000);

  it("keeps encrypted data unchanged when an incorrect password is used", async () => {
    const context = await createEncryptedContext();
    const before = await readTree(context.rootDir);
    const service = createService(context);
    service.applyEncryptionSetting(true);

    await expect(service.unlockEncryption("wrong password")).rejects.toThrow();

    expect(await readTree(context.rootDir)).toBe(before);
    expect(service.hasPlaintextCache()).toBe(false);
    expect(await service.getNotes()).toEqual([]);
  });

  it("replaces a locked encrypted library only after its current password is supplied", async () => {
    const context = await createEncryptedContext();
    const service = createService(context);
    service.applyEncryptionSetting(true);
    const replacementNotes = [createNote("replacement", "Replacement", "Restored encrypted note", new Date("2026-11-07T12:00:00.000Z"))];

    await expect(service.replaceNotes(replacementNotes)).rejects.toThrow("password is required for restore");
    await expect(service.replaceNotes(replacementNotes, "wrong password")).rejects.toThrow();

    const unchangedService = createService(context);
    unchangedService.applyEncryptionSetting(true);
    await unchangedService.unlockEncryption(password);
    expect(serializeNotes(await unchangedService.getNotes())).toEqual(serializeNotes(context.notes));

    await service.replaceNotes(replacementNotes, password);

    const restartedService = createService(context);
    restartedService.applyEncryptionSetting(true);
    await restartedService.unlockEncryption(password);
    expect(serializeNotes(await restartedService.getNotes())).toEqual(serializeNotes(replacementNotes));
  });

  it("reports every write while restoring a medium-sized encrypted library", async () => {
    const context = await createEncryptedContext();
    const replacementNotes = createNotesForRestore(64);
    const progress: Array<{ current: number; total: number }> = [];
    const service = createService(context);
    service.applyEncryptionSetting(true);

    await service.replaceNotes(replacementNotes, password, (current, total) => progress.push({ current, total }));

    expect(progress).toHaveLength(65);
    expect(progress[0]).toEqual({ current: 0, total: 64 });
    expect(progress.at(-1)).toEqual({ current: 64, total: 64 });
    expect(progress.map(({ current }) => current)).toEqual(Array.from({ length: 65 }, (_value, index) => index));

    const restartedService = createService(context);
    restartedService.applyEncryptionSetting(true);
    await restartedService.unlockEncryption(password);
    expect(serializeNotes(await restartedService.getNotes())).toEqual(serializeNotes(replacementNotes));
  });

  it("retains encrypted notes when the encryption password changes", async () => {
    const context = await createEncryptedContext();
    const service = createService(context);
    service.applyEncryptionSetting(true);
    await service.unlockEncryption(password);

    await service.changeEncryptionPassword(password, "new secure password");

    const restartedService = createService(context);
    restartedService.applyEncryptionSetting(true);
    await expect(restartedService.unlockEncryption(password)).rejects.toThrow();
    await restartedService.unlockEncryption("new secure password");
    expect(serializeNotes(await restartedService.getNotes())).toEqual(serializeNotes(context.notes));
  });

  it("clears decrypted notes and key material until a subsequent successful unlock", async () => {
    const context = await createEncryptedContext();
    const service = createService(context);
    service.applyEncryptionSetting(true);
    await service.unlockEncryption(password);
    expect(service.hasPlaintextCache()).toBe(true);

    service.clearPlaintextCache();

    expect(service.hasPlaintextCache()).toBe(false);
    expect(service.isEncryptionUnlocked()).toBe(false);
    expect(await service.getNotes()).toEqual([]);

    await service.unlockEncryption(password);
    expect(serializeNotes(await service.getNotes())).toEqual(serializeNotes(context.notes));
  });
});

async function createEncryptedContext(): Promise<TestContext & { notes: NoteType[] }> {
  const context = await createContext();
  const notes = createNotes();
  await writePlaintextNotes(context.appDataDir, notes);
  await createService(context).enableEncryption(password);

  return {
    ...context,
    notes
  };
}

async function createContext(): Promise<TestContext> {
  const rootDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "axion-notes-encryption-storage-"));
  temporaryDirectories.push(rootDir);

  return {
    rootDir,
    appDataDir: path.join(rootDir, "notes-data"),
    encryptionRecordPath: path.join(rootDir, "security", "encryption.json")
  };
}

async function createUnlockedVault(context: TestContext, service: NoteService): Promise<LockStateService> {
  const lock = new LockStateService(
    new PasswordService(path.join(context.rootDir, "password.json")),
    new BruteForceProtectionService(path.join(context.rootDir, "attempts.json")),
    new LockMarkerService(path.join(context.rootDir, ".lock")),
    service
  );
  lock.applySettings({ ...defaultAppSettings, notesEncryptionEnabled: true });
  service.applyEncryptionSetting(true);
  await service.unlockEncryption(password);
  return lock;
}

function createService(context: TestContext, renamePath?: (source: string, destination: string) => Promise<void>): NoteService {
  const encryptionService = new EncryptionService();

  return new NoteService(
    context.appDataDir,
    context.encryptionRecordPath,
    encryptionService,
    new EncryptionKeyService(encryptionService),
    renamePath
  );
}

async function writePlaintextNotes(appDataDir: string, notes: NoteType[]): Promise<void> {
  await fs.promises.mkdir(appDataDir, { recursive: true });
  await Promise.all(notes.map((note) => fs.promises.writeFile(path.join(appDataDir, `${note.id}.json`), JSON.stringify(note), "utf-8")));
  await fs.promises.writeFile(path.join(appDataDir, "note-order.json"), JSON.stringify(notes.map((note) => note.id)), "utf-8");
}

async function persistAndVerifyEncryptedNotes(
  context: TestContext,
  expectedNotes: NoteType[],
  persist: () => void
): Promise<void> {
  const manifestPath = path.join(context.appDataDir, "notes.manifest");
  const previousManifest = await fs.promises.readFile(manifestPath, "utf-8");

  persist();
  await waitForManifestUpdate(manifestPath, previousManifest);

  const restartedService = createService(context);
  restartedService.applyEncryptionSetting(true);
  await restartedService.unlockEncryption(password);

  expect(serializeNotes(await restartedService.getNotes())).toEqual(serializeNotes(expectedNotes));
}

async function waitForManifestUpdate(manifestPath: string, previousManifest: string): Promise<void> {
  const timeoutAt = Date.now() + 12_000;

  while (Date.now() < timeoutAt) {
    try {
      if (await fs.promises.readFile(manifestPath, "utf-8") !== previousManifest) {
        return;
      }
    } catch {
      // The atomic replacement may briefly leave no manifest to read.
    }

    await new Promise((resolve) => setTimeout(resolve, 25));
  }

  throw new Error("Encrypted note update did not persist before the timeout.");
}

async function readTree(directory: string): Promise<string> {
  const entries = await fs.promises.readdir(directory, { withFileTypes: true });
  const contents = await Promise.all(entries.map(async (entry) => {
    const entryPath = path.join(directory, entry.name);

    return entry.isDirectory() ? readTree(entryPath) : fs.promises.readFile(entryPath, "utf-8");
  }));

  return contents.join("\n");
}

function createNotes(): NoteType[] {
  return [
    createNote("note-1", "Highly confidential title", "sensitive checklist item\n🔐 Zażółć gęślą jaźń", new Date("2026-10-29T10:00:00.000Z")),
    {
      ...createNote("note-2", "Second title", "", new Date("2026-10-29T11:00:00.000Z")),
      isPinned: true,
      pinnedOn: new Date("2026-10-29T12:00:00.000Z"),
      pinnedFromNoteIds: ["note-1"],
      isTitleHidden: true,
      isFolded: true,
      richContent: {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "Rich encrypted content" }] }]
      }
    }
  ];
}

function createNotesForRestore(count: number): NoteType[] {
  return Array.from({ length: count }, (_value, index) => {
    const noteNumber = index + 1;

    return createNote(
      `restored-note-${noteNumber}`,
      `Restored note ${noteNumber}`,
      `Restored content ${noteNumber}`,
      new Date(Date.UTC(2026, 10, 7, 12, 0, noteNumber))
    );
  });
}

function createNote(id: string, title: string, content: string, createdOn: Date): NoteType {
  return {
    id,
    bgcolor: NoteColorKey.TEAL,
    title,
    content,
    createdOn,
    lastModifiedOn: new Date(createdOn.getTime() + 1_000)
  };
}

function serializeNotes(notes: NoteType[]): unknown[] {
  return notes.map((note) => ({
    ...note,
    createdOn: note.createdOn.toISOString(),
    lastModifiedOn: note.lastModifiedOn.toISOString(),
    pinnedOn: note.pinnedOn?.toISOString()
  }));
}

type TestContext = {
  rootDir: string;
  appDataDir: string;
  encryptionRecordPath: string;
};
