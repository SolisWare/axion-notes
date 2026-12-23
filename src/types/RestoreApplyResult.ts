/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { RestoreState } from "./RestoreState";

export enum RestoreApplyStatus {
  APPLIED = "applied",
  DAMAGED_ARCHIVE = "damagedArchive",
  FAILED = "failed",
  INVALID_ARCHIVE = "invalidArchive",
  INVALID_PASSWORD = "invalidPassword",
  NOT_AXION_NOTES_BACKUP = "notAxionNotesBackup",
  PASSWORD_REQUIRED = "passwordRequired",
  UNSUPPORTED_VERSION = "unsupportedVersion"
}

export type RestoreApplyResult = {
  state?: RestoreState;
  status: RestoreApplyStatus;
  version?: number;
};
