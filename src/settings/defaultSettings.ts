/**
 * Copyright (c) 2026 SolisWare and contributors.
 * 
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { AppThemePreference } from "./AppThemePreference";
import { AppSettings } from "./AppSettings";
import { AppWindowBounds } from "./AppWindowBounds";
import { NoteColorPreference } from "./noteColorPreference";
import { NoteSortOrder } from "./noteSortOrder";
import { NoteFontPreference } from "./NoteFontPreference";
import { DEFAULT_NOTE_CONTENT_FONT_SIZE, DEFAULT_NOTE_TITLE_FONT_SIZE } from "./NoteFontSize";
import { NoteLayoutPreference } from "./NoteLayoutPreference";
import { NoteSizePreference } from "./noteSizePreference";
import { LockScreenIdleTimeout } from "./LockScreenIdleTimeout";
import { LockScreenRequirePasswordDelay } from "./LockScreenRequirePasswordDelay";
import { ClipboardClearDelay } from "./ClipboardClearDelay";
import { DEFAULT_LANGUAGE } from "../i18n/languageConfig";
import { DateFormat } from "../utils/dt-formatter/DateFormat";
import { TimeFormat } from "../utils/dt-formatter/TimeFormat";

export const defaultAppSettings: AppSettings = {
  showWelcomeScreenOnLaunch: true,
  lockScreenEnabled: false,
  notesEncryptionEnabled: false,
  lockScreenContentProtectionEnabled: true,
  lockScreenRequirePasswordDelay: LockScreenRequirePasswordDelay.IMMEDIATELY,
  lockScreenIdleTimeout: LockScreenIdleTimeout.TEN_MINUTES,
  lockScreenOnSystemSleepEnabled: true,
  bruteForceProtectionEnabled: true,
  clipboardClearDelay: ClipboardClearDelay.NEVER,
  clearCopiedTextOnLockEnabled: false,
  keepNotesMainWindowOnTop: false,
  notesSortOrder: NoteSortOrder.DATE_CREATED_ASC,
  theme: AppThemePreference.AUTO,
  defaultNoteColor: NoteColorPreference.AUTO,
  language: DEFAULT_LANGUAGE,
  dateFormat: DateFormat.MonthDayYearSlash,
  timeFormat: TimeFormat.Regular,
  richTextEditorEnabled: true,
  noteFont: NoteFontPreference.SYSTEM,
  titleFont: NoteFontPreference.SYSTEM,
  contentFontSize: DEFAULT_NOTE_CONTENT_FONT_SIZE,
  titleFontSize: DEFAULT_NOTE_TITLE_FONT_SIZE,
  noteSize: NoteSizePreference.DEFAULT,
  showTitles: true,
  showNoteFooters: true,
  noteLayout: NoteLayoutPreference.GRID,
  showFloatingFormatToolbar: true,
  dragAndDropSortingEnabled: true
};

export const defaultMainWindowGridBounds: AppWindowBounds = {
  width: 1250,
  height: 800
};

export const defaultMainWindowListBounds: AppWindowBounds = {
  width: 480,
  height: 800
};
