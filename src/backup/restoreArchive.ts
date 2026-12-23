/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { AppThemePreference } from "../settings/AppThemePreference";
import { AppSettings } from "../settings/AppSettings";
import { AppWindowState } from "../settings/AppWindowState";
import { ClipboardClearDelay } from "../settings/ClipboardClearDelay";
import { defaultAppSettings } from "../settings/defaultSettings";
import { NoteFontPreference } from "../settings/NoteFontPreference";
import { NoteLayoutPreference } from "../settings/NoteLayoutPreference";
import { NOTE_CONTENT_FONT_SIZE_OPTIONS, NOTE_TITLE_FONT_SIZE_OPTIONS } from "../settings/NoteFontSize";
import { NoteSortOrder } from "../settings/noteSortOrder";
import { NoteColorPreference } from "../settings/noteColorPreference";
import { NoteSizePreference } from "../settings/noteSizePreference";
import { DateFormat } from "../utils/dt-formatter/DateFormat";
import { TimeFormat } from "../utils/dt-formatter/TimeFormat";
import { isSupportedLanguageCode } from "../i18n/languageConfig";
import { NoteColorKey } from "../theme/NoteColors";
import { BackupContentSelection } from "../types/BackupContentSelection";
import { NoteType } from "../types/NoteType";
import { BackupSource } from "../types/BackupSource";
import { BACKUP_MANIFEST_VERSION, BackupManifest, BackupPreferences, excludedBackupPreferenceKeys, getBackupPreferences } from "./backupArchive";
import { isValidTimestamp } from "./backupValidation";

export type { BackupPreferences } from "./backupArchive";

const manifestFileName = "manifest.json";
const notesFileName = "notes.json";
const noteOrderFileName = "note-order.json";
const appPreferencesFileName = "app-preferences.json";
const mainWindowStateFileName = "main-window-state.json";
const requiredFileNames = [manifestFileName, notesFileName, noteOrderFileName] as const;
const allowedFileNames = new Set<string>([...requiredFileNames, appPreferencesFileName, mainWindowStateFileName]);
const noteIdPattern = /^[A-Za-z0-9_-]{1,128}$/;

export type BackupArchiveFile = {
  fileName: string;
  content: string;
};

export type ValidatedBackupArchive = {
  appSettings?: BackupPreferences;
  contentSelection: BackupContentSelection;
  createdAt: string;
  mainWindowState?: AppWindowState;
  noteOrder: string[];
  notes: NoteType[];
  source: BackupSource;
};

export enum BackupArchiveValidationFailure {
  DAMAGED_ARCHIVE = "damagedArchive",
  NOT_AXION_NOTES_BACKUP = "notAxionNotesBackup",
  UNSUPPORTED_VERSION = "unsupportedVersion"
}

export class BackupArchiveValidationError extends Error {

  public constructor(
    public readonly failure: BackupArchiveValidationFailure,
    message: string,
    public readonly version?: number
  ) {
    super(message);
  }

}

/**
 * Parses extracted backup archive files into a safe, typed restore payload.
 */
export function parseBackupArchive(files: readonly BackupArchiveFile[]): ValidatedBackupArchive {
  const contents = getArchiveContents(files);
  const manifest = parseManifest(contents.get(manifestFileName));
  const notes = parseNotes(contents.get(notesFileName));
  const noteOrder = parseNoteOrder(contents.get(noteOrderFileName), notes);
  const appSettings = parseOptionalPreferences(contents, manifest.contentSelection);
  const mainWindowState = parseOptionalMainWindowState(contents, manifest.contentSelection);

  return {
    appSettings,
    contentSelection: manifest.contentSelection,
    createdAt: manifest.createdAt,
    mainWindowState,
    noteOrder,
    notes,
    source: manifest.source ?? BackupSource.UNKNOWN
  };
}

function getArchiveContents(files: readonly BackupArchiveFile[]): Map<string, string> {
  const contents = new Map<string, string>();

  for (const file of files) {
    if (!allowedFileNames.has(file.fileName)) {
      throw damagedArchive(`Backup archive contains an unsupported file: ${file.fileName}`);
    }

    if (contents.has(file.fileName)) {
      throw damagedArchive(`Backup archive contains a duplicate file: ${file.fileName}`);
    }

    if (typeof file.content !== "string") {
      throw damagedArchive(`Backup archive file is not text: ${file.fileName}`);
    }

    contents.set(file.fileName, file.content);
  }

  for (const fileName of requiredFileNames) {
    if (!contents.has(fileName)) {
      throw notAxionNotesBackup(`Backup archive is missing required file: ${fileName}`);
    }
  }

  return contents;
}

