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
import { EncryptionKeyService } from "../../../../electron/security/EncryptionKeyService";
import { EncryptionService } from "../../../../electron/security/EncryptionService";
import { NoteService } from "../../../../electron/storage/NoteService";
import { NoteType } from "../../../../src/types/NoteType";
import { NoteColorKey } from "../../../../src/theme/NoteColors";

const temporaryDirectories: string[] = [];

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(temporaryDirectories.splice(0).map((directory) => fs.promises.rm(directory, { force: true, recursive: true })));
});

describe("NoteService plaintext storage", () => {
  it("persists rapid plaintext changes in call order across a restart", async () => {
    const context = await createContext();
    const original = createNote("note-1", "Original", "Original content", 1);
    const updated = { ...original, content: "Updated content", lastModifiedOn: new Date("2026-11-18T12:05:00.000Z") };
    const second = createNote("note-2", "Second", "Second content", 2);
    const service = createService(context);

    service.setNote(original);
    service.setNote(updated);
    service.setNote(second);
    service.setNoteOrder([second.id, updated.id]);
    service.deleteNote(original.id);

    await expectPersistedNotes(context, [second]);
  });

  it("keeps only the final rapid update for the same plaintext note", async () => {
    const context = await createContext();
    const service = createService(context);
    const note = createNote("note-1", "Rapid", "Version 0", 0);

    for (let version = 0; version < 20; version += 1) {
      service.setNote({
        ...note,
        content: `Version ${version}`,
        lastModifiedOn: new Date(Date.UTC(2026, 10, 18, 12, 0, version))
      });
    }

    await expectPersistedNotes(context, [{
      ...note,
      content: "Version 19",
      lastModifiedOn: new Date(Date.UTC(2026, 10, 18, 12, 0, 19))
    }]);
  });

  it("waits for queued note writes before replacing the complete plaintext library", async () => {
    const context = await createContext();
    const service = createService(context);
    const queuedNote = createNote("queued-note", "Queued", "Queued content", 1);
    const restoredNote = createNote("restored-note", "Restored", "Restored content", 2);

    service.setNote(queuedNote);
    await service.replaceNotes([restoredNote]);

    await expectPersistedNotes(context, [restoredNote]);
  });

  it("does not finish waiting for pending writes until the queued note is durable", async () => {
    const context = await createContext();
    let releaseFirstRename: (() => void) | undefined;
    const firstRenameBlocked = new Promise<void>((resolve) => {
      releaseFirstRename = resolve;
    });
    let hasBlockedFirstRename = false;
    const renamePath = vi.fn(async (oldPath: string, newPath: string) => {
      if (!hasBlockedFirstRename) {
        hasBlockedFirstRename = true;
        await firstRenameBlocked;
      }

      await fs.promises.rename(oldPath, newPath);
    });
    const encryptionService = new EncryptionService();
    const service = new NoteService(
      context.appDataDir,
      context.encryptionRecordPath,
      encryptionService,
      new EncryptionKeyService(encryptionService),
      renamePath
    );
    const note = createNote("pending-note", "Pending", "Pending content", 1);
    let didFinishWaiting = false;

    service.setNote(note);
    const pendingWrites = service.waitForPendingWrites().then(() => {
      didFinishWaiting = true;
    });

    await vi.waitFor(() => expect(renamePath).toHaveBeenCalledOnce());
    expect(didFinishWaiting).toBe(false);

    releaseFirstRename?.();
    await pendingWrites;

    await expectPersistedNotes(context, [note]);
  });

  it("keeps failed writes queued and retries them in order before shutdown", async () => {
    const context = await createContext();
    const encryption = new EncryptionService();
    let diskFull = true;
    const service = new NoteService(
      context.appDataDir, context.encryptionRecordPath, encryption, new EncryptionKeyService(encryption),
      async (source, destination) => {
        if (diskFull) {
          throw new Error("Disk full");
        }
        await fs.promises.rename(source, destination);
      }
    );
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const note = createNote("retry-note", "Retry", "First", 1);
    const final = { ...note, content: "Last" };
    service.setNote(note);
    service.setNote(final);
    await expect(service.waitForPendingWrites()).rejects.toThrow("Disk full");
    expect(service.hasPendingWrites()).toBe(true);

    diskFull = false;
    await service.waitForPendingWrites();
    expect(service.hasPendingWrites()).toBe(false);
    expect(await createService(context).getNotes()).toEqual([final]);
  });

  it("returns an empty library for a missing directory and skips corrupt plaintext notes", async () => {
    const context = await createContext();
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await expect(createService(context).getNotes()).resolves.toEqual([]);
    await fs.promises.mkdir(context.appDataDir, { recursive: true });
    const validNote = createNote("valid-note", "Valid", "Valid content", 1);
    await fs.promises.writeFile(path.join(context.appDataDir, "valid-note.json"), JSON.stringify(validNote), "utf-8");
    await fs.promises.writeFile(path.join(context.appDataDir, "corrupt-note.json"), "not JSON", "utf-8");
    await fs.promises.writeFile(path.join(context.appDataDir, "note-order.json"), JSON.stringify(["valid-note", "corrupt-note"]), "utf-8");

    await expect(createService(context).getNotes()).resolves.toEqual([validNote]);
    expect(warning).toHaveBeenCalledWith("Skipping corrupt note file: corrupt-note.json");
  });

  it("deletes every plaintext note while retaining unrelated files", async () => {
    const context = await createContext();
    const service = createService(context);
    service.setNote(createNote("note-1", "First", "First content", 1));
    service.setNote(createNote("note-2", "Second", "Second content", 2));
    await expectPersistedNotes(context, [
      createNote("note-1", "First", "First content", 1),
      createNote("note-2", "Second", "Second content", 2)
    ]);
    await fs.promises.writeFile(path.join(context.appDataDir, "keep.txt"), "keep", "utf-8");

    service.deleteAllNotes();

    await expect.poll(async () => fs.promises.readdir(context.appDataDir)).toEqual(["keep.txt"]);
    await expect(createService(context).getNotes()).resolves.toEqual([]);
  });
});

async function createContext(): Promise<{ appDataDir: string; encryptionRecordPath: string }> {
  const rootDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "axion-notes-plaintext-storage-"));
  temporaryDirectories.push(rootDir);

  return {
    appDataDir: path.join(rootDir, "data"),
    encryptionRecordPath: path.join(rootDir, "security", "encryption.json")
  };
}

function createService(context: { appDataDir: string; encryptionRecordPath: string }): NoteService {
  const encryptionService = new EncryptionService();

  return new NoteService(
    context.appDataDir,
    context.encryptionRecordPath,
    encryptionService,
    new EncryptionKeyService(encryptionService)
  );
}

function createNote(id: string, title: string, content: string, seconds: number): NoteType {
  const createdOn = new Date(Date.UTC(2026, 10, 18, 12, 0, seconds));

  return {
    id,
    bgcolor: NoteColorKey.TEAL,
    title,
    content,
    createdOn,
    lastModifiedOn: createdOn
  };
}

async function expectPersistedNotes(
  context: { appDataDir: string; encryptionRecordPath: string },
  expectedNotes: NoteType[]
): Promise<void> {
  await expect.poll(async () => serializeNotes(await createService(context).getNotes())).toEqual(serializeNotes(expectedNotes));
}

function serializeNotes(notes: NoteType[]): unknown[] {
  return notes.map((note) => ({
    ...note,
    createdOn: note.createdOn.toISOString(),
    lastModifiedOn: note.lastModifiedOn.toISOString(),
    pinnedOn: note.pinnedOn?.toISOString()
  }));
}
