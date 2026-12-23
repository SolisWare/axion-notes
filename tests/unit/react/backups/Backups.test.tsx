/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import Backups from "../../../../src/views/SettingsWindow/pages/Backups";
import { SystemTheme } from "../../../../src/theme/SystemTheme";
import { defaultAppSettings } from "../../../../src/settings/defaultSettings";
import { BackupCreateStatus } from "../../../../src/types/BackupCreateResult";
import { RestoreApplyStatus } from "../../../../src/types/RestoreApplyResult";
import { RestoreChooseStatus } from "../../../../src/types/RestoreChooseResult";
import { RestoreInspectStatus } from "../../../../src/types/RestoreInspectResult";
import { RestoreNotesMode } from "../../../../src/types/RestoreNotesMode";
import { RestoreSettingsMode } from "../../../../src/types/RestoreSettingsMode";
import { installDesktopApiMock } from "../../../utils/electron/createDesktopApiMock";

vi.mock("../../../../src/utils/UserAgent", () => ({
  UserAgent: {
    isElectron: true
  }
}));

const translations: Record<string, string> = {
  appPreferences: "App preferences",
  appPreferencesHelp: "Theme, language, editor preferences, and other app settings",
  backups: "Backups",
  backupOptions: "Backup Options",
  backupOptionsSaveFailed: "Couldn't save backup options. Try again.",
  backupConfigurationCreated: "Ready to create a backup",
  backupConfigurationCreatedHelp: "Notes and selected app data are ready to be included in your backup archive.",
  backupCreated: "Backup created",
  backupCopySaved: "Backup copy saved",
  backupCopySaveFailed: "Couldn't save the backup copy. Try again.",
  backupDeleted: "Backup deleted",
  backupDeleteFailed: "Couldn't delete the backup. Try again.",
  backupSetupFailed: "Couldn't set up backups. Try again.",
  createBackup: "Create backup",
  createNewBackup: "Create new backup",
  creatingBackup: "Creating your backup archive...",
  deletingBackup: "Deleting backup...",
  deleteBackup: "Delete backup",
  deleteBackupHeading: "Delete Backup",
  deleteBackupWarning: "Delete the managed backup archive? This cannot be undone.",
  lastBackupCreated: "Last backup created",
  lastBackupCreatedHelp: "{{date}} at {{time}}",
  lastBackupRestored: "Last backup restored",
  lastBackupRestoredHelp: "{{date}} at {{time}}",
  noBackupCreated: "No backup created yet",
  noBackupCreatedHelp: "Set up a local backup archive of your notes and selected app data.",
  noBackupRestored: "No backup restored yet",
  noBackupRestoredHelp: "Choose a backup archive to restore its notes and selected app data.",
  notesAndNoteOrder: "Notes and note order",
  notesAndNoteOrderHelp: "Always included",
  options: "Options...",
  restore: "Restore",
  restoreBackup: "Restore backup…",
  restoreCheckpoint: "Restore checkpoint…",
  restoreCheckpointAvailable: "Recovery checkpoint created at {{date}} at {{time}}",
  restoreCheckpointWarning: "This replaces your current notes, preferences, and window layout with the saved recovery checkpoint. Axion Notes will restart when the restore is complete.",
  restoreBackupFailed: "Couldn't access the backup or write the restored data. Try again.",
  restoreBackupDamagedArchive: "This backup is damaged or incomplete and cannot be restored.",
  restoreBackupInvalidArchive: "The selected file is not a valid Axion Notes backup.",
  restoreBackupNotAxionNotesBackup: "The selected file is not an Axion Notes backup archive.",
  restoreBackupReadFailed: "Axion Notes couldn't read the selected backup file. Check that it is still available and try again.",
  restoreBackupUnsupportedVersion: "This backup uses archive version {{version}}, which this version of Axion Notes cannot restore. Update Axion Notes and try again.",
  restoreBackupPasswordInstructions: "Enter your encryption password to restore this backup.",
  currentPassword: "Current password",
  cancel: "Cancel",
  includedInBackups: "Included in backups",
  mainWindowLayout: "Main-window layout",
  mainWindowLayoutHelp: "Main window size, position, and selected notes layout",
  save: "Save",
  saveBackupCopy: "Save a copy…",
  savingBackupCopy: "Saving copy...",
  saving: "Saving...",
  setUpBackups: "Set up backups",
  settingUpBackups: "Setting up..."
};

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, string>) => {
      const translation = translations[key] ?? key;

      return Object.entries(values ?? {}).reduce((result, [name, value]) => result.replace(`{{${name}}}`, value), translation);
    }
  })
}));