function parseManifest(content: string | undefined): BackupManifest {
  const manifest = parseJson(content, manifestFileName);

  if (!isRecord(manifest)
    || !["version", "createdAt", "contentSelection"].every((key) => Object.hasOwn(manifest, key))) {
    throw notAxionNotesBackup("Backup archive manifest does not identify an Axion Notes backup.");
  }

  if (typeof manifest.version === "number" && manifest.version !== BACKUP_MANIFEST_VERSION) {
    throw unsupportedVersion(manifest.version);
  }

  if (manifest.version !== BACKUP_MANIFEST_VERSION
    || !isValidTimestamp(manifest.createdAt)
    || !isBackupContentSelection(manifest.contentSelection)
    || (manifest.source !== undefined && !isEnumValue(BackupSource, manifest.source))
    || !hasOnlyAllowedKeys(manifest, ["version", "createdAt", "contentSelection", "source"])) {
    throw damagedArchive("Backup archive manifest has an unsupported format.");
  }

  return manifest as BackupManifest;
}

function parseNotes(content: string | undefined): NoteType[] {
  const serializedNotes = parseJson(content, notesFileName);

  if (!Array.isArray(serializedNotes)) {
    throw damagedArchive("Backup archive notes have an unsupported format.");
  }

  const noteIds = new Set<string>();
  return serializedNotes.map((serializedNote) => {
    const note = parseNote(serializedNote);

    if (noteIds.has(note.id)) {
      throw damagedArchive(`Backup archive contains duplicate note ID: ${note.id}`);
    }

    noteIds.add(note.id);
    return note;
  });
}

function parseNoteOrder(content: string | undefined, notes: readonly NoteType[]): string[] {
  const noteOrder = parseJson(content, noteOrderFileName);

  if (!Array.isArray(noteOrder) || noteOrder.some((noteId) => !isNoteId(noteId))) {
    throw damagedArchive("Backup archive note order has an unsupported format.");
  }

  const noteIds = new Set(notes.map((note) => note.id));
  const orderedIds = new Set(noteOrder);

  if (orderedIds.size !== noteOrder.length
    || orderedIds.size !== noteIds.size
    || noteOrder.some((noteId) => !noteIds.has(noteId))) {
    throw damagedArchive("Backup archive note order does not match its notes.");
  }

  return noteOrder;
}

function parseOptionalPreferences(contents: ReadonlyMap<string, string>, selection: BackupContentSelection): BackupPreferences | undefined {
  const content = contents.get(appPreferencesFileName);

  if (selection.appSettings !== contents.has(appPreferencesFileName)) {
    throw damagedArchive("Backup archive preferences do not match its manifest.");
  }

  if (content === undefined) {
    return undefined;
  }

  const preferences = parseJson(content, appPreferencesFileName);

  if (!isBackupPreferences(preferences)) {
    throw damagedArchive("Backup archive preferences have an unsupported format.");
  }

  return getBackupPreferences({ ...defaultAppSettings, ...preferences } as AppSettings);
}

function parseOptionalMainWindowState(contents: ReadonlyMap<string, string>, selection: BackupContentSelection): AppWindowState | undefined {
  const content = contents.get(mainWindowStateFileName);

  if (selection.mainWindowState !== contents.has(mainWindowStateFileName)) {
    throw damagedArchive("Backup archive main-window state does not match its manifest.");
  }

  if (content === undefined) {
    return undefined;
  }

  const state = parseJson(content, mainWindowStateFileName);

  if (!isAppWindowState(state)) {
    throw damagedArchive("Backup archive main-window state has an unsupported format.");
  }

  return state;
}

function parseNote(value: unknown): NoteType {
  if (!isRecord(value)
    || !isNoteId(value.id)
    || !isEnumValue(NoteColorKey, value.bgcolor)
    || typeof value.content !== "string"
    || !isValidTimestamp(value.createdOn)
    || !isValidTimestamp(value.lastModifiedOn)
    || (value.title !== undefined && typeof value.title !== "string")
    || (value.isPinned !== undefined && typeof value.isPinned !== "boolean")
    || (value.pinnedOn !== undefined && !isValidTimestamp(value.pinnedOn))
    || (value.pinnedFromNoteIds !== undefined && (!Array.isArray(value.pinnedFromNoteIds) || value.pinnedFromNoteIds.some((noteId) => !isNoteId(noteId))))
    || (value.isTitleHidden !== undefined && typeof value.isTitleHidden !== "boolean")
    || (value.isFolded !== undefined && typeof value.isFolded !== "boolean")
    || (value.richContent !== undefined && !isRecord(value.richContent))
    || !hasOnlyAllowedKeys(value, ["id", "bgcolor", "title", "isPinned", "pinnedOn", "pinnedFromNoteIds", "isTitleHidden", "isFolded", "content", "richContent", "createdOn", "lastModifiedOn"])) {
    throw damagedArchive("Backup archive contains a note with an unsupported format.");
  }

  return {
    ...value,
    createdOn: new Date(value.createdOn),
    lastModifiedOn: new Date(value.lastModifiedOn),
    pinnedOn: typeof value.pinnedOn === "string" ? new Date(value.pinnedOn) : undefined
  } as NoteType;
}

