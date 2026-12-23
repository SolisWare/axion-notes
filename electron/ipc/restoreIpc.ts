/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { BrowserWindow, dialog, OpenDialogOptions } from "electron";
import { RestoreService } from "../storage/RestoreService";
import { RestoreStateStorage } from "../storage/RestoreStateStorage";
import { RestoreApplyOptions } from "../../src/types/RestoreApplyOptions";
import { BackupArchiveReadError, BackupArchiveReadFailure, BackupArchiveReader } from "../storage/BackupArchiveReader";
import { NoteService } from "../storage/NoteService";
import { LockStateService } from "../security/LockStateService";
import { RestoreApplyResult, RestoreApplyStatus } from "../../src/types/RestoreApplyResult";
import { RestoreChooseResult, RestoreChooseStatus } from "../../src/types/RestoreChooseResult";
import { RestoreInspectResult, RestoreInspectStatus } from "../../src/types/RestoreInspectResult";
import { RestoreState } from "../../src/types/RestoreState";
import { RestoreProgressEvent, RestoreProgressPhase } from "../../src/types/RestoreProgressEvent";
import { RestoreCheckpointState } from "../../src/types/RestoreCheckpointState";
import { RESTORE_CHECKPOINT_REFERENCE } from "../../src/backup/restoreCheckpoint";
import { channels } from "./channels";
import { protectedHandle } from "./protectedIpc";
import { RestoreCheckpointService } from "../storage/RestoreCheckpointService";

type RestoreIpcOptions = {
  backupArchiveReader: BackupArchiveReader;
  lockStateService: LockStateService;
  noteService: NoteService;
  restoreStateStorage: RestoreStateStorage;
  restoreService: RestoreService;
  restoreCheckpointService: RestoreCheckpointService;
};

export function registerRestoreIpc(options: RestoreIpcOptions): void {
  protectedHandle<RestoreState | undefined, []>(channels.restore.getState, { ...options, fallback: undefined }, async () => {
    return options.restoreStateStorage.getState();
  });

  protectedHandle<RestoreCheckpointState | undefined, []>(channels.restore.getCheckpointState, { ...options, fallback: undefined }, async () => {
    return options.restoreCheckpointService.getState();
  });

  protectedHandle<RestoreChooseResult, []>(channels.restore.chooseArchive, { ...options, fallback: { status: RestoreChooseStatus.FAILED } }, async (event) => {
    const dialogOptions: OpenDialogOptions = {
      filters: [
        { extensions: ["zip"], name: "Axion Notes backups (.zip)" },
        { extensions: ["*"], name: "All files" }
      ],
      properties: ["openFile"],
      title: "Restore backup"
    };
    const parentWindow = BrowserWindow.fromWebContents(event.sender);
    const result = parentWindow ? await dialog.showOpenDialog(parentWindow, dialogOptions) : await dialog.showOpenDialog(dialogOptions);

    if (result.canceled || result.filePaths.length === 0) {
      return { status: RestoreChooseStatus.CANCELLED };
    }

    return { filePath: result.filePaths[0], status: RestoreChooseStatus.SELECTED };
  });

  protectedHandle<RestoreApplyResult, [string, RestoreApplyOptions]>(channels.restore.apply, { ...options, fallback: { status: RestoreApplyStatus.FAILED } }, async (event, archivePath, restoreOptions) => {
    if (!options.noteService.isEncryptionUnlocked() && !restoreOptions.password) {
      return { status: RestoreApplyStatus.PASSWORD_REQUIRED };
    }

    try {
      sendRestoreProgress(event, { phase: RestoreProgressPhase.READING_ARCHIVE, progress: 0 });
      const resolvedArchivePath = await resolveArchivePath(archivePath, options.restoreCheckpointService);
      const archive = await options.backupArchiveReader.readArchive(resolvedArchivePath);

      if (!options.noteService.isEncryptionUnlocked() && !await options.noteService.verifyEncryptionPassword(restoreOptions.password!)) {
        return { status: RestoreApplyStatus.INVALID_PASSWORD };
      }

      const state = await options.restoreService.applyRestore(
        archive,
        restoreOptions,
        (progress) => sendRestoreProgress(event, progress),
        archivePath !== RESTORE_CHECKPOINT_REFERENCE
      );

      return { state, status: RestoreApplyStatus.APPLIED };
    } catch (err) {
      console.warn("Failed to restore backup:", err);
      return getApplyFailureResult(err);
    }
  });

  protectedHandle<RestoreInspectResult, [string, string?]>(channels.restore.inspect, { ...options, fallback: { status: RestoreInspectStatus.FAILED } }, async (_event, archivePath, password) => {
    try {
      const resolvedArchivePath = await resolveArchivePath(archivePath, options.restoreCheckpointService);
      const archive = await options.backupArchiveReader.readArchive(resolvedArchivePath);

      if (!options.noteService.isEncryptionUnlocked() && !password) {
        return { status: RestoreInspectStatus.PASSWORD_REQUIRED };
      }

      if (!options.noteService.isEncryptionUnlocked() && !await options.noteService.verifyEncryptionPassword(password!)) {
        return { status: RestoreInspectStatus.INVALID_PASSWORD };
      }

      return { plan: await options.restoreService.inspectRestore(archive, password), status: RestoreInspectStatus.READY };
    } catch (err) {
      console.warn("Failed to inspect backup for restore:", err);
      return getInspectFailureResult(err);
    }
  });
}

