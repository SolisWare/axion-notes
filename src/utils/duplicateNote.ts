/**
 * Copyright (c) 2027 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { nanoid } from "nanoid";
import { NoteType } from "../types/NoteType";
import { isPinnedNote } from "./noteSorting";

export function duplicateNote(note: NoteType, now = new Date()): NoteType {
  return {
    ...note,
    id: nanoid(),
    createdOn: now,
    lastModifiedOn: now,
    pinnedOn: isPinnedNote(note) ? now : undefined,
    pinnedFromNoteIds: undefined
  };
}
