/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { BackupState } from "./BackupState";

export enum BackupDeleteStatus {
  DELETED = "deleted",
  FAILED = "failed"
}

export type BackupDeleteResult = {
  status: BackupDeleteStatus;
  state?: BackupState;
};