function isBackupPreferences(value: unknown): value is Partial<BackupPreferences> {
  if (!isRecord(value)
    || Object.keys(value).some((key) => excludedBackupPreferenceKeys.includes(key as typeof excludedBackupPreferenceKeys[number]))) {
    return false;
  }

  return (value.showWelcomeScreenOnLaunch === undefined || typeof value.showWelcomeScreenOnLaunch === "boolean")
    && (value.keepNotesMainWindowOnTop === undefined || typeof value.keepNotesMainWindowOnTop === "boolean")
    && (value.notesSortOrder === undefined || isEnumValue(NoteSortOrder, value.notesSortOrder))
    && (value.theme === undefined || isEnumValue(AppThemePreference, value.theme))
    && (value.defaultNoteColor === undefined || isEnumValue(NoteColorKey, value.defaultNoteColor) || value.defaultNoteColor === NoteColorPreference.AUTO)
    && (value.language === undefined || typeof value.language === "string" && isSupportedLanguageCode(value.language))
    && (value.dateFormat === undefined || isEnumValue(DateFormat, value.dateFormat))
    && (value.timeFormat === undefined || isEnumValue(TimeFormat, value.timeFormat))
    && (value.richTextEditorEnabled === undefined || typeof value.richTextEditorEnabled === "boolean")
    && (value.noteFont === undefined || isEnumValue(NoteFontPreference, value.noteFont))
    && (value.titleFont === undefined || isEnumValue(NoteFontPreference, value.titleFont))
    && (value.contentFontSize === undefined || NOTE_CONTENT_FONT_SIZE_OPTIONS.includes(value.contentFontSize as never))
    && (value.titleFontSize === undefined || NOTE_TITLE_FONT_SIZE_OPTIONS.includes(value.titleFontSize as never))
    && (value.noteSize === undefined || isEnumValue(NoteSizePreference, value.noteSize))
    && (value.dragAndDropSortingEnabled === undefined || typeof value.dragAndDropSortingEnabled === "boolean")
    && (value.clipboardClearDelay === undefined || isEnumValue(ClipboardClearDelay, value.clipboardClearDelay))
    && (value.clearCopiedTextOnLockEnabled === undefined || typeof value.clearCopiedTextOnLockEnabled === "boolean")
    && (value.showTitles === undefined || typeof value.showTitles === "boolean")
    && (value.showNoteFooters === undefined || typeof value.showNoteFooters === "boolean")
    && (value.noteLayout === undefined || isEnumValue(NoteLayoutPreference, value.noteLayout))
    && (value.showFloatingFormatToolbar === undefined || typeof value.showFloatingFormatToolbar === "boolean");
}

function isAppWindowState(value: unknown): value is AppWindowState {
  if (!isRecord(value) || !isRecord(value.bounds) || !hasOnlyKeys(value, ["bounds", "isMaximized"])) {
    return false;
  }

  return typeof value.isMaximized === "boolean"
    && typeof value.bounds.width === "number"
    && Number.isFinite(value.bounds.width)
    && value.bounds.width > 0
    && typeof value.bounds.height === "number"
    && Number.isFinite(value.bounds.height)
    && value.bounds.height > 0
    && (value.bounds.x === undefined || (typeof value.bounds.x === "number" && Number.isFinite(value.bounds.x)))
    && (value.bounds.y === undefined || (typeof value.bounds.y === "number" && Number.isFinite(value.bounds.y)))
    && hasOnlyAllowedKeys(value.bounds, ["x", "y", "width", "height"]);
}

function isBackupContentSelection(value: unknown): value is BackupContentSelection {
  return isRecord(value)
    && typeof value.appSettings === "boolean"
    && typeof value.mainWindowState === "boolean"
    && hasOnlyKeys(value, ["appSettings", "mainWindowState"]);
}

function isNoteId(value: unknown): value is string {
  return typeof value === "string" && noteIdPattern.test(value);
}

function isEnumValue<T extends Record<string, string | number>>(values: T, value: unknown): value is T[keyof T] {
  return Object.values(values).includes(value as T[keyof T]);
}

function parseJson(content: string | undefined, fileName: string): unknown {
  if (content === undefined) {
    throw new Error(`Backup archive is missing required file: ${fileName}`);
  }

  try {
    return JSON.parse(content);
  } catch {
      throw damagedArchive(`Backup archive file is not valid JSON: ${fileName}`);
  }
}

function damagedArchive(message: string): BackupArchiveValidationError {
  return new BackupArchiveValidationError(BackupArchiveValidationFailure.DAMAGED_ARCHIVE, message);
}

function notAxionNotesBackup(message: string): BackupArchiveValidationError {
  return new BackupArchiveValidationError(BackupArchiveValidationFailure.NOT_AXION_NOTES_BACKUP, message);
}

function unsupportedVersion(version: number): BackupArchiveValidationError {
  return new BackupArchiveValidationError(
    BackupArchiveValidationFailure.UNSUPPORTED_VERSION,
    `Backup archive version ${version} is not supported.`,
    version
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}


function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return hasOnlyAllowedKeys(value, keys)
    && keys.every((key) => Object.hasOwn(value, key));
}

function hasOnlyAllowedKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const expectedKeys = new Set(keys);
  return Object.keys(value).every((key) => expectedKeys.has(key));
}
