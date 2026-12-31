/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { replaceBrowserNotes, storageApi } from "../../../../src/browser/storage/storageApi";
import { getPendingNotes, hasPendingNotes } from "../../../../src/browser/storage/noteStorage";
import { NoteAccessStatus } from "../../../../src/types/NoteAccessStatus";
import { NoteType } from "../../../../src/types/NoteType";
import { NoteColorKey } from "../../../../src/theme/NoteColors";

afterEach(() => {
  vi.restoreAllMocks();
  storageApi.deleteAllNotes();
  localStorage.clear();
});

describe("browser storage API integration", () => {
  it("persists note operations and emits the matching change events", async () => {
    const firstNote = createNote("note-1", "First");
    const secondNote = createNote("note-2", "Second");
    const listener = vi.fn();
    const unsubscribe = storageApi.onNotesChange(listener);

    storageApi.setNote(firstNote);
    storageApi.setNote(secondNote);
    storageApi.setNoteOrder([secondNote.id, firstNote.id]);
    storageApi.deleteNote(secondNote.id);
    storageApi.deleteAllNotes();
    unsubscribe();
    storageApi.setNote(firstNote);

    expect(listener).toHaveBeenNthCalledWith(1, { type: "setNote", note: firstNote });
    expect(listener).toHaveBeenNthCalledWith(2, { type: "setNote", note: secondNote });
    expect(listener).toHaveBeenNthCalledWith(3, { type: "setNoteOrder", noteIds: [secondNote.id, firstNote.id] });
    expect(listener).toHaveBeenNthCalledWith(4, { type: "deleteNote", noteId: secondNote.id });
    expect(listener).toHaveBeenNthCalledWith(5, { type: "deleteAllNotes" });
    expect(listener).toHaveBeenCalledTimes(5);
    await expect(storageApi.getNotes()).resolves.toEqual([firstNote]);
  });

  it("keeps the latest failed edits until each note saves successfully", async () => {
    const first = createNote("note-1", "First");
    const second = createNote("note-2", "Second");
    storageApi.setNote(first);
    const updated = { ...first, title: "Latest edit" };
    const writes = failStorageWrites();

    storageApi.setNote({ ...first, title: "Earlier edit" });
    storageApi.setNote(second);
    storageApi.setNote(updated);
    await expect(storageApi.getNotes()).resolves.toEqual([updated, second]);
    expect(getPendingNotes()).toEqual([updated, second]);

    writes.mockRestore();
    storageApi.setNote(second);
    expect(getPendingNotes()).toEqual([updated]);
    storageApi.setNote(updated);
    expect(hasPendingNotes()).toBe(false);
    await expect(storageApi.getNotes()).resolves.toEqual([updated, second]);
  });

  it("keeps a new note pending if only the index write fails", async () => {
    const note = createNote("note-1", "New");
    const setItem = Storage.prototype.setItem;
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const writes = vi.spyOn(Storage.prototype, "setItem")
      .mockImplementationOnce((key, value) => setItem.call(localStorage, key, value))
      .mockImplementationOnce(() => { throw new DOMException("Storage full", "QuotaExceededError"); });

    storageApi.setNote(note);
    expect(getPendingNotes()).toEqual([note]);
    await expect(storageApi.getNotes()).resolves.toEqual([note]);

    writes.mockRestore();
    storageApi.setNote(note);
    expect(hasPendingNotes()).toBe(false);
    await expect(storageApi.getNotes()).resolves.toEqual([note]);
  });

  it("drops pending edits when notes are deleted or replaced", () => {
    const first = createNote("note-1", "First");
    const second = createNote("note-2", "Second");
    const writes = failStorageWrites();
    storageApi.setNote(first);
    storageApi.setNote(second);
    writes.mockRestore();

    storageApi.deleteNote(first.id);
    expect(getPendingNotes()).toEqual([second]);
    replaceBrowserNotes([first]);
    expect(hasPendingNotes()).toBe(false);
  });

  it("replaces notes through the storage layer and reports available access", async () => {
    const notes = [createNote("note-1", "First"), createNote("note-2", "Second")];
    const listener = vi.fn();
    const unsubscribe = storageApi.onNotesChange(listener);

    replaceBrowserNotes(notes);

    await expect(storageApi.getNotesWithAccessState()).resolves.toEqual({
      status: NoteAccessStatus.AVAILABLE,
      notes
    });
    expect(listener).toHaveBeenNthCalledWith(1, { type: "deleteAllNotes" });
    expect(listener).toHaveBeenNthCalledWith(2, { type: "setNote", note: notes[0] });
    expect(listener).toHaveBeenNthCalledWith(3, { type: "setNote", note: notes[1] });
    expect(listener).toHaveBeenNthCalledWith(4, { type: "setNoteOrder", noteIds: notes.map((note) => note.id) });
    unsubscribe();
  });
});

function failStorageWrites() {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  return vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Storage full", "QuotaExceededError");
  });
}

function createNote(id: string, title: string): NoteType {
  const createdOn = new Date("2026-11-18T12:00:00.000Z");

  return {
    id,
    bgcolor: NoteColorKey.YELLOW,
    content: `${title} content`,
    createdOn,
    lastModifiedOn: createdOn,
    title
  };
}
