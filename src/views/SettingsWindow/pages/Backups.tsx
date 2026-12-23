/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import AppToast from "../../../components/AppToast";
import BackupOptionsDialog from "../../../components/BackupOptionsDialog";
import RestoreBackupDialog from "../../../components/RestoreBackupDialog";
import BlockingProgressDialog from "../../../components/BlockingProgressDialog";
import ConfirmationDialog from "../../../components/ConfirmationDialog";
import SecurityPasswordDialog, { SecurityPasswordDialogMode, SecurityPasswordDialogValues } from "../../../components/SecurityPasswordDialog";
import { SystemTheme } from "../../../theme/SystemTheme";
import { AppSettings } from "../../../settings/AppSettings";
import { BackupContentSelection } from "../../../types/BackupContentSelection";
import { BackupCreateStatus } from "../../../types/BackupCreateResult";
import { BackupDeleteStatus } from "../../../types/BackupDeleteResult";
import { BackupSaveStatus } from "../../../types/BackupSaveResult";
import { BackupState } from "../../../types/BackupState";
import { RestoreApplyStatus } from "../../../types/RestoreApplyResult";
import { RestoreChooseStatus } from "../../../types/RestoreChooseResult";
import { RestoreInspectStatus } from "../../../types/RestoreInspectResult";
import { RestoreNotesMode } from "../../../types/RestoreNotesMode";
import { RestorePlan } from "../../../types/RestorePlan";
import { RestoreSettingsMode } from "../../../types/RestoreSettingsMode";
import { RestoreState } from "../../../types/RestoreState";
import { RestoreProgressEvent, RestoreProgressPhase } from "../../../types/RestoreProgressEvent";
import { RestoreCheckpointState } from "../../../types/RestoreCheckpointState";
import { RESTORE_CHECKPOINT_REFERENCE } from "../../../backup/restoreCheckpoint";
import { Formatter } from "../../../utils/dt-formatter/Formatter";
import { UserAgent } from "../../../utils/UserAgent";
import { defaultBackupContentSelection } from "../../../settings/defaultBackupContentSelection";
import styles from "./SettingsPages.module.css";

type BackupsProps = {
  appSettings: AppSettings;
  theme: SystemTheme;
};

