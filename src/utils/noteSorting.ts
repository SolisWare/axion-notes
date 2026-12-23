/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { NoteType } from "../types/NoteType";
import { NoteSortOrder } from "../settings/noteSortOrder";

export function sortNotes(notes: NoteType[], notesSortOrder: NoteSortOrder): NoteType[] {
  if (notesSortOrder === NoteSortOrder.CUSTOM) {
    return getPinnedNotesFirst(notes);
  }

  const pinnedNotes = notes.filter(isPinnedNote);
  const unpinnedNotes = notes.filter((note) => !isPinnedNote(note));

  return [
    ...pinnedNotes,
    ...sortNotesByOrder(unpinnedNotes, notesSortOrder)
  ];
}

export function isPinnedNote(note: NoteType): boolean {
  return note.isPinned === true;
}

function getPinnedNotesFirst(notes: NoteType[]): NoteType[] {
  return [
    ...notes.filter(isPinnedNote),
    ...notes.filter((note) => !isPinnedNote(note))
  ];
}

function sortNotesByOrder(notes: NoteType[], notesSortOrder: NoteSortOrder): NoteType[] {
  return notes
    .map((note, index) => ({ note, index }))
    .sort((first, second) => {
      const sortResult = compareNotes(first.note, second.note, notesSortOrder);

      return sortResult === 0 ? first.index - second.index : sortResult;
    })
    .map(({ note }) => note);
}

function compareNotes(firstNote: NoteType, secondNote: NoteType, notesSortOrder: NoteSortOrder): number {
  switch (notesSortOrder) {
    case NoteSortOrder.TITLE_ASC:
      return getNoteTitle(firstNote).localeCompare(getNoteTitle(secondNote), undefined, { sensitivity: "base" });
    case NoteSortOrder.TITLE_DESC:
      return getNoteTitle(secondNote).localeCompare(getNoteTitle(firstNote), undefined, { sensitivity: "base" });
    case NoteSortOrder.LAST_MODIFIED:
      return secondNote.lastModifiedOn.getTime() - firstNote.lastModifiedOn.getTime();
    case NoteSortOrder.DATE_CREATED_DESC:
      return secondNote.createdOn.getTime() - firstNote.createdOn.getTime();
    case NoteSortOrder.DATE_CREATED_ASC:
    default:
      return firstNote.createdOn.getTime() - secondNote.createdOn.getTime();
  }
}

function getNoteTitle(note: NoteType): string {
  return note.title?.trim() || note.content.trim();
}
