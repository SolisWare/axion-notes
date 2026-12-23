/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { channels } from "../../../../electron/ipc/channels";
import { registerRestoreIpc } from "../../../../electron/ipc/restoreIpc";
import { BackupArchiveReadError, BackupArchiveReadFailure } from "../../../../electron/storage/BackupArchiveReader";
import { RestoreApplyStatus } from "../../../../src/types/RestoreApplyResult";
import { RestoreChooseStatus } from "../../../../src/types/RestoreChooseResult";
import { RestoreInspectStatus } from "../../../../src/types/RestoreInspectResult";
import { RestoreNotesMode } from "../../../../src/types/RestoreNotesMode";
import { RestoreSettingsMode } from "../../../../src/types/RestoreSettingsMode";
import { RESTORE_CHECKPOINT_REFERENCE } from "../../../../src/backup/restoreCheckpoint";

const { fromWebContents, handlers, showOpenDialog } = vi.hoisted(() => ({
  fromWebContents: vi.fn(() => undefined),
  handlers: new Map<string, (...args: unknown[]) => unknown>(),
  showOpenDialog: vi.fn()
}));

vi.mock("electron", () => ({
  BrowserWindow: { fromWebContents },
  dialog: { showOpenDialog },
  ipcMain: { handle: vi.fn((channel: string, handler: (...args: unknown[]) => unknown) => handlers.set(channel, handler)) }
}));

beforeEach(() => {
  handlers.clear();
  fromWebContents.mockReset();
  fromWebContents.mockReturnValue(undefined);
  showOpenDialog.mockReset();
});