function Backups(props: BackupsProps) {
  const { t } = useTranslation();
  const isElectron = UserAgent.isElectron;
  const [backupState, setBackupState] = useState<BackupState | undefined>();
  const [restoreState, setRestoreState] = useState<RestoreState | undefined>();
  const [restoreCheckpointState, setRestoreCheckpointState] = useState<RestoreCheckpointState | undefined>();
  const [isLoading, setIsLoading] = useState(true);
  const [isInitializing, setIsInitializing] = useState(false);
  const [hasInitializationError, setHasInitializationError] = useState(false);
  const [isOptionsDialogOpen, setOptionsDialogOpen] = useState(false);
  const [isBackupPasswordDialogOpen, setBackupPasswordDialogOpen] = useState(false);
  const [isCreatingBackup, setCreatingBackup] = useState(false);
  const [isSavingBackupCopy, setSavingBackupCopy] = useState(false);
  const [isDeleteBackupDialogOpen, setDeleteBackupDialogOpen] = useState(false);
  const [isDeletingBackup, setDeletingBackup] = useState(false);
  const [hasBackupCreationError, setHasBackupCreationError] = useState(false);
  const [hasBackupCopySaveError, setHasBackupCopySaveError] = useState(false);
  const [hasBackupDeletionError, setHasBackupDeletionError] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [restoreArchivePath, setRestoreArchivePath] = useState<string>();
  const [restorePassword, setRestorePassword] = useState<string>();
  const [restorePlan, setRestorePlan] = useState<RestorePlan>();
  const [isRestoreDialogOpen, setRestoreDialogOpen] = useState(false);
  const [isRestorePasswordDialogOpen, setRestorePasswordDialogOpen] = useState(false);
  const [isRestoreConfirmationOpen, setRestoreConfirmationOpen] = useState(false);
  const [isRestoreCheckpointConfirmationOpen, setRestoreCheckpointConfirmationOpen] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState<RestoreProgressEvent>();
  const [restoreNotesMode, setRestoreNotesMode] = useState<RestoreNotesMode>(RestoreNotesMode.REPLACE_CURRENT);
  const [restoreSettingsMode, setRestoreSettingsMode] = useState<RestoreSettingsMode>(RestoreSettingsMode.KEEP_CURRENT);
  const [shouldPreserveRestoredMainWindowState, setShouldPreserveRestoredMainWindowState] = useState(false);
  const [restoreErrorKey, setRestoreErrorKey] = useState<string>();

  useEffect(() => {
    let isCurrent = true;

    window.api.backup.getState()
      .then((state) => {
        if (isCurrent) {
          setBackupState(state);
        }
      })
      .catch((err: Error) => {
        console.error("Failed to load backup state:", err.message);
      })
      .finally(() => {
        if (isCurrent) {
          setIsLoading(false);
        }
      });

    window.api.restore.getState()
      .then((state) => {
        if (isCurrent) {
          setRestoreState(state);
        }
      })
      .catch((err: Error) => {
        console.error("Failed to load restore state:", err.message);
      });

    if (isElectron) {
      window.api.restore.getCheckpointState()
        .then((state) => {
          if (isCurrent) {
            setRestoreCheckpointState(state);
          }
        })
        .catch((err: Error) => {
          console.error("Failed to load restore checkpoint:", err.message);
        });
    }

    return () => {
      isCurrent = false;
    };
  }, [isElectron]);

  useEffect(() => {
    if (!isElectron) {
      return;
    }

    return window.api.restore.onProgress(setRestoreProgress);
  }, [isElectron]);

  const handleOpenInitialOptions = (): void => {
    setHasInitializationError(false);
    setOptionsDialogOpen(true);
  };

  const handleInitialize = async (contentSelection: BackupContentSelection): Promise<boolean> => {
    setIsInitializing(true);
    setHasInitializationError(false);

    try {
      const state = await window.api.backup.initialize(contentSelection);

      if (!state) {
        setHasInitializationError(true);
        return false;
      }

      setBackupState(state);
      return true;
    } catch (err) {
      console.error("Failed to initialize backups:", (err as Error).message);
      setHasInitializationError(true);
      return false;
    } finally {
      setIsInitializing(false);
    }
  };

  const handleSaveOptions = async (contentSelection: BackupContentSelection): Promise<boolean> => {
    if (!backupState) {
      return handleInitialize(contentSelection);
    }

    try {
      const state = await window.api.backup.updateContentSelection(contentSelection);

      if (!state) {
        return false;
      }

      setBackupState(state);
      return true;
    } catch (err) {
      console.error("Failed to update backup options:", (err as Error).message);
      return false;
    }
  };

  const createBackup = async (password?: string): Promise<boolean> => {
    setCreatingBackup(true);
    setHasBackupCreationError(false);

    try {
      const result = await window.api.backup.createArchive(password);

      if (result.status === BackupCreateStatus.PASSWORD_REQUIRED) {
        setBackupPasswordDialogOpen(true);
        return false;
      }

      if (result.status !== BackupCreateStatus.CREATED || !result.state) {
        setHasBackupCreationError(true);
        return false;
      }

      setBackupState(result.state);
      setBackupPasswordDialogOpen(false);
      setToastMessage(t(isElectron ? "backupCreated" : "backupDownloadStarted"));
      return true;
    } catch (err) {
      console.error("Failed to create backup:", (err as Error).message);
      setHasBackupCreationError(true);
      return false;
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleBackupPasswordSubmit = async (values: SecurityPasswordDialogValues): Promise<boolean> => {
    return createBackup(values.currentPassword);
  };

  const handleSaveCopy = async (): Promise<void> => {
    setSavingBackupCopy(true);
    setHasBackupCopySaveError(false);

    try {
      const result = await window.api.backup.saveCopy();

      if (result.status === BackupSaveStatus.SAVED) {
        setToastMessage(t("backupCopySaved"));
      } else if (result.status === BackupSaveStatus.FAILED) {
        setHasBackupCopySaveError(true);
      }
    } catch (err) {
      console.error("Failed to save a backup copy:", (err as Error).message);
      setHasBackupCopySaveError(true);
    } finally {
      setSavingBackupCopy(false);
    }
  };

  const handleDeleteBackup = async (): Promise<void> => {
    setDeletingBackup(true);
    setHasBackupDeletionError(false);

    try {
      const result = await window.api.backup.deleteArchive();

      if (result.status !== BackupDeleteStatus.DELETED || !result.state) {
        setHasBackupDeletionError(true);
        return;
      }

      setBackupState(result.state);
      setDeleteBackupDialogOpen(false);
      setToastMessage(t("backupDeleted"));
    } catch (err) {
      console.error("Failed to delete backup:", (err as Error).message);
      setHasBackupDeletionError(true);
    } finally {
      setDeletingBackup(false);
    }
  };

  const handleChooseRestoreArchive = async (): Promise<void> => {
    const selection = await window.api.restore.chooseArchive();

    if (selection.status !== RestoreChooseStatus.SELECTED || !selection.filePath) {
      return;
    }

    setRestoreArchivePath(selection.filePath);
    setRestorePassword(undefined);
    await inspectRestoreArchive(selection.filePath);
  };

  const inspectRestoreArchive = async (archivePath: string, password?: string): Promise<RestoreInspectStatus> => {
    const inspection = await window.api.restore.inspect(archivePath, password);

    switch (inspection.status) {
      case RestoreInspectStatus.READY:
        if (!inspection.plan) {
          setRestoreErrorKey("restoreBackupFailed");
          return RestoreInspectStatus.FAILED;
        }
        setRestoreErrorKey(undefined);
        setRestorePassword(password);
        setRestorePlan(inspection.plan);
        setShouldPreserveRestoredMainWindowState(inspection.plan.hasMainWindowState);
        setRestorePasswordDialogOpen(false);
        if (inspection.plan.requiresNotesModeSelection || inspection.plan.requiresSettingsModeSelection) {
          setRestoreDialogOpen(true);
        } else {
          setRestoreNotesMode(inspection.plan.defaultNotesMode ?? RestoreNotesMode.REPLACE_CURRENT);
          setRestoreSettingsMode(inspection.plan.defaultSettingsMode ?? RestoreSettingsMode.KEEP_CURRENT);
          setRestoreConfirmationOpen(true);
        }
        return RestoreInspectStatus.READY;
      case RestoreInspectStatus.PASSWORD_REQUIRED:
        setRestorePasswordDialogOpen(true);
        return RestoreInspectStatus.PASSWORD_REQUIRED;
      case RestoreInspectStatus.INVALID_ARCHIVE:
      case RestoreInspectStatus.DAMAGED_ARCHIVE:
        setRestorePasswordDialogOpen(false);
        setRestoreErrorKey("restoreBackupDamagedArchive");
        return inspection.status;
      case RestoreInspectStatus.NOT_AXION_NOTES_BACKUP:
        setRestorePasswordDialogOpen(false);
        setRestoreErrorKey("restoreBackupNotAxionNotesBackup");
        return inspection.status;
      case RestoreInspectStatus.UNSUPPORTED_VERSION:
        setRestorePasswordDialogOpen(false);
        setRestoreErrorKey(`restoreBackupUnsupportedVersion:${inspection.version ?? "unknown"}`);
        return inspection.status;
      case RestoreInspectStatus.INVALID_PASSWORD:
        return RestoreInspectStatus.INVALID_PASSWORD;
      case RestoreInspectStatus.FAILED:
      default:
        setRestorePasswordDialogOpen(false);
        setRestoreErrorKey("restoreBackupReadFailed");
        return RestoreInspectStatus.FAILED;
    }
  };

  const handleRestoreCheckpoint = (): void => {
    setRestoreArchivePath(RESTORE_CHECKPOINT_REFERENCE);
    setRestoreErrorKey(undefined);
    setRestorePassword(undefined);
    setRestoreNotesMode(RestoreNotesMode.REPLACE_CURRENT);
    setRestoreSettingsMode(RestoreSettingsMode.RESTORE_BACKUP);
    setShouldPreserveRestoredMainWindowState(true);
    setRestoreCheckpointConfirmationOpen(true);
  };

  const handleRestorePasswordSubmit = async (values: SecurityPasswordDialogValues): Promise<boolean> => {
    if (!restoreArchivePath) {
      setRestorePasswordDialogOpen(false);
      setRestoreErrorKey("restoreBackupFailed");
      return true;
    }

    const status = await inspectRestoreArchive(restoreArchivePath, values.currentPassword);
    return status !== RestoreInspectStatus.INVALID_PASSWORD;
  };

  const handleRestore = async (): Promise<void> => {
    if (!restoreArchivePath) {
      return;
    }

    setRestoreConfirmationOpen(false);
    setRestoreCheckpointConfirmationOpen(false);

    try {
      const result = await window.api.restore.apply(restoreArchivePath, {
        notesMode: restoreNotesMode,
        password: restorePassword,
        settingsMode: restoreSettingsMode
      });

      if (result.status === RestoreApplyStatus.PASSWORD_REQUIRED || result.status === RestoreApplyStatus.INVALID_PASSWORD) {
        setRestorePassword(undefined);
        setRestorePasswordDialogOpen(true);
        return;
      }

      if (result.status === RestoreApplyStatus.INVALID_ARCHIVE || result.status === RestoreApplyStatus.DAMAGED_ARCHIVE) {
        setRestoreErrorKey("restoreBackupDamagedArchive");
        return;
      }

      if (result.status === RestoreApplyStatus.NOT_AXION_NOTES_BACKUP) {
        setRestoreErrorKey("restoreBackupNotAxionNotesBackup");
        return;
      }

      if (result.status === RestoreApplyStatus.UNSUPPORTED_VERSION) {
        setRestoreErrorKey(`restoreBackupUnsupportedVersion:${result.version ?? "unknown"}`);
        return;
      }

      if (result.status !== RestoreApplyStatus.APPLIED) {
        setRestoreErrorKey("restoreBackupFailed");
        return;
      }

      setRestoreErrorKey(undefined);
      if (isElectron && restoreArchivePath !== RESTORE_CHECKPOINT_REFERENCE) {
        setRestoreCheckpointState(await window.api.restore.getCheckpointState());
      }
      window.api.appWindow.restart({
        preserveMainWindowState: restoreSettingsMode === RestoreSettingsMode.RESTORE_BACKUP
          && shouldPreserveRestoredMainWindowState
      });
    } catch (err) {
      console.error("Failed to restore backup:", (err as Error).message);
      setRestoreErrorKey("restoreBackupFailed");
    } finally {
      setRestoreProgress(undefined);
    }
  };

  const isInitialized = backupState !== undefined;
  const lastBackupCreatedAt = backupState?.lastBackupCreatedAt;
  const lastBackupDate = lastBackupCreatedAt
    ? Formatter.getFormattedDate(Formatter.toDate(lastBackupCreatedAt), props.appSettings.dateFormat)
    : undefined;
  const lastBackupTime = lastBackupCreatedAt
    ? Formatter.getFormattedTimestamp(Formatter.toDate(lastBackupCreatedAt), props.appSettings.timeFormat)
    : undefined;
  const lastRestoredAt = restoreState?.lastRestoredAt;
  const lastRestoreDate = lastRestoredAt
    ? Formatter.getFormattedDate(Formatter.toDate(lastRestoredAt), props.appSettings.dateFormat)
    : undefined;
  const lastRestoreTime = lastRestoredAt
    ? Formatter.getFormattedTimestamp(Formatter.toDate(lastRestoredAt), props.appSettings.timeFormat)
    : undefined;
  const restoreCheckpointCreatedAt = restoreCheckpointState?.createdAt;
  const restoreCheckpointDate = restoreCheckpointCreatedAt
    ? Formatter.getFormattedDate(Formatter.toDate(restoreCheckpointCreatedAt), props.appSettings.dateFormat)
    : undefined;
  const restoreCheckpointTime = restoreCheckpointCreatedAt
    ? Formatter.getFormattedTimestamp(Formatter.toDate(restoreCheckpointCreatedAt), props.appSettings.timeFormat)
    : undefined;
  return (
    <div className={styles.backupsPage}>
      <section className={styles.settingsSection}>
        <h2 className={styles.settingsSubsectionHeader}>{t("backups")}</h2>
        <div className={styles.backupCard}>
          <div className={styles.backupStatus}>
            <div className={styles.settingsRowText}>
              <h3 className={styles.settingsSectionTitle}>{t(lastBackupCreatedAt ? isElectron ? "lastBackupCreated" : "lastBackupDownloadStarted" : isInitialized ? "backupConfigurationCreated" : isElectron ? "noBackupCreated" : "noBackupDownloaded")}</h3>
              {lastBackupDate && lastBackupTime && (
                <p className={styles.settingsSectionDescription}>{t("lastBackupCreatedHelp", { date: lastBackupDate, time: lastBackupTime })}</p>
              )}
              {!isInitialized && (
                <p className={styles.settingsSectionDescription}>{t(isElectron ? "noBackupCreatedHelp" : "noBackupDownloadedHelp")}</p>
              )}
              {isInitialized && !lastBackupCreatedAt && (
                <p className={styles.settingsSectionDescription}>{t("backupConfigurationCreatedHelp")}</p>
              )}
            </div>
          </div>
          {hasInitializationError && (
            <p className={styles.backupError} role="alert">{t("backupSetupFailed")}</p>
          )}
          {hasBackupCreationError && (
            <p className={styles.backupError} role="alert">{t("backupCreateFailed")}</p>
          )}
          {isElectron && hasBackupCopySaveError && (
            <p className={styles.backupError} role="alert">{t("backupCopySaveFailed")}</p>
          )}
          {isElectron && hasBackupDeletionError && (
            <p className={styles.backupError} role="alert">{t("backupDeleteFailed")}</p>
          )}
          <div className={styles.backupCardActions}>
            {!isInitialized ? (
              <button
                className={styles.settingsButton}
                disabled={isLoading || isInitializing}
                type="button"
                onClick={handleOpenInitialOptions}
              >
                {t(isInitializing ? "settingUpBackups" : "setUpBackups")}
              </button>
            ) : (
              <>
                <button className={styles.settingsButton} disabled={isCreatingBackup || isSavingBackupCopy || isDeletingBackup} type="button" onClick={() => void createBackup()}>
                  {t(backupState.lastBackupCreatedAt ? isElectron ? "createNewBackup" : "downloadNewBackup" : isElectron ? "createBackup" : "downloadBackup")}
                </button>
                {isElectron && lastBackupCreatedAt && (
                  <>
                    <button className={styles.settingsButton} disabled={isCreatingBackup || isSavingBackupCopy || isDeletingBackup} type="button" onClick={() => void handleSaveCopy()}>
                      {t(isSavingBackupCopy ? "savingBackupCopy" : "saveBackupCopy")}
                    </button>
                    <button className={styles.settingsButton} disabled={isCreatingBackup || isSavingBackupCopy || isDeletingBackup} type="button" onClick={() => setDeleteBackupDialogOpen(true)}>
                      {t("deleteBackup")}
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </div>
        <h2 className={`${styles.settingsSubsectionHeader} ${styles.settingsSubsectionHeaderSpaced}`}>{t("restore")}</h2>
        <div className={styles.backupCard}>
          <div className={styles.backupStatus}>
            <div className={styles.settingsRowText}>
              <h3 className={styles.settingsSectionTitle}>{t(lastRestoredAt ? "lastBackupRestored" : "noBackupRestored")}</h3>
              <p className={restoreErrorKey ? styles.settingsSectionError : styles.settingsSectionDescription} role={restoreErrorKey ? "alert" : undefined}>
                {t(getRestoreMessageKey(restoreErrorKey, lastRestoreDate, lastRestoreTime), {
                  date: lastRestoreDate,
                  time: lastRestoreTime,
                  version: getRestoreErrorVersion(restoreErrorKey)
                })}
              </p>
              {isElectron && restoreCheckpointDate && restoreCheckpointTime && (
                <p className={styles.settingsSectionDescription}>{t("restoreCheckpointAvailable", { date: restoreCheckpointDate, time: restoreCheckpointTime })}</p>
              )}
            </div>
          </div>
          <div className={styles.backupCardActions}>
            <button className={styles.settingsButton} type="button" onClick={() => void handleChooseRestoreArchive()}>
              {t("restoreBackup")}
            </button>
            {isElectron && restoreCheckpointState && (
              <button className={styles.settingsButton} type="button" onClick={handleRestoreCheckpoint}>
                {t("restoreCheckpoint")}
              </button>
            )}
          </div>
        </div>
        {isInitialized && (
          <div className={styles.backupOptionsAction}>
            <button className={`${styles.settingsButton} ${styles.backupOptionsButton}`} type="button" onClick={() => setOptionsDialogOpen(true)}>
              {t("options")}
            </button>
          </div>
        )}
      </section>
      <BackupOptionsDialog
        contentSelection={backupState?.contentSelection ?? defaultBackupContentSelection}
        open={isOptionsDialogOpen}
        showMainWindowStateOption={isElectron}
        theme={props.theme}
        onClose={() => setOptionsDialogOpen(false)}
        onSave={handleSaveOptions}
      />
      {restorePlan && (
        <RestoreBackupDialog
          appSettings={props.appSettings}
          open={isRestoreDialogOpen}
          plan={restorePlan}
          theme={props.theme}
          onCancel={() => setRestoreDialogOpen(false)}
          onRestore={(notesMode, settingsMode) => {
            setRestoreNotesMode(notesMode);
            setRestoreSettingsMode(settingsMode);
            setRestoreDialogOpen(false);
            setRestoreConfirmationOpen(true);
          }}
        />
      )}
      <ConfirmationDialog
        confirmLabel={t("restoreBackup")}
        message={t("restoreBackupWarning")}
        open={isRestoreConfirmationOpen}
        theme={props.theme}
        title={t("restoreBackup")}
        onCancel={() => setRestoreConfirmationOpen(false)}
        onConfirm={() => void handleRestore()}
      />
      <ConfirmationDialog
        confirmLabel={t("restoreCheckpoint")}
        message={t("restoreCheckpointWarning")}
        open={isRestoreCheckpointConfirmationOpen}
        theme={props.theme}
        title={t("restoreCheckpoint")}
        onCancel={() => setRestoreCheckpointConfirmationOpen(false)}
        onConfirm={() => void handleRestore()}
      />
      {isElectron && (
        <SecurityPasswordDialog
          mode={SecurityPasswordDialogMode.BACKUP}
          open={isBackupPasswordDialogOpen}
          theme={props.theme}
          onCancel={() => setBackupPasswordDialogOpen(false)}
          onSubmit={handleBackupPasswordSubmit}
        />
      )}
      {isElectron && (
        <SecurityPasswordDialog
          mode={SecurityPasswordDialogMode.RESTORE}
          open={isRestorePasswordDialogOpen}
          theme={props.theme}
          onCancel={() => setRestorePasswordDialogOpen(false)}
          onSubmit={handleRestorePasswordSubmit}
        />
      )}
      {isElectron && (
        <ConfirmationDialog
          confirmLabel={t(isDeletingBackup ? "deletingBackup" : "deleteBackup")}
          message={t("deleteBackupWarning")}
          open={isDeleteBackupDialogOpen}
          theme={props.theme}
          title={t("deleteBackupHeading")}
          onCancel={() => setDeleteBackupDialogOpen(false)}
          onConfirm={() => void handleDeleteBackup()}
        />
      )}
      <BlockingProgressDialog
        open={isCreatingBackup}
        status={t(isElectron ? "creatingBackup" : "downloadingBackup")}
        theme={props.theme}
        title={t(isElectron ? "createBackup" : "downloadBackup")}
        value={50}
      />
      {restoreProgress && (
        <BlockingProgressDialog
          open
          status={getRestoreProgressStatus(t, restoreProgress)}
          theme={props.theme}
          title={t("restoreBackup")}
          value={restoreProgress.progress}
        />
      )}
      <AppToast message={toastMessage} open={Boolean(toastMessage)} theme={props.theme} onClose={() => setToastMessage("")} />
    </div>
  );
}

export default Backups;

function getRestoreMessageKey(restoreErrorKey: string | undefined, lastRestoreDate: string | undefined, lastRestoreTime: string | undefined): string {
  if (restoreErrorKey?.startsWith("restoreBackupUnsupportedVersion:")) {
    return "restoreBackupUnsupportedVersion";
  }

  return restoreErrorKey ?? (lastRestoreDate && lastRestoreTime ? "lastBackupRestoredHelp" : "noBackupRestoredHelp");
}

function getRestoreErrorVersion(restoreErrorKey: string | undefined): string {
  return restoreErrorKey?.startsWith("restoreBackupUnsupportedVersion:")
    ? restoreErrorKey.slice("restoreBackupUnsupportedVersion:".length)
    : "";
}

function getRestoreProgressStatus(translate: ReturnType<typeof useTranslation>["t"], progress: RestoreProgressEvent): string {
  switch (progress.phase) {
    case RestoreProgressPhase.READING_ARCHIVE:
      return translate("readingBackupArchive");
    case RestoreProgressPhase.CREATING_CHECKPOINT:
      return translate("creatingRestoreCheckpoint");
    case RestoreProgressPhase.PROCESSING_NOTES:
      return translate("restoringNotes", { current: progress.current ?? 0, total: progress.total ?? 0 });
    case RestoreProgressPhase.RESTORING_PREFERENCES:
      return translate("restoringBackupPreferences");
    case RestoreProgressPhase.RESTORING_WINDOW_STATE:
      return translate("restoringWindowLayout");
    case RestoreProgressPhase.FINALIZING:
      return translate("finalizingRestore");
    case RestoreProgressPhase.PREPARING:
    default:
      return translate("preparingRestore");
  }
}
