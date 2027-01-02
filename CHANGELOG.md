<!--
Copyright (c) 2026-2027 SolisWare and contributors.

All rights reserved. Licensed under the MIT license.
See the LICENSE.txt file in the project root directory for details.
-->

# Changelog
All changes to Axion Notes, the cross-platform desktop client and web app by SolisWare, will be documented in this file.

The format is inspired by Keep a Changelog, and this project uses release tags for version tracking.

## [v0.5.2] - January 2, 2027 - Vault

### Changed
- Updated Swedish translation, contributed by Weblate user @bittin1ddc447d824349b2

### Fixed
- Fixed the web app showing an extra copy after duplicating a note
- Fixed copies of pinned notes inheriting the original pin time and position history in focused note windows
- Fixed new notes moving to the bottom of Custom order after reloading the web app or restarting the desktop app
- The web app now warns when autosave fails and lets you retry saving your changes
- Fixed a bug that could prevent the desktop app from clearing copied note text after changing unrelated settings
- Fixed a bug in the web app that could hide newly created notes after pinning or reordering notes in another tab

### Security
- Updated dependencies to address reported security vulnerabilities

## [v0.5.1] - December 24, 2026 - Vault

### Changed
- Added a progress dialog for slow saves during quit and restart, with options to retry, cancel, or confirm discarding unsaved changes if saving fails
- Improved Polish translation
- Standardized horizontal spacing across Settings pages
- Secure Lock now shows a progress dialog when saving pending edits takes longer than half a second

### Fixed
- Fixed a bug that could lose recent note edits when quitting or restarting the desktop app
- Fixed a bug that could lose recent edits when Secure Lock cleared the encryption key before notes finished saving

### Security
- Added a CI dependency audit gate that blocks builds with high or critical vulnerabilities
- Updated Vite and transitive dependencies to resolve vulnerabilities in development, testing, and desktop packaging tools

## [v0.5.0] - December 7, 2026 - Vault

### Added
- Added a Security setting to allow screen capture for main and note windows while Lock screen is enabled when needed; protection remains enabled by default
- Added a Close window action to the context menu in focused note windows
- Added Grid view and List view options to the desktop View menu
- Added non-custom note sorting options to the desktop Edit menu
- Added contextual re-sort confirmations that show the active note sort order
- Added a restart prompt after changing the application language so the new language can be applied immediately or on the next launch
- Added local plaintext backup archives for notes, app preferences, and main-window layout, with export-copy and deletion controls
- Added backup restore with archive validation, note replacement or merge choices, and optional preference restoration
- Added automatic recovery checkpoints before desktop backup restores, with a one-click option to return to the prior notes, preferences, and window layout
- Added a desktop Data & Storage action to open the shared Axion Notes data folder in the system file explorer
- Added an Appearance setting to disable drag-and-drop note sorting while preserving note layout
- Added configurable automatic clearing of copied note text, with safe clipboard clearing when the desktop app quits
- Added an option to clear Axion Notes text from the clipboard when the application locks while preserving newer clipboard content
- Added Swedish translation, contributed by Weblate user @yeagersthlm2
- Added Vietnamese translation, contributed by GitHub user @khac88
- Added Vitest V8 coverage reports for unit and integration tests
- Expanded automated test coverage across the app, desktop, encrypted storage, and security flows
- Added scheduled and release-triggered desktop E2E compatibility coverage across supported macOS and Windows GitHub-hosted runners
- Expanded web E2E coverage across Chromium, Firefox, and WebKit

### Changed
- Migrated the web build and development tooling from Create React App to Vite
- Adopted the `@solisware/electron-menu-i18next` package to localize native Electron role-based menu items
- Consolidated shared application type declarations under `src/types`
- Refreshed the dedicated note-window formatting toolbar with a pinned full-width editor layout
- Grouped Security settings into Application lock, Note encryption, Automatic locking, and Privacy sections
- Updated the macOS mounted installer volume icon