describe("Backups", () => {
  it("shows an accessible uninitialized backup state after loading", async () => {
    installDesktopApiMock();

    render(<Backups appSettings={defaultAppSettings} theme={SystemTheme.LIGHT} />);

    expect(await screen.findByText("No backup created yet")).toBeInTheDocument();
    expect(screen.getByText("Set up a local backup archive of your notes and selected app data.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Backups" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Restore" })).toBeInTheDocument();
    expect(screen.getByText("No backup restored yet")).toBeInTheDocument();
    expect(screen.getByText("Choose a backup archive to restore its notes and selected app data.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Restore backup…" })).toBeEnabled();
  });

  it("shows the latest successful restore time", async () => {
    installDesktopApiMock({
      restore: {
        getState: vi.fn().mockResolvedValue({
          lastRestoredAt: "2026-11-07T12:00:00.000Z",
          version: 1
        })
      }
    });

    render(<Backups appSettings={defaultAppSettings} theme={SystemTheme.LIGHT} />);

    expect(await screen.findByText("Last backup restored")).toBeInTheDocument();
    expect(screen.getByText("11/7/2026 at 12:00 PM")).toBeInTheDocument();
  });

  it("offers the validated recovery checkpoint as a replacement restore", async () => {
    const user = userEvent.setup();
    const desktopApi = installDesktopApiMock({
      restore: {
        apply: vi.fn().mockResolvedValue({
          state: { lastRestoredAt: "2026-11-28T12:30:00.000Z", version: 1 },
          status: "applied"
        }),
        getCheckpointState: vi.fn().mockResolvedValue({ createdAt: "2026-11-28T12:00:00.000Z" })
      }
    });

    render(<Backups appSettings={defaultAppSettings} theme={SystemTheme.LIGHT} />);

    const checkpointButton = await screen.findByRole("button", { name: "Restore checkpoint…" });
    expect(screen.getByText("Recovery checkpoint created at 11/28/2026 at 12:00 PM")).toBeInTheDocument();
    await user.click(checkpointButton);
    await user.click(within(await screen.findByRole("dialog", { name: "Restore checkpoint…" })).getByRole("button", { name: "Restore checkpoint…" }));

    expect(desktopApi.restore.apply).toHaveBeenCalledWith("restore-checkpoint", {
      notesMode: "replaceCurrent",
      password: undefined,
      settingsMode: "restoreBackup"
    });
    expect(desktopApi.appWindow.restart).toHaveBeenCalledWith({ preserveMainWindowState: true });
  });

  it("opens setup options with defaults and initializes only after they are saved", async () => {
    const user = userEvent.setup();
    const desktopApi = installDesktopApiMock({
      backup: {
        getState: vi.fn().mockResolvedValue(undefined),
        initialize: vi.fn().mockResolvedValue({
          version: 1,
          initializedAt: "2026-11-05T12:00:00.000Z",
          contentSelection: {
            appSettings: false,
            mainWindowState: true
          }
        })
      }
    });

    render(<Backups appSettings={defaultAppSettings} theme={SystemTheme.LIGHT} />);

    await user.click(await screen.findByRole("button", { name: "Set up backups" }));

    const optionsDialog = await screen.findByRole("dialog", { name: "Backup Options" });
    expect(desktopApi.backup.initialize).not.toHaveBeenCalled();
    expect(within(optionsDialog).getByRole("checkbox", { name: "App preferences" })).toBeChecked();
    expect(within(optionsDialog).getByRole("checkbox", { name: "Main-window layout" })).toBeChecked();
    await user.click(within(optionsDialog).getByRole("checkbox", { name: "App preferences" }));
    await user.click(within(optionsDialog).getByRole("button", { name: "Save" }));

    expect(desktopApi.backup.initialize).toHaveBeenCalledWith({
      appSettings: false,
      mainWindowState: true
    });
    expect(await screen.findByText("Ready to create a backup")).toBeInTheDocument();
    expect(screen.getByText("Notes and selected app data are ready to be included in your backup archive.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Set up backups" })).not.toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Create backup" })).toBeEnabled();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Backup Options" })).not.toBeInTheDocument());
  });

  it("does not initialize backups when first-time setup options are cancelled", async () => {
    const user = userEvent.setup();
    const desktopApi = installDesktopApiMock();

    render(<Backups appSettings={defaultAppSettings} theme={SystemTheme.LIGHT} />);

    await user.click(await screen.findByRole("button", { name: "Set up backups" }));
    await user.click(within(await screen.findByRole("dialog", { name: "Backup Options" })).getByRole("button", { name: "Cancel" }));

    expect(desktopApi.backup.initialize).not.toHaveBeenCalled();
    expect(screen.getByText("No backup created yet")).toBeInTheDocument();
  });

  it("shows initial setup save failures accessibly", async () => {
    const user = userEvent.setup();
    installDesktopApiMock({
      backup: {
        getState: vi.fn().mockResolvedValue(undefined),
        initialize: vi.fn().mockResolvedValue(undefined)
      }
    });

    render(<Backups appSettings={defaultAppSettings} theme={SystemTheme.LIGHT} />);

    await user.click(await screen.findByRole("button", { name: "Set up backups" }));
    await user.click(within(await screen.findByRole("dialog", { name: "Backup Options" })).getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't save backup options. Try again.");
  });

  it("explains when the selected backup is damaged", async () => {
    const user = userEvent.setup();
    installDesktopApiMock({
      restore: {
        chooseArchive: vi.fn().mockResolvedValue({ filePath: "/tmp/not-a-backup.zip", status: "selected" }),
        inspect: vi.fn().mockResolvedValue({ status: "invalidArchive" })
      }
    });

    render(<Backups appSettings={defaultAppSettings} theme={SystemTheme.LIGHT} />);

    await user.click(await screen.findByRole("button", { name: "Restore backup…" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("This backup is damaged or incomplete and cannot be restored.");
  });

  it("identifies an unsupported selected backup version", async () => {
    const user = userEvent.setup();
    installDesktopApiMock({
      restore: {
        chooseArchive: vi.fn().mockResolvedValue({ filePath: "/tmp/future-backup.zip", status: "selected" }),
        inspect: vi.fn().mockResolvedValue({ status: "unsupportedVersion", version: 2 })
      }
    });

    render(<Backups appSettings={defaultAppSettings} theme={SystemTheme.LIGHT} />);

    await user.click(await screen.findByRole("button", { name: "Restore backup…" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("This backup uses archive version 2, which this version of Axion Notes cannot restore. Update Axion Notes and try again.");
  });

  it("requests the encryption password only when restore inspection requires one", async () => {
    const user = userEvent.setup();
    installDesktopApiMock({
      restore: {
        chooseArchive: vi.fn().mockResolvedValue({ filePath: "/tmp/backup.zip", status: "selected" }),
        inspect: vi.fn().mockResolvedValue({ status: "passwordRequired" })
      }
    });

    render(<Backups appSettings={defaultAppSettings} theme={SystemTheme.LIGHT} />);

    await user.click(await screen.findByRole("button", { name: "Restore backup…" }));

    const passwordDialog = await screen.findByRole("dialog", { name: "Restore backup…" });
    expect(passwordDialog).toHaveAccessibleDescription("Enter your encryption password to restore this backup.");
    expect(within(passwordDialog).getByLabelText("Current password")).toBeInTheDocument();
  });

  it("creates a backup using the saved content selection without reopening options", async () => {
    const user = userEvent.setup();
    const configuredState = {
      version: 1 as const,
      initializedAt: "2026-11-05T12:00:00.000Z",
      contentSelection: {
        appSettings: true,
        mainWindowState: true
      }
    };
    const desktopApi = installDesktopApiMock({
      backup: {
        createArchive: vi.fn().mockResolvedValue({
          status: "created",
          state: {
            ...configuredState,
            lastBackupCreatedAt: "2026-11-05T12:30:00.000Z"
          }
        }),
        getState: vi.fn().mockResolvedValue(configuredState)
      }
    });

    render(<Backups appSettings={defaultAppSettings} theme={SystemTheme.LIGHT} />);

    await user.click(await screen.findByRole("button", { name: "Create backup" }));

    expect(desktopApi.backup.createArchive).toHaveBeenCalledWith(undefined);
    expect(await screen.findByRole("button", { name: "Create new backup" })).toBeInTheDocument();
    expect(screen.getByText("Last backup created")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Backup created");
  });

  it("requests a password only when encrypted backup creation requires one", async () => {
    const user = userEvent.setup();
    const configuredState = {
      version: 1 as const,
      initializedAt: "2026-11-05T12:00:00.000Z",
      contentSelection: { appSettings: true, mainWindowState: true }
    };
    const desktopApi = installDesktopApiMock({
      backup: {
        createArchive: vi.fn()
          .mockResolvedValueOnce({ status: BackupCreateStatus.PASSWORD_REQUIRED })
          .mockResolvedValueOnce({
            status: BackupCreateStatus.CREATED,
            state: { ...configuredState, lastBackupCreatedAt: "2026-11-05T12:30:00.000Z" }
          }),
        getState: vi.fn().mockResolvedValue(configuredState)
      }
    });

    render(<Backups appSettings={defaultAppSettings} theme={SystemTheme.LIGHT} />);

    await user.click(await screen.findByRole("button", { name: "Create backup" }));
    const passwordDialog = await screen.findByRole("dialog", { name: "Create backup" });
    await user.type(within(passwordDialog).getByLabelText("Current password"), "backup-password");
    await user.click(within(passwordDialog).getByRole("button", { name: "Create backup" }));

    expect(desktopApi.backup.createArchive).toHaveBeenNthCalledWith(1, undefined);
    expect(desktopApi.backup.createArchive).toHaveBeenNthCalledWith(2, "backup-password");
    expect(await screen.findByRole("status")).toHaveTextContent("Backup created");
  });

  it("updates the content selection of an established backup configuration", async () => {
    const user = userEvent.setup();
    const configuredState = {
      version: 1 as const,
      initializedAt: "2026-11-05T12:00:00.000Z",
      contentSelection: { appSettings: true, mainWindowState: true }
    };
    const desktopApi = installDesktopApiMock({
      backup: {
        getState: vi.fn().mockResolvedValue(configuredState),
        updateContentSelection: vi.fn().mockResolvedValue({
          ...configuredState,
          contentSelection: { appSettings: false, mainWindowState: true }
        })
      }
    });

    render(<Backups appSettings={defaultAppSettings} theme={SystemTheme.LIGHT} />);

    await user.click(await screen.findByRole("button", { name: "Options..." }));
    const optionsDialog = await screen.findByRole("dialog", { name: "Backup Options" });
    await user.click(within(optionsDialog).getByRole("checkbox", { name: "App preferences" }));
    await user.click(within(optionsDialog).getByRole("button", { name: "Save" }));

    expect(desktopApi.backup.updateContentSelection).toHaveBeenCalledWith({
      appSettings: false,
      mainWindowState: true
    });
  });

  it("reports an apply-time damaged archive failure without restarting", async () => {
    const user = userEvent.setup();
    const desktopApi = installDesktopApiMock({
      restore: {
        apply: vi.fn().mockResolvedValue({ status: RestoreApplyStatus.DAMAGED_ARCHIVE }),
        chooseArchive: vi.fn().mockResolvedValue({ filePath: "/tmp/damaged-backup.zip", status: RestoreChooseStatus.SELECTED }),
        inspect: vi.fn().mockResolvedValue({
          plan: {
            archiveCreatedAt: "2026-11-05T12:00:00.000Z",
            conflictingNotesCount: 0,
            currentNotesCount: 1,
            defaultNotesMode: RestoreNotesMode.REPLACE_CURRENT,
            defaultSettingsMode: RestoreSettingsMode.RESTORE_BACKUP,
            hasBackupPreferences: true,
            hasMainWindowState: false,
            hasNotesConflict: true,
            hasPreferencesConflict: true,
            identicalNotesCount: 0,
            incomingNotesCount: 1,
            preferencesCanBeRestored: true,
            requiresCurrentPassword: false,
            requiresNotesModeSelection: true,
            requiresSettingsModeSelection: true
          },
          status: RestoreInspectStatus.READY
        })
      }
    });

    render(<Backups appSettings={defaultAppSettings} theme={SystemTheme.LIGHT} />);

    await user.click(await screen.findByRole("button", { name: "Restore backup…" }));
    await user.click(within(await screen.findByRole("dialog", { name: "Restore backup…" })).getByRole("button", { name: "Restore backup…" }));
    await user.click(within(await screen.findByRole("dialog", { name: "Restore backup…" })).getByRole("button", { name: "Restore backup…" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("This backup is damaged or incomplete and cannot be restored.");
    expect(desktopApi.appWindow.restart).not.toHaveBeenCalled();
  });

  it("saves a copy of an existing backup", async () => {
    const user = userEvent.setup();
    const desktopApi = installDesktopApiMock({
      backup: {
        getState: vi.fn().mockResolvedValue({
          version: 1,
          initializedAt: "2026-11-05T12:00:00.000Z",
          contentSelection: { appSettings: true, mainWindowState: true },
          lastBackupCreatedAt: "2026-11-05T12:30:00.000Z"
        }),
        saveCopy: vi.fn().mockResolvedValue({ status: "saved" })
      }
    });

    render(<Backups appSettings={defaultAppSettings} theme={SystemTheme.LIGHT} />);

    await user.click(await screen.findByRole("button", { name: "Save a copy…" }));

    expect(desktopApi.backup.saveCopy).toHaveBeenCalledOnce();
    expect(screen.getByRole("status")).toHaveTextContent("Backup copy saved");
  });

  it("deletes an existing backup after confirmation while retaining its configuration", async () => {
    const user = userEvent.setup();
    const configuredState = {
      version: 1 as const,
      initializedAt: "2026-11-05T12:00:00.000Z",
      contentSelection: { appSettings: true, mainWindowState: true },
      lastBackupCreatedAt: "2026-11-05T12:30:00.000Z"
    };
    const desktopApi = installDesktopApiMock({
      backup: {
        deleteArchive: vi.fn().mockResolvedValue({
          status: "deleted",
          state: {
            version: configuredState.version,
            initializedAt: configuredState.initializedAt,
            contentSelection: configuredState.contentSelection
          }
        }),
        getState: vi.fn().mockResolvedValue(configuredState)
      }
    });

    render(<Backups appSettings={defaultAppSettings} theme={SystemTheme.LIGHT} />);

    await user.click(await screen.findByRole("button", { name: "Delete backup" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete Backup" });
    await user.click(within(dialog).getByRole("button", { name: "Delete backup" }));

    expect(desktopApi.backup.deleteArchive).toHaveBeenCalledOnce();
    expect(await screen.findByRole("button", { name: "Create backup" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Backup deleted");
  });
});
