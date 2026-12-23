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
import { RestoreCheckpointService, RESTORE_CHECKPOINT_ARCHIVE_FILE_NAME } from "../../../../electron/storage/RestoreCheckpointService";
import { BackupArchiveReader } from "../../../../electron/storage/BackupArchiveReader";
import { BackupArchiveService } from "../../../../electron/storage/BackupArchiveService";

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => fs.promises.rm(directory, { force: true, recursive: true })));
});

describe("RestoreCheckpointService", () => {
  it("keeps the previous checkpoint until a newly created archive has been validated", async () => {
    const backupDirectory = await fs.promises.mkdtemp(path.join(os.tmpdir(), "axion-notes-restore-checkpoint-"));
    temporaryDirectories.push(backupDirectory);
    const createRestoreCheckpoint = vi.fn(async (archivePath: string) => {
      await fs.promises.writeFile(archivePath, createRestoreCheckpoint.mock.calls.length === 1 ? "valid-new" : "invalid", "utf-8");
    });
    const readArchive = vi.fn(async (archivePath: string) => {
      const content = await fs.promises.readFile(archivePath, "utf-8");

      if (content === "invalid") {
        throw new Error("Invalid archive");
      }

      return { createdAt: content === "valid-existing" ? "2026-11-28T10:00:00.000Z" : "2026-11-28T11:00:00.000Z" };
    });
    const archivePath = path.join(backupDirectory, RESTORE_CHECKPOINT_ARCHIVE_FILE_NAME);
    await fs.promises.writeFile(archivePath, "valid-existing", "utf-8");
    const service = new RestoreCheckpointService(
      backupDirectory,
      { createRestoreCheckpoint } as unknown as BackupArchiveService,
      { readArchive } as unknown as BackupArchiveReader
    );

    await expect(service.createCheckpoint()).resolves.toEqual({ createdAt: "2026-11-28T11:00:00.000Z" });
    await expect(service.getState()).resolves.toEqual({ createdAt: "2026-11-28T11:00:00.000Z" });

    await expect(service.createCheckpoint()).rejects.toThrow("Invalid archive");
    await expect(service.getState()).resolves.toEqual({ createdAt: "2026-11-28T11:00:00.000Z" });
    await expect(service.getArchivePathIfAvailable()).resolves.toBe(archivePath);
  });

  it("does not expose a missing or corrupt checkpoint", async () => {
    const backupDirectory = await fs.promises.mkdtemp(path.join(os.tmpdir(), "axion-notes-restore-checkpoint-"));
    temporaryDirectories.push(backupDirectory);
    const service = new RestoreCheckpointService(
      backupDirectory,
      { createRestoreCheckpoint: vi.fn() } as unknown as BackupArchiveService,
      { readArchive: vi.fn().mockRejectedValue(new Error("Missing archive")) } as unknown as BackupArchiveReader
    );

    await expect(service.getState()).resolves.toBeUndefined();
    await expect(service.getArchivePathIfAvailable()).resolves.toBeUndefined();
  });
});
