/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { KeyDerivationAlgorithm } from "./KeyDerivationAlgorithm";

export type KeyDerivationRecord = {
  algorithm: KeyDerivationAlgorithm;
  salt: string;
  keyLength: number;
};