async function resolveArchivePath(archivePath: string, restoreCheckpointService: RestoreCheckpointService): Promise<string> {
  if (archivePath !== RESTORE_CHECKPOINT_REFERENCE) {
    return archivePath;
  }

  const checkpointPath = await restoreCheckpointService.getArchivePathIfAvailable();

  if (!checkpointPath) {
    throw new Error("A restore checkpoint is not available.");
  }

  return checkpointPath;
}

function sendRestoreProgress(event: Electron.IpcMainInvokeEvent, progress: RestoreProgressEvent): void {
  if (event.sender && !event.sender.isDestroyed()) {
    event.sender.send(channels.restore.onProgress, progress);
  }
}

function getApplyFailureResult(error: unknown): RestoreApplyResult {
  if (!(error instanceof BackupArchiveReadError)) {
    return { status: RestoreApplyStatus.FAILED };
  }

  switch (error.failure) {
    case BackupArchiveReadFailure.DAMAGED_ARCHIVE:
    case BackupArchiveReadFailure.INVALID_ARCHIVE:
      return { status: RestoreApplyStatus.DAMAGED_ARCHIVE };
    case BackupArchiveReadFailure.NOT_AXION_NOTES_BACKUP:
      return { status: RestoreApplyStatus.NOT_AXION_NOTES_BACKUP };
    case BackupArchiveReadFailure.UNSUPPORTED_VERSION:
      return { status: RestoreApplyStatus.UNSUPPORTED_VERSION, version: error.version };
    case BackupArchiveReadFailure.READ_FAILED:
    default:
      return { status: RestoreApplyStatus.FAILED };
  }
}

function getInspectFailureResult(error: unknown): RestoreInspectResult {
  if (!(error instanceof BackupArchiveReadError)) {
    return { status: RestoreInspectStatus.FAILED };
  }

  switch (error.failure) {
    case BackupArchiveReadFailure.DAMAGED_ARCHIVE:
    case BackupArchiveReadFailure.INVALID_ARCHIVE:
      return { status: RestoreInspectStatus.DAMAGED_ARCHIVE };
    case BackupArchiveReadFailure.NOT_AXION_NOTES_BACKUP:
      return { status: RestoreInspectStatus.NOT_AXION_NOTES_BACKUP };
    case BackupArchiveReadFailure.UNSUPPORTED_VERSION:
      return { status: RestoreInspectStatus.UNSUPPORTED_VERSION, version: error.version };
    case BackupArchiveReadFailure.READ_FAILED:
    default:
      return { status: RestoreInspectStatus.FAILED };
  }
}
