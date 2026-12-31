/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { NoteType } from "../../types/NoteType";
import { Formatter } from "../../utils/dt-formatter/Formatter";

const noteIndexKey = "solisware.axion-notes.notes.index";
const noteKeyPrefix = "solisware.axion-notes.notes";
const pendingNotes = new Map<string, NoteType>();
let pendingSince: number;

function getNoteKey(noteId: string): string {
  return `${noteKeyPrefix}.${noteId}`;
}

function readNoteIds(): string[] {
  const serializedNoteIds = localStorage.getItem(noteIndexKey);

  if (!serializedNoteIds) {
    return [];
  }

  try {
    const noteIds = JSON.parse(serializedNoteIds);

    return Array.isArray(noteIds) ? noteIds.filter((noteId): noteId is string => typeof noteId === "string") : [];
  } catch (err) {
    console.warn("Failed to load browser note index:", err);
    return [];
  }
}

function writeNoteIds(noteIds: string[]): void {
  localStorage.setItem(noteIndexKey, JSON.stringify(noteIds));
}

function readNote(noteId: string): NoteType | null {
  const serializedNote = localStorage.getItem(getNoteKey(noteId));

  if (!serializedNote) {
    return null;
  }

  try {
    const parsed = JSON.parse(serializedNote) as NoteType;

    return {
      ...parsed,
      createdOn: new Date(parsed.createdOn),
      lastModifiedOn: new Date(parsed.lastModifiedOn),
      pinnedOn: Formatter.toOptionalDate(parsed.pinnedOn)
    };
  } catch (err) {
    console.warn(`Skipping corrupt browser note: ${noteId}`, err);
    return null;
  }
}

export function hasPendingNotes(): boolean {
  return pendingNotes.size > 0;
}

export function getPendingSince(): number | undefined {
  return hasPendingNotes() ? pendingSince : undefined;
}

export function getPendingNotes(): NoteType[] {
  return [...pendingNotes.values()];
}

export function keepPendingNote(note: NoteType): void {
  if (!hasPendingNotes()) {
    pendingSince = performance.now();
  }
  pendingNotes.set(note.id, note);
}

export function setNote(note: NoteType): void {
  const noteIds = readNoteIds();

  localStorage.setItem(getNoteKey(note.id), JSON.stringify(note));

  if (!noteIds.includes(note.id)) {
    writeNoteIds([...noteIds, note.id]);
  }
  pendingNotes.delete(note.id);
}

export function setNoteOrder(noteIds: string[]): void {
  // Another tab may have added notes since this tab loaded.
  writeNoteIds([...new Set([...noteIds, ...readNoteIds()])]);
}

export async function getNotes(): Promise<NoteType[]> {
  // Keep the latest edits available when switching between the board and a note window.
  return [...new Set([...readNoteIds(), ...pendingNotes.keys()])]
    .map((id) => pendingNotes.get(id) ?? readNote(id))
    .filter((note): note is NoteType => note !== null);
}

export function deleteNote(noteId: string): void {
  localStorage.removeItem(getNoteKey(noteId));
  writeNoteIds(readNoteIds().filter((storedNoteId) => storedNoteId !== noteId));
  pendingNotes.delete(noteId);
}

export function deleteAllNotes(): void {
  for (let index = localStorage.length - 1; index >= 0; index -= 1) {
    const key = localStorage.key(index);

    if (key?.startsWith(`${noteKeyPrefix}.`)) {
      localStorage.removeItem(key);
    }
  }

  localStorage.removeItem(noteIndexKey);
  pendingNotes.clear();
}
