/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { RestorePlan } from "./RestorePlan";

export enum RestoreInspectStatus {
  DAMAGED_ARCHIVE = "damagedArchive",
  FAILED = "failed",
  INVALID_ARCHIVE = "invalidArchive",
  INVALID_PASSWORD = "invalidPassword",
  NOT_AXION_NOTES_BACKUP = "notAxionNotesBackup",
  PASSWORD_REQUIRED = "passwordRequired",
  READY = "ready",
  UNSUPPORTED_VERSION = "unsupportedVersion"
}

export type RestoreInspectResult = {
  plan?: RestorePlan;
  status: RestoreInspectStatus;
  version?: number;
};