### Fixed
- Fixed noon timestamps being displayed as AM instead of PM
- Fixed the lock-screen Unlock button so translated labels expand without wrapping
- Fixed encrypted note writes so rapid updates, reordering, and deletion cannot use stale manifest state
- Fixed settings descriptions that displayed translation keys instead of their localized text
- Fixed dashed-list formatting controls so they reflect the selected note content
- Fixed partial grid rows so notes remain left-aligned instead of centering unexpectedly
- Fixed reordering pinned notes so it preserves the active non-custom note sort order
- Fixed new notes being inserted ahead of pinned notes
- Fixed corrupted small macOS app-icon renditions in Finder copy and replacement dialogs
- Prevented accidental note dragging while selecting editable note text
- Fixed Delete All in the web app so orphaned note records are removed even when the saved note index is incomplete or corrupt
- Fixed rapid plaintext note edits, reordering, and deletion so their disk writes cannot complete out of order
- Removed note-loading debug logs and the Electron development security warning by defining a restrictive renderer content security policy
- Fixed native desktop menu commands that could be lost while the main window was initializing

### Security
- Reduced reported dependency vulnerabilities through ongoing dependency maintenance
- Added scheduled encryption and backup-archive fuzz testing with downloadable reports to continuously validate protected data and restore archives
- Added GitHub artifact attestations for release archives and platform installers to verify CI build provenance

## [v0.5.0-beta.1] - October 28, 2026 - Vault
- Added an Electron-only lock screen with password unlock, native Lock Notes menu action, and keyboard shortcut support
- Added Security settings for enabling the lock screen and setting, verifying, changing, or clearing the lock password through a main-process scrypt password service
- Fixed disabled settings rows so dividers remain fully visible while only the row content is dimmed
- Moved lock state management into the Electron main process with forced lock-route enforcement while notes are locked
- Added a hidden lock marker and recovery state so missing or damaged lock password data fails closed instead of silently disabling the in-app lock
- Added a macOS lock delay setting for requiring the lock password after the notes window has been closed
- Refactored Electron note and settings access into main-process services with in-memory caching for faster window reconstruction
- Closed detached note windows when locking notes and blocked new note windows from opening while locked
- Added a protected IPC helper and hardened locked-state Electron IPC access for settings, note paths, sorting, window state, password changes, and lock menu state
- Cleared renderer note state, selections, dialogs, and delayed note-change handling before routing to the lock screen
- Added brute-force protection with escalating unlock cooldowns and a four-character minimum lock password length
- Enabled main window content protection while notes are locked to reduce OS preview and capture exposure
- Added lock-on-screen-lock, lock-on-system-sleep, and idle-time locking options
- Hardened production Electron windows by disabling renderer Node integration, restoring web security, blocking webviews, denying permission prompts, and guarding in-app navigation
- Added password strength guidance with estimated resistance and an extra warning before accepting weak lock passwords
- Fixed Electron Copy menu availability so selected non-editable text in the focused window can still be copied
- Added note encryption for Electron with AES-256-GCM encrypted note files, password-derived master key wrapping, and unlock-time decryption into the main-process note cache
- Added Secure Lock for encrypted notes to lock the app and clear decrypted notes from memory
- Moved encrypted note storage to an encrypted manifest with opaque `.note` files and added a blocking progress dialog for encryption and decryption migrations
- Added atomic writes for encrypted notes, manifests, records, and plaintext note files to reduce corruption risk during crashes or interrupted writes
- Added migration guards that warn before closing windows or quitting during encryption/decryption storage updates and block lock shortcuts while migration is active
- Added encrypted storage format validators and version migration hooks for note records, manifests, and encryption metadata
- Added the initial testing framework with unit, integration, and E2E test layers
- Reduced reported dependency vulnerabilities through ongoing dependency maintenance
- Fixed hidden lock marker file handling on Windows

## [v0.4.1] - October 15, 2026 - Viewport
- Fixed nested note context menus so Format, Font Size, and Font submenus choose the available direction and remain within the viewport
- Added scrolling to note context menus and submenus when their content exceeds the available window height
- Fixed checklist items so their checkboxes are visible again
- Fixed dashed-list spacing, marker and caret sizing, and font-size inheritance for new list items
- Fixed nested dashed lists so markers and new items inherit their parent list's formatting
- Fixed nested checklist indentation and checkbox alignment
- Fixed rich-text font controls so mixed font sizes and families are shown accurately for selections
- Fixed opening an already-open note so its dedicated window is restored and focused
- Updated Electron dependencies and reduced reported dependency vulnerabilities

## [v0.4.0] - September 30, 2026 - Viewport
- Updated Electron dependencies and reduced reported dependency vulnerabilities

