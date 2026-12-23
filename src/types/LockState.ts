/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
export type LockState = {
  isLocked: boolean;
  isRecoveryRequired: boolean;
  unlockCooldownUntil?: string;
};
