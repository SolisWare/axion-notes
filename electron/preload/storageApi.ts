/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { NoteType } from "../../src/types/NoteType";
import { NoteAccessStatus } from "../../src/types/NoteAccessStatus";
import { NotesChangeEvent } from "../../src/types/NotesChangeEvent";
import { NotesWithAccessState } from "../../src/types/NotesWithAccessState";
import { channels } from "../ipc/channels";
import { off, on, receive, send } from "./ipcHelpers";

export const storageApi = {

  setNote: (note: NoteType) => {
    send(channels.storage.setNote, note);
  },

  setNoteOrder: (noteIds: string[]) => {
    send(channels.storage.setNoteOrder, noteIds);
  },

  getNotes: async (): Promise<NoteType[]> => {
    try {
      return await receive<NoteType[]>(channels.storage.getNotes);
    } catch (err) {
      console.error('Failed to load notes:', (err as Error).message);
      return [];
    }
  },

  getNotesWithAccessState: async (): Promise<NotesWithAccessState> => {
    try {
      return await receive<NotesWithAccessState>(channels.storage.getNotesWithAccessState);
    } catch (err) {
      console.error('Failed to load notes:', (err as Error).message);
      return {
        status: NoteAccessStatus.AVAILABLE,
        notes: []
      };
    }
  },

  getNotesFolderLocation: async (): Promise<string> => {
    try {
      return await receive<string>(channels.storage.getNotesFolderLocation);
    } catch (err) {
      console.error('Failed to load notes folder location:', (err as Error).message);
      return "";
    }
  },

  getBackupFolderLocation: async (): Promise<string> => {
    try {
      return await receive<string>(channels.storage.getBackupFolderLocation);
    } catch (err) {
      console.error('Failed to load backup folder location:', (err as Error).message);
      return "";
    }
  },

  openAppDataFolder: async (): Promise<boolean> => {
    try {
      return await receive<boolean>(channels.storage.openAppDataFolder);
    } catch (err) {
      console.error("Failed to open Axion Notes data folder:", (err as Error).message);
      return false;
    }
  },

  deleteNote: (noteId: string) => {
    send(channels.storage.deleteNote, noteId);
  },
  
  deleteAllNotes: () => {
    send(channels.storage.deleteAllNotes);
  },

  onNotesChange: (callback: (event: NotesChangeEvent) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, notesChangeEvent: NotesChangeEvent) => {
      callback(notesChangeEvent);
    };

    on(channels.storage.onNotesChange, listener);

    return () => {
      off(channels.storage.onNotesChange, listener);
    };
  }
};