## [v0.4.0-beta.2] - September 5, 2026 - Viewport
- Added bundled custom note fonts with grouped font categories in the Note font setting
- Split note font settings into separate title and content font pickers
- Added inline font selection to the note formatting toolbar
- Compact list formatting actions into a dropdown in the floating note toolbar
- Removed superscript and subscript actions from the floating note toolbar
- Added inline font size selection to the note formatting toolbar
- Added an Editor settings tab with separate default font size controls for note titles and content
- Added a setting for choosing between the Rich Text Editor and Plain Text Editor
- Fixed note context menu submenus so they open more reliably and stay within the viewport
- Added more date format options grouped by month-day-year, day-month-year, and year-month-day order
- Added first-launch date and time format detection from the OS or browser locale
- Fixed duplicate rich-text underline extension registration warnings
- Added word and character counts to full-window note footers
- Added note selection mode with native menu, context menu, web toolbar triggers, selection checkmarks, and a floating action toolbar for batch delete, duplicate, clear, and cancel actions
- Added checklist formatting for rich-text note content
- Added shortcuts for note selection mode and rich-text font size adjustments
- Grouped the Shortcuts settings page into clearer sections
- Hid redundant system-equivalent font choices from the global title and content font settings

## [v0.4.0-beta.1] - August 28, 2026 - Viewport
- Added a list view with folded notes, expandable note cards, drag-and-drop reordering, persisted fold state, and layout-specific window sizing
- Reduced reported dependency vulnerabilities from 26 to 9 through targeted package updates as part of ongoing security maintenance
- Added dedicated note windows with live note synchronization, focused note-window context actions, and offset placement for multiple open note windows
- Added pinned notes with pin/unpin actions, pinned-first ordering, drag-aware pinned sections, and live synchronization across note windows
- Fixed note context menus opening off screen by flipping their placement near window edges
- Added context menu support to folded notes in list view
- Added a note context menu item for pinning and unpinning notes
- Added a list view only context menu item for folding and unfolding notes
- Added double-click folding and unfolding from the list-view note drag row
- Added Spanish translation, contributed by GitHub user @airamdesarrollador
- Moved the supported language list into a dedicated JSON file
- Added first-launch language detection from the OS or browser with fallback to English
- Added an Electron splash screen to cover desktop app startup
- Hid the macOS-only Open Settings shortcut from the shortcuts list on other platforms
- Added rich-text note formatting with Tiptap, including bold, italic, underline, strikethrough, menu actions, keyboard shortcuts, and format toolbars
- Added list formatting for note content, including bullet, dashed, and numbered lists with menu actions and keyboard shortcuts
- Added list-view drag row clicks for folding or unfolding notes and double-clicks for opening notes in dedicated windows
- Added superscript and subscript formatting for note content
- Fixed list-view note layout issues on Windows
- Fixed Settings and License windows so repeated open attempts focus the existing window instead of creating duplicates

## [v0.3.0] - July 21, 2026 - Gateway
- Updated the language selector to show English language names with native labels generated from the language code
- Shared translation loading between React and Electron using the supported language list
- Reduced reported dependency vulnerabilities from 40 to 25 through compatible package updates
- Fixed date and time format radio buttons and preview alignment in General settings
- Fixed wrapped web toolbar button labels so translated text stays vertically centered
- Fixed new note placement so newly created notes appear first before the next sort is applied
- Added a note context menu for deleting notes and changing individual note colors
- Added a Note font setting with a live preview for changing note title and content fonts
- Added a Note size setting for changing note card dimensions with four predefined sizes
- Added drag-and-drop note reordering with a persisted custom order
- Added note duplication from the note context menu
- Added note context menu actions for moving notes to the top or bottom of the note list
- Added global and per-note controls for showing or hiding note titles
- Fixed Electron Edit menu actions so text commands enable only when actions are available and Delete appears only on macOS
- Added a global setting for showing or hiding note footers
- Fixed compact notes showing unnecessary scrollbars on Windows
- Reduced the compact note size for denser note layouts
- Added explicit English labels and fallback translations for user-facing Electron role menu items
- Improved note drag handling with a hover drag indicator and focus-aware text selection in note titles and content
- Added Estonian translation, contributed by Weblate user @jrthwlate
- Added Polish translation, contributed by GitHub user @ancf

## [v0.3.0-rc.1] - June 27, 2026 - Gateway
- Initialized the localization framework for shared React, web, and Electron UI text
- Added a language selector to General settings section
- Fixed welcome screen text wrapping for longer localized strings
- Fixed the welcome screen "Do not show again" checkbox so it reflects saved settings and no longer closes the welcome screen immediately when toggled
- Added date and time format settings with a live preview to the General settings section

