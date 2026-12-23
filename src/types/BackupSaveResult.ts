/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
export enum BackupSaveStatus {
  CANCELLED = "cancelled",
  FAILED = "failed",
  SAVED = "saved"
}

export type BackupSaveResult = {
  status: BackupSaveStatus;
};
