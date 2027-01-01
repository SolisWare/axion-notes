/**
 * Copyright (c) 2027 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { NoteType } from "../types/NoteType";
import { Formatter } from "./dt-formatter/Formatter";

type NoteWithDateFields = Omit<NoteType, "createdOn" | "lastModifiedOn" | "pinnedOn"> & {
  createdOn: Date | string;
  lastModifiedOn: Date | string;
  pinnedOn?: Date | string;
};

export function normalizeNoteDates(note: NoteWithDateFields): NoteType {
  return {
    ...note,
    createdOn: Formatter.toDate(note.createdOn),
    lastModifiedOn: Formatter.toDate(note.lastModifiedOn),
    pinnedOn: Formatter.toOptionalDate(note.pinnedOn)
  };
}
