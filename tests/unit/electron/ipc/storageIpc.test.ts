/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { BrowserWindow } from "electron";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NoteAccessStatus } from "../../../../src/types/NoteAccessStatus";
import { channels } from "../../../../electron/ipc/channels";
import { registerStorageIpc } from "../../../../electron/ipc/storageIpc";
import { LockStateService } from "../../../../electron/security/LockStateService";
import { NoteService } from "../../../../electron/storage/NoteService";

const { getAllWindows, handlers, listeners, openPath } = vi.hoisted(() => ({
  getAllWindows: vi.fn(),
  handlers: new Map<string, (...args: unknown[]) => unknown>(),
  listeners: new Map<string, (...args: unknown[]) => unknown>(),
  openPath: vi.fn()
}));

vi.mock("electron", () => ({
  BrowserWindow: {
    getAllWindows
  },
  shell: {
    openPath
  },
  ipcMain: {
    handle: vi.fn((channel: string, handler: (...args: unknown[]) => unknown) => handlers.set(channel, handler)),
    on: vi.fn((channel: string, listener: (...args: unknown[]) => unknown) => listeners.set(channel, listener))
  }
}));

beforeEach(() => {
  getAllWindows.mockReset();
  getAllWindows.mockReturnValue([]);
  openPath.mockReset();
  handlers.clear();
  listeners.clear();
  vi.restoreAllMocks();
});

