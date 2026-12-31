/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { NoteAccessStatus } from "../../types/NoteAccessStatus";
import { NoteType } from "../../types/NoteType";
import { NotesChangeEvent } from "../../types/NotesChangeEvent";
import { NotesWithAccessState } from "../../types/NotesWithAccessState";
import i18n from "../../i18n/i18n";
import { deleteAllNotes, deleteNote, getNotes, keepPendingNote, setNote, setNoteOrder } from "./noteStorage";

type NotesChangeListener = (event: NotesChangeEvent) => void;

const notesChangeListeners = new Set<NotesChangeListener>();

function notifyNotesChange(event: NotesChangeEvent): void {
  notesChangeListeners.forEach((listener) => {
    listener(event);
  });
}

export function replaceBrowserNotes(notes: NoteType[]): void {
  deleteAllNotes();
  notifyNotesChange({ type: "deleteAllNotes" });

  notes.forEach((note) => {
    setNote(note);
    notifyNotesChange({ type: "setNote", note });
  });

  const noteIds = notes.map((note) => note.id);
  setNoteOrder(noteIds);
  notifyNotesChange({ type: "setNoteOrder", noteIds });
}

export const storageApi = {

  setNote: (note: NoteType) => {
    try {
      setNote(note);
    } catch (err) {
      keepPendingNote(note);
      console.error("Failed to save browser note:", err);
    }
    notifyNotesChange({ type: "setNote", note });
  },

  setNoteOrder: (noteIds: string[]) => {
    try {
      setNoteOrder(noteIds);
      notifyNotesChange({
        type: "setNoteOrder",
        noteIds
      });
    } catch (err) {
      console.error("Failed to save browser note order:", err);
    }
  },

  getNotes: async (): Promise<NoteType[]> => {
    try {
      return await getNotes();
    } catch (err) {
      console.error("Failed to load browser notes:", err);
      return [];
    }
  },

  getNotesWithAccessState: async (): Promise<NotesWithAccessState> => {
    return {
      status: NoteAccessStatus.AVAILABLE,
      notes: await storageApi.getNotes()
    };
  },

  getNotesFolderLocation: async (): Promise<string> => {
    return i18n.t("localStorage");
  },

  getBackupFolderLocation: async (): Promise<string> => {
    return "";
  },

  openAppDataFolder: async (): Promise<boolean> => {
    return false;
  },

  deleteNote: (noteId: string) => {
    try {
      deleteNote(noteId);
      notifyNotesChange({
        type: "deleteNote",
        noteId
      });
    } catch (err) {
      console.error("Failed to delete browser note:", err);
    }
  },

  deleteAllNotes: () => {
    try {
      deleteAllNotes();
      notifyNotesChange({
        type: "deleteAllNotes"
      });
    } catch (err) {
      console.error("Failed to delete all browser notes:", err);
    }
  },

  onNotesChange: (callback: NotesChangeListener) => {
    notesChangeListeners.add(callback);

    return () => {
      notesChangeListeners.delete(callback);
    };
  }
};
