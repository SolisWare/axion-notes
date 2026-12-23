/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { RestoreCheckpointState } from "../../src/types/RestoreCheckpointState";
import { BackupArchiveReader } from "./BackupArchiveReader";
import { BackupArchiveService } from "./BackupArchiveService";

export const RESTORE_CHECKPOINT_ARCHIVE_FILE_NAME = "restore-checkpoint.zip";

/**
 * Maintains the latest validated recovery archive created before a restore.
 */
export class RestoreCheckpointService {

  public constructor(
    private readonly backupDirectory: string,
    private readonly backupArchiveService: BackupArchiveService,
    private readonly backupArchiveReader: BackupArchiveReader
  ) {
  }

  /**
   * Creates and validates a replacement checkpoint before restore mutations begin.
   */
  public async createCheckpoint(password?: string): Promise<RestoreCheckpointState> {
    const archivePath = this.getArchivePath();
    const pendingArchivePath = `${archivePath}.pending`;

    await fs.promises.rm(pendingArchivePath, { force: true });

    try {
      await this.backupArchiveService.createRestoreCheckpoint(pendingArchivePath, password);
      const checkpoint = await this.backupArchiveReader.readArchive(pendingArchivePath);
      await fs.promises.rename(pendingArchivePath, archivePath);

      return { createdAt: checkpoint.createdAt };
    } catch (error) {
      await fs.promises.rm(pendingArchivePath, { force: true }).catch((): undefined => undefined);
      throw error;
    }
  }

  /**
   * Returns checkpoint metadata only when the saved archive remains valid.
   */
  public async getState(): Promise<RestoreCheckpointState | undefined> {
    try {
      const checkpoint = await this.backupArchiveReader.readArchive(this.getArchivePath());
      return { createdAt: checkpoint.createdAt };
    } catch {
      return undefined;
    }
  }

  public async getArchivePathIfAvailable(): Promise<string | undefined> {
    const state = await this.getState();
    return state ? this.getArchivePath() : undefined;
  }

  private getArchivePath(): string {
    return path.join(this.backupDirectory, RESTORE_CHECKPOINT_ARCHIVE_FILE_NAME);
  }
}