describe("restore IPC", () => {
  it("returns the persisted restore state", async () => {
    const restoreStateStorage = {
      getState: vi.fn().mockResolvedValue({
        lastRestoredAt: "2026-11-07T12:00:00.000Z",
        version: 1
      })
    };
    registerRestoreIpc({
      backupArchiveReader: { readArchive: vi.fn() },
      lockStateService: { getIsLocked: vi.fn(() => false) },
      noteService: { isEncryptionUnlocked: vi.fn(() => true) },
      restoreStateStorage,
      restoreService: { applyRestore: vi.fn(), inspectRestore: vi.fn() }
    } as never);

    await expect(invoke(channels.restore.getState)).resolves.toEqual({
      lastRestoredAt: "2026-11-07T12:00:00.000Z",
      version: 1
    });
    expect(restoreStateStorage.getState).toHaveBeenCalledOnce();
  });

  it("returns validated checkpoint metadata and restores the checkpoint without replacing it", async () => {
    const archive = { notes: [] };
    const restoreCheckpointService = {
      getArchivePathIfAvailable: vi.fn().mockResolvedValue("/tmp/restore-checkpoint.zip"),
      getState: vi.fn().mockResolvedValue({ createdAt: "2026-11-28T10:00:00.000Z" })
    };
    const backupArchiveReader = { readArchive: vi.fn().mockResolvedValue(archive) };
    const restoreService = { applyRestore: vi.fn().mockResolvedValue({ lastRestoredAt: "2026-11-28T11:00:00.000Z", version: 1 }), inspectRestore: vi.fn().mockResolvedValue({}) };
    registerRestoreIpc({
      backupArchiveReader,
      lockStateService: { getIsLocked: vi.fn(() => false) },
      noteService: { isEncryptionUnlocked: vi.fn(() => true) },
      restoreCheckpointService,
      restoreStateStorage: { getState: vi.fn() },
      restoreService
    } as never);

    await expect(invoke(channels.restore.getCheckpointState)).resolves.toEqual({ createdAt: "2026-11-28T10:00:00.000Z" });
    await expect(invoke(channels.restore.apply, RESTORE_CHECKPOINT_REFERENCE, {
      notesMode: RestoreNotesMode.REPLACE_CURRENT,
      settingsMode: RestoreSettingsMode.RESTORE_BACKUP
    })).resolves.toEqual({ state: { lastRestoredAt: "2026-11-28T11:00:00.000Z", version: 1 }, status: RestoreApplyStatus.APPLIED });

    expect(backupArchiveReader.readArchive).toHaveBeenCalledWith("/tmp/restore-checkpoint.zip");
    expect(restoreService.applyRestore).toHaveBeenCalledWith(archive, {
      notesMode: RestoreNotesMode.REPLACE_CURRENT,
      settingsMode: RestoreSettingsMode.RESTORE_BACKUP
    }, expect.any(Function), false);
  });

  it("does not expose restore history while the app is locked", async () => {
    const restoreStateStorage = { getState: vi.fn() };
    registerRestoreIpc({
      backupArchiveReader: { readArchive: vi.fn() },
      lockStateService: { getIsLocked: vi.fn(() => true) },
      noteService: { isEncryptionUnlocked: vi.fn(() => true) },
      restoreStateStorage,
      restoreService: { applyRestore: vi.fn(), inspectRestore: vi.fn() }
    } as never);

    await expect(invoke(channels.restore.getState)).resolves.toBeUndefined();
    expect(restoreStateStorage.getState).not.toHaveBeenCalled();
  });

  it("selects a user-chosen backup ZIP and applies a revalidated archive", async () => {
    const archive = { notes: [] };
    const backupArchiveReader = { readArchive: vi.fn().mockResolvedValue(archive) };
    const restoreService = {
      applyRestore: vi.fn().mockResolvedValue({ lastRestoredAt: "2026-11-07T12:00:00.000Z", version: 1 }),
      inspectRestore: vi.fn().mockResolvedValue({ incomingNotesCount: 1 })
    };
    registerRestoreIpc({
      backupArchiveReader,
      lockStateService: { getIsLocked: vi.fn(() => false) },
      noteService: { isEncryptionUnlocked: vi.fn(() => true) },
      restoreService
    } as never);
    showOpenDialog.mockResolvedValue({ canceled: false, filePaths: ["/tmp/backup.zip"] });

    await expect(invoke(channels.restore.chooseArchive)).resolves.toEqual({ filePath: "/tmp/backup.zip", status: RestoreChooseStatus.SELECTED });
    await expect(invoke(channels.restore.inspect, "/tmp/backup.zip")).resolves.toEqual({ plan: { incomingNotesCount: 1 }, status: "ready" });
    await expect(invoke(channels.restore.apply, "/tmp/backup.zip", {
      notesMode: RestoreNotesMode.REPLACE_CURRENT,
      settingsMode: RestoreSettingsMode.KEEP_CURRENT
    })).resolves.toEqual({ state: { lastRestoredAt: "2026-11-07T12:00:00.000Z", version: 1 }, status: RestoreApplyStatus.APPLIED });
    expect(backupArchiveReader.readArchive).toHaveBeenCalledWith("/tmp/backup.zip");
  });

  it("does not expose restore actions while the app is locked", async () => {
    const backupArchiveReader = { readArchive: vi.fn() };
    const restoreService = { applyRestore: vi.fn(), inspectRestore: vi.fn() };
    registerRestoreIpc({
      backupArchiveReader,
      lockStateService: { getIsLocked: vi.fn(() => true) },
      noteService: { isEncryptionUnlocked: vi.fn(() => true) },
      restoreService
    } as never);

    await expect(invoke(channels.restore.chooseArchive)).resolves.toEqual({ status: RestoreChooseStatus.FAILED });
    await expect(invoke(channels.restore.apply, "/tmp/backup.zip", {
      notesMode: RestoreNotesMode.REPLACE_CURRENT,
      settingsMode: RestoreSettingsMode.KEEP_CURRENT
    })).resolves.toEqual({ status: RestoreApplyStatus.FAILED });
  });

  it("requires a password only for a locked encrypted library", async () => {
    const backupArchiveReader = { readArchive: vi.fn().mockResolvedValue({ notes: [] }) };
    const restoreService = { applyRestore: vi.fn(), inspectRestore: vi.fn() };
    const noteService = {
      isEncryptionUnlocked: vi.fn(() => false),
      verifyEncryptionPassword: vi.fn().mockResolvedValue(false)
    };
    registerRestoreIpc({
      backupArchiveReader,
      lockStateService: { getIsLocked: vi.fn(() => false) },
      noteService,
      restoreService
    } as never);

    await expect(invoke(channels.restore.inspect, "/tmp/backup.zip")).resolves.toEqual({ status: RestoreInspectStatus.PASSWORD_REQUIRED });
    await expect(invoke(channels.restore.inspect, "/tmp/backup.zip", "wrong-password")).resolves.toEqual({ status: RestoreInspectStatus.INVALID_PASSWORD });
    await expect(invoke(channels.restore.apply, "/tmp/backup.zip", {
      notesMode: RestoreNotesMode.REPLACE_CURRENT,
      settingsMode: RestoreSettingsMode.KEEP_CURRENT
    })).resolves.toEqual({ status: RestoreApplyStatus.PASSWORD_REQUIRED });
    await expect(invoke(channels.restore.apply, "/tmp/backup.zip", {
      notesMode: RestoreNotesMode.REPLACE_CURRENT,
      password: "wrong-password",
      settingsMode: RestoreSettingsMode.KEEP_CURRENT
    })).resolves.toEqual({ status: RestoreApplyStatus.INVALID_PASSWORD });
    expect(restoreService.inspectRestore).not.toHaveBeenCalled();
    expect(restoreService.applyRestore).not.toHaveBeenCalled();
  });

  it("verifies the supplied password and passes it into encrypted inspection and restore", async () => {
    const archive = { notes: [] };
    const backupArchiveReader = { readArchive: vi.fn().mockResolvedValue(archive) };
    const restoreService = {
      applyRestore: vi.fn().mockResolvedValue({ lastRestoredAt: "2026-11-07T12:00:00.000Z", version: 1 }),
      inspectRestore: vi.fn().mockResolvedValue({ incomingNotesCount: 1 })
    };
    const noteService = {
      isEncryptionUnlocked: vi.fn(() => false),
      verifyEncryptionPassword: vi.fn().mockResolvedValue(true)
    };
    registerRestoreIpc({
      backupArchiveReader,
      lockStateService: { getIsLocked: vi.fn(() => false) },
      noteService,
      restoreService
    } as never);
    const restoreOptions = {
      notesMode: RestoreNotesMode.REPLACE_CURRENT,
      password: "correct-password",
      settingsMode: RestoreSettingsMode.KEEP_CURRENT
    };

    await expect(invoke(channels.restore.inspect, "/tmp/backup.zip", "correct-password")).resolves.toEqual({
      plan: { incomingNotesCount: 1 },
      status: RestoreInspectStatus.READY
    });
    await expect(invoke(channels.restore.apply, "/tmp/backup.zip", restoreOptions)).resolves.toEqual({
      state: { lastRestoredAt: "2026-11-07T12:00:00.000Z", version: 1 },
      status: RestoreApplyStatus.APPLIED
    });

    expect(noteService.verifyEncryptionPassword).toHaveBeenNthCalledWith(1, "correct-password");
    expect(noteService.verifyEncryptionPassword).toHaveBeenNthCalledWith(2, "correct-password");
    expect(restoreService.inspectRestore).toHaveBeenCalledWith(archive, "correct-password");
    expect(restoreService.applyRestore).toHaveBeenCalledWith(archive, restoreOptions, expect.any(Function), true);
  });

  it("forwards restore progress to the calling renderer", async () => {
    const archive = { notes: [] };
    const send = vi.fn();
    const restoreService = {
      applyRestore: vi.fn().mockImplementation(async (_archive, _options, onProgress) => {
        onProgress({ current: 1, phase: "processingNotes", progress: 43, total: 3 });
        return { lastRestoredAt: "2026-11-07T12:00:00.000Z", version: 1 };
      }),
      inspectRestore: vi.fn()
    };
    registerRestoreIpc({
      backupArchiveReader: { readArchive: vi.fn().mockResolvedValue(archive) },
      lockStateService: { getIsLocked: vi.fn(() => false) },
      noteService: { isEncryptionUnlocked: vi.fn(() => true) },
      restoreService
    } as never);

    await expect(invoke(channels.restore.apply, "/tmp/backup.zip", {
      notesMode: RestoreNotesMode.REPLACE_CURRENT,
      settingsMode: RestoreSettingsMode.KEEP_CURRENT
    }, { sender: { isDestroyed: () => false, send } })).resolves.toEqual({
      state: { lastRestoredAt: "2026-11-07T12:00:00.000Z", version: 1 },
      status: RestoreApplyStatus.APPLIED
    });

    expect(send).toHaveBeenNthCalledWith(1, channels.restore.onProgress, {
      phase: "readingArchive",
      progress: 0
    });
    expect(send).toHaveBeenNthCalledWith(2, channels.restore.onProgress, {
      current: 1,
      phase: "processingNotes",
      progress: 43,
      total: 3
    });
  });

  it("reports an invalid archive separately from restore read or write failures", async () => {
    const invalidArchiveError = new BackupArchiveReadError(BackupArchiveReadFailure.INVALID_ARCHIVE, "Invalid archive");
    const backupArchiveReader = { readArchive: vi.fn().mockRejectedValueOnce(invalidArchiveError).mockRejectedValueOnce(new Error("Disk error")) };
    const restoreService = { applyRestore: vi.fn(), inspectRestore: vi.fn() };
    registerRestoreIpc({
      backupArchiveReader,
      lockStateService: { getIsLocked: vi.fn(() => false) },
      noteService: { isEncryptionUnlocked: vi.fn(() => true) },
      restoreService
    } as never);

    await expect(invoke(channels.restore.inspect, "/tmp/invalid.zip")).resolves.toEqual({ status: RestoreInspectStatus.DAMAGED_ARCHIVE });
    await expect(invoke(channels.restore.inspect, "/tmp/unreadable.zip")).resolves.toEqual({ status: RestoreInspectStatus.FAILED });
  });

  it("identifies non-Axion archives and unsupported archive versions", async () => {
    const backupArchiveReader = {
      readArchive: vi.fn()
        .mockRejectedValueOnce(new BackupArchiveReadError(BackupArchiveReadFailure.NOT_AXION_NOTES_BACKUP, "Not an Axion Notes backup"))
        .mockRejectedValueOnce(new BackupArchiveReadError(BackupArchiveReadFailure.UNSUPPORTED_VERSION, "Unsupported version", 2))
    };
    registerRestoreIpc({
      backupArchiveReader,
      lockStateService: { getIsLocked: vi.fn(() => false) },
      noteService: { isEncryptionUnlocked: vi.fn(() => true) },
      restoreService: { applyRestore: vi.fn(), inspectRestore: vi.fn() }
    } as never);

    await expect(invoke(channels.restore.inspect, "/tmp/not-axion.zip")).resolves.toEqual({
      status: RestoreInspectStatus.NOT_AXION_NOTES_BACKUP
    });
    await expect(invoke(channels.restore.inspect, "/tmp/future.zip")).resolves.toEqual({
      status: RestoreInspectStatus.UNSUPPORTED_VERSION,
      version: 2
    });
  });

  it("uses the requesting window and exposes ZIP archives before all files in the restore picker", async () => {
    const parentWindow = { id: 1 };
    fromWebContents.mockReturnValue(parentWindow);
    registerRestoreIpc({
      backupArchiveReader: { readArchive: vi.fn() },
      lockStateService: { getIsLocked: vi.fn(() => false) },
      noteService: { isEncryptionUnlocked: vi.fn(() => true) },
      restoreStateStorage: { getState: vi.fn() },
      restoreService: { applyRestore: vi.fn(), inspectRestore: vi.fn() }
    } as never);
    showOpenDialog.mockResolvedValue({ canceled: true, filePaths: [] });

    await expect(invoke(channels.restore.chooseArchive, { sender: {} })).resolves.toEqual({ status: RestoreChooseStatus.CANCELLED });

    expect(showOpenDialog).toHaveBeenCalledWith(parentWindow, expect.objectContaining({
      filters: [
        { extensions: ["zip"], name: "Axion Notes backups (.zip)" },
        { extensions: ["*"], name: "All files" }
      ],
      properties: ["openFile"]
    }));
  });

  it("uses an unparented picker when no requesting window exists and accepts a file chosen through All files", async () => {
    registerRestoreIpc({
      backupArchiveReader: { readArchive: vi.fn() },
      lockStateService: { getIsLocked: vi.fn(() => false) },
      noteService: { isEncryptionUnlocked: vi.fn(() => true) },
      restoreStateStorage: { getState: vi.fn() },
      restoreService: { applyRestore: vi.fn(), inspectRestore: vi.fn() }
    } as never);
    showOpenDialog.mockResolvedValue({ canceled: false, filePaths: ["/tmp/not-a-backup.txt"] });

    await expect(invoke(channels.restore.chooseArchive)).resolves.toEqual({
      filePath: "/tmp/not-a-backup.txt",
      status: RestoreChooseStatus.SELECTED
    });
    expect(showOpenDialog).toHaveBeenCalledWith(expect.objectContaining({
      filters: [
        { extensions: ["zip"], name: "Axion Notes backups (.zip)" },
        { extensions: ["*"], name: "All files" }
      ]
    }));
  });

  it("reports invalid archives and failures when applying a restore", async () => {
    const invalidArchiveError = new BackupArchiveReadError(BackupArchiveReadFailure.INVALID_ARCHIVE, "Invalid archive");
    const backupArchiveReader = {
      readArchive: vi.fn().mockRejectedValueOnce(invalidArchiveError).mockRejectedValueOnce(new Error("Disk error"))
    };
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    registerRestoreIpc({
      backupArchiveReader,
      lockStateService: { getIsLocked: vi.fn(() => false) },
      noteService: { isEncryptionUnlocked: vi.fn(() => true) },
      restoreStateStorage: { getState: vi.fn() },
      restoreService: { applyRestore: vi.fn(), inspectRestore: vi.fn() }
    } as never);
    const options = { notesMode: RestoreNotesMode.REPLACE_CURRENT, settingsMode: RestoreSettingsMode.KEEP_CURRENT };

    await expect(invoke(channels.restore.apply, "/tmp/invalid.zip", options)).resolves.toEqual({ status: RestoreApplyStatus.DAMAGED_ARCHIVE });
    await expect(invoke(channels.restore.apply, "/tmp/unreadable.zip", options)).resolves.toEqual({ status: RestoreApplyStatus.FAILED });

    expect(warn).toHaveBeenCalledWith("Failed to restore backup:", expect.any(Error));
  });

  it("does not send restore progress to a destroyed renderer", async () => {
    const event = { sender: { isDestroyed: vi.fn(() => true), send: vi.fn() } };
    const restoreService = {
      applyRestore: vi.fn().mockImplementation(async (_archive, _options, onProgress) => {
        onProgress({ phase: "processingNotes", progress: 50 });
        return { version: 1 };
      }),
      inspectRestore: vi.fn()
    };
    registerRestoreIpc({
      backupArchiveReader: { readArchive: vi.fn().mockResolvedValue({ notes: [] }) },
      lockStateService: { getIsLocked: vi.fn(() => false) },
      noteService: { isEncryptionUnlocked: vi.fn(() => true) },
      restoreStateStorage: { getState: vi.fn() },
      restoreService
    } as never);

    await invoke(channels.restore.apply, "/tmp/backup.zip", {
      notesMode: RestoreNotesMode.REPLACE_CURRENT,
      settingsMode: RestoreSettingsMode.KEEP_CURRENT
    }, event);

    expect(event.sender.send).not.toHaveBeenCalled();
  });
});

async function invoke(channel: string, ...args: unknown[]): Promise<unknown> {
  const handler = handlers.get(channel);

  if (!handler) {
    throw new Error(`No IPC handler registered for ${channel}.`);
  }

  const event = args.at(-1);
  const hasEvent = typeof event === "object" && event !== null && "sender" in event;

  return handler(hasEvent ? args.pop() : {}, ...args);
}