## [v0.2.1] - June 20, 2026 - Skylight
- Added new icon for better rendering, especially at small resolutions
- Fixed note sorting so autosaved note edits no longer cause the note grid to reshuffle unexpectedly

## [v0.2.0] - June 14, 2026 - Skylight
- Added support for running X-NoTES as a React web app in the browser
- Added a browser API layer that mirrors the Electron preload API for shared app code
- Added persistent browser note storage using localStorage
- Renamed the React toolbar to WebToolbar and limited it to the web app while Electron uses native desktop menus
- Added VS Code debug configurations for the Electron desktop app and React web app
- Added persistent browser app settings using localStorage
- Removed the version label from the web toolbar
- Fixed Delete All toolbar button hover flickering in the web app
- Added optional note title section
- Added a Settings window for Electron and an embedded Settings dialog for the web app
- Displayed License and About info inside the Settings dialog in the web app
- Added a GitHub item to the Electron Help menu and a Links page to web app Settings
- Added an Electron-only Shortcuts page to Settings with app-specific keyboard shortcuts
- Added an Appearance setting for Auto, Light, and Dark application theme selection
- Added an Appearance setting for choosing the default color of newly created notes
- Added an Electron-only General setting for keeping the notes window always on top
- Added a General setting for sorting notes by creation date, last modified date, or title
- Rebranded the app from X-NoTES to Axion Notes
- Added Axion Notes app icons for desktop and web builds

## [v0.1.0] - May 23, 2026 - Groundwork
- Increased the main window width so notes do not wrap too early when scrollbars appear
- Added a new welcome screen
- Added persistent app settings storage
- Added a Delete All Notes item to the Edit menu with disabled-state handling when no notes exist
- Added restoration for main window state, including maximized windows and safe handling for disconnected displays
- Prevented the welcome screen from briefly flashing before the saved launch preference is loaded
- Saved pending note edits when a note unmounts or the app window closes
- Fixed TypeScript compiler configuration issues
- Refactored Electron preload APIs into dedicated modules and centralized IPC channel names
- Updated dependency constraints so npm install no longer requires the legacy peer dependency resolver
- Updated Electron dependencies and reduced reported dependency vulnerabilities from 38 to 2
- Added native View, Window, and Help menus
- Disabled New Note and Edit menu actions while the welcome screen is shown
- Fixed duplicate note creation from accumulated New Note menu listeners
- Added a missing accelerator for Delete All Notes menu item
- Added a dedicated License window opened from the Help menu

## [v0.1.0-beta.4] - May 9, 2026 - Stakeout
- Centered the note grid so fixed-width notes keep more balanced left and right spacing when the available window width leaves extra room
- Moved scrolling into the main content area so the toolbar remains a fixed app control
- Added slim, semi-transparent app-wide scrollbars styled after the macOS default appearance for all platforms
- Added a dedicated note creation timestamp and renamed the modified timestamp field so notes can be ordered by creation time
- Updated system theme handling so the app responds to OS light and dark mode changes while it is running

## [v0.1.0-beta.3] - April 27, 2026 - Final Draft
- Added system theme detection support with typed Light and Dark theme values
- Exposed the current system theme to the renderer through the Electron preload API
- Added a Windows-only About entry to the File menu
- Added Windows toolbar dark mode styling driven by the detected system theme
- Tuned the Windows dark toolbar colors, button states, and bottom border to better align with the native menu bar appearance
- Added full dark mode support across macOS and Windows
- Refined ConfirmationDialog dark mode styling for improved theme contrast
- Renamed components that followed the old X-SiGMA naming convention
- Reduced reported dependency vulnerabilities from 74 to 36 through targeted package updates as part of ongoing security maintenance

## [v0.1.0-beta.2] - April 20, 2026 - Blueprint
- Refined the Windows desktop experience with toolbar and menu presentation updates
- Adjusted the full Windows toolbar color scheme to better match the native Windows menu bar appearance
- Updated the Windows toolbar background, text, borders, and button states for a more native look and feel
- Removed the macOS-style application-name menu from Windows so the menu bar follows the more typical Windows structure
- Removed redundant variables and imports as part of general code cleanup

## [v0.1.0-beta.1] - April 17, 2026 - Foundation
- Initial public pre-release of SolisWare X-NoTES
- Introduced the first cross-platform desktop release for macOS and Windows
- Added core sticky note functionality, local persistence, desktop packaging, and release versioning