describe("storage IPC lock boundary", () => {
  it("does not expose notes, folders, or note mutations while locked", async () => {
    const note = { id: "private-note" };
    const lockStateService = {
      getIsLocked: vi.fn(() => true)
    };
    const noteService = {
      getNotes: vi.fn(async () => [note]),
      setNote: vi.fn(),
      setNoteOrder: vi.fn(),
      deleteNote: vi.fn(),
      deleteAllNotes: vi.fn()
    };
    registerStorageIpc({
      appDir: "/private/axion-notes",
      appBackupDir: "/private/backup",
      appDataDir: "/private/notes",
      lockStateService: lockStateService as unknown as LockStateService,
      noteService: noteService as unknown as NoteService
    });

    await expect(invoke(channels.storage.getNotes, createEvent())).resolves.toEqual([]);
    await expect(invoke(channels.storage.getNotesWithAccessState, createEvent())).resolves.toEqual({
      status: NoteAccessStatus.LOCKED,
      notes: []
    });
    await expect(invoke(channels.storage.getNotesFolderLocation, createEvent())).resolves.toBe("");
    await expect(invoke(channels.storage.getBackupFolderLocation, createEvent())).resolves.toBe("");
    await expect(invoke(channels.storage.openAppDataFolder, createEvent())).resolves.toBe(false);

    emit(channels.storage.setNote, createEvent(), note);
    emit(channels.storage.setNoteOrder, createEvent(), [note.id]);
    emit(channels.storage.deleteNote, createEvent(), note.id);
    emit(channels.storage.deleteAllNotes, createEvent());

    expect(noteService.getNotes).not.toHaveBeenCalled();
    expect(noteService.setNote).not.toHaveBeenCalled();
    expect(noteService.setNoteOrder).not.toHaveBeenCalled();
    expect(noteService.deleteNote).not.toHaveBeenCalled();
    expect(noteService.deleteAllNotes).not.toHaveBeenCalled();
    expect(openPath).not.toHaveBeenCalled();
  });

  it("returns the managed backup folder while unlocked", async () => {
    const lockStateService = {
      getIsLocked: vi.fn(() => false)
    };
    const noteService = {
      getNotes: vi.fn(async () => []),
      setNote: vi.fn(),
      setNoteOrder: vi.fn(),
      deleteNote: vi.fn(),
      deleteAllNotes: vi.fn()
    };
    registerStorageIpc({
      appDir: "/private/axion-notes",
      appBackupDir: "/private/backup",
      appDataDir: "/private/notes",
      lockStateService: lockStateService as unknown as LockStateService,
      noteService: noteService as unknown as NoteService
    });

    await expect(invoke(channels.storage.getBackupFolderLocation, createEvent())).resolves.toBe("/private/backup");
  });

  it("opens only the managed app data directory while unlocked", async () => {
    const lockStateService = {
      getIsLocked: vi.fn(() => false)
    };
    const noteService = {
      getNotes: vi.fn(async () => []),
      setNote: vi.fn(),
      setNoteOrder: vi.fn(),
      deleteNote: vi.fn(),
      deleteAllNotes: vi.fn()
    };
    registerStorageIpc({
      appDir: "/private/axion-notes",
      appBackupDir: "/private/backup",
      appDataDir: "/private/notes",
      lockStateService: lockStateService as unknown as LockStateService,
      noteService: noteService as unknown as NoteService
    });

    openPath.mockResolvedValueOnce("").mockResolvedValueOnce("could not open folder");

    await expect(invoke(channels.storage.openAppDataFolder, createEvent())).resolves.toBe(true);
    await expect(invoke(channels.storage.openAppDataFolder, createEvent())).resolves.toBe(false);
    expect(openPath).toHaveBeenNthCalledWith(1, "/private/axion-notes");
    expect(openPath).toHaveBeenNthCalledWith(2, "/private/axion-notes");
  });

  it("reads and mutates notes while unlocked, broadcasting every change to open windows", async () => {
    const firstWindow = { webContents: { send: vi.fn() } };
    const secondWindow = { webContents: { send: vi.fn() } };
    vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([firstWindow, secondWindow] as never);
    const note = { id: "note-1", title: "Note" };
    const noteService = {
      deleteAllNotes: vi.fn(),
      deleteNote: vi.fn(),
      getNotes: vi.fn().mockResolvedValue([note]),
      setNote: vi.fn(),
      setNoteOrder: vi.fn()
    };
    registerStorageIpc({
      appDir: "/private/axion-notes",
      appBackupDir: "/private/backup",
      appDataDir: "/private/notes",
      lockStateService: { getIsLocked: vi.fn(() => false) } as unknown as LockStateService,
      noteService: noteService as unknown as NoteService
    });

    await expect(invoke(channels.storage.getNotes, createEvent())).resolves.toEqual([note]);
    await expect(invoke(channels.storage.getNotesWithAccessState, createEvent())).resolves.toEqual({
      notes: [note],
      status: NoteAccessStatus.AVAILABLE
    });
    await expect(invoke(channels.storage.getNotesFolderLocation, createEvent())).resolves.toBe("/private/notes");
    emit(channels.storage.setNote, createEvent(), note);
    emit(channels.storage.setNoteOrder, createEvent(), [note.id]);
    emit(channels.storage.deleteNote, createEvent(), note.id);
    emit(channels.storage.deleteAllNotes, createEvent());

    expect(noteService.setNote).toHaveBeenCalledWith(note);
    expect(noteService.setNoteOrder).toHaveBeenCalledWith([note.id]);
    expect(noteService.deleteNote).toHaveBeenCalledWith(note.id);
    expect(noteService.deleteAllNotes).toHaveBeenCalledOnce();
    expect(firstWindow.webContents.send).toHaveBeenCalledWith(channels.storage.onNotesChange, { type: "setNote", note });
    expect(secondWindow.webContents.send).toHaveBeenCalledWith(channels.storage.onNotesChange, { type: "deleteAllNotes" });
  });
});

function createEvent() {
  return {
    sender: {
      send: vi.fn()
    }
  };
}

async function invoke(channel: string, event: ReturnType<typeof createEvent>): Promise<unknown> {
  const handler = handlers.get(channel);

  if (!handler) {
    throw new Error(`No IPC handler registered for ${channel}.`);
  }

  return handler(event);
}

function emit(channel: string, event: ReturnType<typeof createEvent>, ...args: unknown[]): void {
  const listener = listeners.get(channel);

  if (!listener) {
    throw new Error(`No IPC listener registered for ${channel}.`);
  }

  listener(event, ...args);
}
