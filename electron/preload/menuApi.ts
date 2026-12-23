/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { channels } from "../ipc/channels";
import { off, on, send } from "./ipcHelpers";
import { MenuEditSelectionState } from "../../src/types/MenuEditSelectionState";
import { MenuNoteSelectionState } from "../../src/types/MenuNoteSelectionState";
import { RichTextFormatAction } from "../../src/types/RichTextFormatCommand";
import { RichTextFormatState } from "../../src/types/RichTextFormatState";
import { NoteLayoutPreference } from "../../src/settings/NoteLayoutPreference";
import { NoteSortOrder } from "../../src/settings/noteSortOrder";

export const menuApi = {

  onMenuNewNote: (callback: () => void) => {
    const listener = () => callback();
    on(channels.menu.newNote, listener);
    return () => off(channels.menu.newNote, listener);
  },

  onMenuSetNoteLayout: (callback: (layout: NoteLayoutPreference) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, layout: NoteLayoutPreference) => callback(layout);
    on(channels.menu.setNoteLayout, listener);
    return () => off(channels.menu.setNoteLayout, listener);
  },

  onMenuSetNoteSortOrder: (callback: (sortOrder: NoteSortOrder) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, sortOrder: NoteSortOrder) => callback(sortOrder);
    on(channels.menu.setNoteSortOrder, listener);
    return () => off(channels.menu.setNoteSortOrder, listener);
  },

  onMenuResortNotes: (callback: () => void) => {
    const listener = () => callback();
    on(channels.menu.resortNotes, listener);
    return () => off(channels.menu.resortNotes, listener);
  },

  onMenuShowWelcome: (callback: () => void) => {
    const listener = () => callback();
    on(channels.menu.showWelcome, listener);
    return () => off(channels.menu.showWelcome, listener);
  },

  onMenuSelectNote: (callback: () => void) => {
    const listener = () => callback();
    on(channels.menu.selectNote, listener);
    return () => off(channels.menu.selectNote, listener);
  },

  onMenuSelectAllNotes: (callback: () => void) => {
    const listener = () => callback();
    on(channels.menu.selectAllNotes, listener);
    return () => off(channels.menu.selectAllNotes, listener);
  },

  onMenuCancelNoteSelection: (callback: () => void) => {
    const listener = () => callback();
    on(channels.menu.cancelNoteSelection, listener);
    return () => off(channels.menu.cancelNoteSelection, listener);
  },

  onMenuDeleteAllNotes: (callback: () => void) => {
    const listener = () => callback();
    on(channels.menu.deleteAllNotes, listener);
    return () => off(channels.menu.deleteAllNotes, listener);
  },

  onMenuRichTextFormat: (callback: (command: RichTextFormatAction) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, command: RichTextFormatAction) => callback(command);
    on(channels.menu.formatRichText, listener);
    return () => off(channels.menu.formatRichText, listener);
  },
  
  setDeleteAllNotesEnabled: (enabled: boolean) => {
    send(channels.menu.setDeleteAllNotesEnabled, enabled);
  },

  setEditSelectionState: (state: MenuEditSelectionState) => {
    send(channels.menu.setEditSelectionState, state);
  },

  setNoteSelectionState: (state: MenuNoteSelectionState) => {
    send(channels.menu.setNoteSelectionState, state);
  },

  setRichTextFormatState: (state: RichTextFormatState) => {
    send(channels.menu.setRichTextFormatState, state);
  },

  setNewNoteEnabled: (enabled: boolean) => {
    send(channels.menu.setNewNoteEnabled, enabled);
  }
};
