/**
 * Copyright (c) 2026 SolisWare and contributors.
 * 
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { AppThemePreference } from "./AppThemePreference";
import { DefaultNoteColorPreference } from "./noteColorPreference";
import { NoteSortOrder } from "./noteSortOrder";
import { NoteFontPreference } from "./NoteFontPreference";
import { NoteFontSize } from "./NoteFontSize";
import { NoteLayoutPreference } from "./NoteLayoutPreference";
import { NoteSizePreference } from "./noteSizePreference";
import { LockScreenIdleTimeout } from "./LockScreenIdleTimeout";
import { LockScreenRequirePasswordDelay } from "./LockScreenRequirePasswordDelay";
import { ClipboardClearDelay } from "./ClipboardClearDelay";
import { SupportedLanguageCode } from "../i18n/languageConfig";
import { DateFormat } from "../utils/dt-formatter/DateFormat";
import { TimeFormat } from "../utils/dt-formatter/TimeFormat";

export type AppSettings = {
  showWelcomeScreenOnLaunch: boolean;
  lockScreenEnabled: boolean;
  notesEncryptionEnabled: boolean;
  lockScreenContentProtectionEnabled: boolean;
  lockScreenRequirePasswordDelay: LockScreenRequirePasswordDelay;
  lockScreenIdleTimeout: LockScreenIdleTimeout;
  lockScreenOnSystemSleepEnabled: boolean;
  bruteForceProtectionEnabled: boolean;
  clipboardClearDelay: ClipboardClearDelay;
  clearCopiedTextOnLockEnabled: boolean;
  keepNotesMainWindowOnTop: boolean;
  notesSortOrder: NoteSortOrder;
  theme: AppThemePreference;
  defaultNoteColor: DefaultNoteColorPreference;
  language: SupportedLanguageCode;
  dateFormat: DateFormat;
  timeFormat: TimeFormat;
  richTextEditorEnabled: boolean;
  noteFont: NoteFontPreference;
  titleFont: NoteFontPreference;
  contentFontSize: NoteFontSize;
  titleFontSize: NoteFontSize;
  noteSize: NoteSizePreference;
  showTitles: boolean;
  showNoteFooters: boolean;
  noteLayout: NoteLayoutPreference;
  showFloatingFormatToolbar: boolean;
  dragAndDropSortingEnabled: boolean;
};
