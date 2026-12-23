/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { ChangeEvent, useEffect, useState } from "react";
import { Tooltip } from "@mui/material";
import { useTranslation } from "react-i18next";
import BlockingProgressDialog from "../../../components/BlockingProgressDialog";
import ConfirmationDialog from "../../../components/ConfirmationDialog";
import SecurityPasswordDialog, { SecurityPasswordDialogMode, SecurityPasswordDialogValues } from "../../../components/SecurityPasswordDialog";
import { EncryptionProgressEvent, EncryptionProgressOperation, EncryptionProgressPhase } from "../../../types/EncryptionProgressEvent";
import { AppSettings } from "../../../settings/AppSettings";
import { LockScreenIdleTimeout } from "../../../settings/LockScreenIdleTimeout";
import { LockScreenRequirePasswordDelay } from "../../../settings/LockScreenRequirePasswordDelay";
import { ClipboardClearDelay } from "../../../settings/ClipboardClearDelay";
import { SystemTheme } from "../../../theme/SystemTheme";
import styles from "./SettingsPages.module.css";

type SecurityProps = {
  appSettings: AppSettings;
  theme: SystemTheme;
  onAppSettingsChange: (settings: AppSettings) => void;
};

function Security(props: SecurityProps) {
  const { t } = useTranslation();
  const [passwordDialogMode, setPasswordDialogMode] = useState<SecurityPasswordDialogMode | null>(null);
  const [isDisableBruteForceProtectionDialogOpen, setDisableBruteForceProtectionDialogOpen] = useState(false);
  const [isEnableEncryptionDialogOpen, setEnableEncryptionDialogOpen] = useState(false);
  const [encryptionProgress, setEncryptionProgress] = useState<EncryptionProgressEvent | null>(null);
  const isBruteForceProtectionRowDisabled = !props.appSettings.lockScreenEnabled;
  const isContentProtectionRowDisabled = !props.appSettings.lockScreenEnabled;
  const isEncryptionRowDisabled = !props.appSettings.lockScreenEnabled;
  const isLockScreenRowDisabled = props.appSettings.notesEncryptionEnabled;
  const isPasswordRowDisabled = !props.appSettings.lockScreenEnabled;
  const isIdleTimeoutRowDisabled = !props.appSettings.lockScreenEnabled;
  const isLockOnSystemSleepRowDisabled = !props.appSettings.lockScreenEnabled;
  const isRequirePasswordDelayRowDisabled = !props.appSettings.lockScreenEnabled;
  const isClearCopiedTextOnLockRowDisabled = !props.appSettings.lockScreenEnabled;
  const shouldShowRequirePasswordDelay = window.api.os.isMac;

  useEffect(() => {
    return window.api.security.onEncryptionProgress(setEncryptionProgress);
  }, []);

  async function handleLockScreenEnabledChange(event: ChangeEvent<HTMLInputElement>) {
    event.currentTarget.blur();

    if (event.target.checked) {
      setPasswordDialogMode(
        await window.api.security.hasPassword()
          ? SecurityPasswordDialogMode.ENABLE
          : SecurityPasswordDialogMode.SET
      );
      return;
    }

    setPasswordDialogMode(SecurityPasswordDialogMode.DISABLE);
  }

  function handleRequirePasswordDelayChange(event: ChangeEvent<HTMLSelectElement>) {
    props.onAppSettingsChange({
      ...props.appSettings,
      lockScreenRequirePasswordDelay: Number(event.target.value) as LockScreenRequirePasswordDelay
    });

    event.currentTarget.blur();
  }

  function handleLockScreenContentProtectionEnabledChange(event: ChangeEvent<HTMLInputElement>) {
    props.onAppSettingsChange({
      ...props.appSettings,
      lockScreenContentProtectionEnabled: event.target.checked
    });

    event.currentTarget.blur();
  }

  function handleClipboardClearDelayChange(event: ChangeEvent<HTMLSelectElement>) {
    props.onAppSettingsChange({
      ...props.appSettings,
      clipboardClearDelay: Number(event.target.value) as ClipboardClearDelay
    });

    event.currentTarget.blur();
  }

  function handleClearCopiedTextOnLockEnabledChange(event: ChangeEvent<HTMLInputElement>) {
    props.onAppSettingsChange({
      ...props.appSettings,
      clearCopiedTextOnLockEnabled: event.target.checked
    });

    event.currentTarget.blur();
  }

  function handleNotesEncryptionEnabledChange(event: ChangeEvent<HTMLInputElement>) {
    event.currentTarget.blur();

    if (event.target.checked) {
      setEnableEncryptionDialogOpen(true);
      return;
    }

    setPasswordDialogMode(SecurityPasswordDialogMode.DISABLE_ENCRYPTION);
  }

  function handleEnableEncryptionConfirm() {
    setEnableEncryptionDialogOpen(false);
    setPasswordDialogMode(SecurityPasswordDialogMode.ENABLE_ENCRYPTION);
  }

  function handleLockScreenIdleTimeoutChange(event: ChangeEvent<HTMLSelectElement>) {
    props.onAppSettingsChange({
      ...props.appSettings,
      lockScreenIdleTimeout: Number(event.target.value) as LockScreenIdleTimeout
    });

    event.currentTarget.blur();
  }

  function handleLockOnSystemSleepEnabledChange(event: ChangeEvent<HTMLInputElement>) {
    props.onAppSettingsChange({
      ...props.appSettings,
      lockScreenOnSystemSleepEnabled: event.target.checked
    });

    event.currentTarget.blur();
  }

  function handleBruteForceProtectionEnabledChange(event: ChangeEvent<HTMLInputElement>) {
    event.currentTarget.blur();

    if (!event.target.checked) {
      setDisableBruteForceProtectionDialogOpen(true);
      return;
    }

    props.onAppSettingsChange({
      ...props.appSettings,
      bruteForceProtectionEnabled: true
    });
  }

  function handleDisableBruteForceProtectionConfirm() {
    setDisableBruteForceProtectionDialogOpen(false);
    props.onAppSettingsChange({
      ...props.appSettings,
      bruteForceProtectionEnabled: false
    });
  }

  async function handlePasswordDialogSubmit(values: SecurityPasswordDialogValues): Promise<boolean> {
    switch (passwordDialogMode) {
      case SecurityPasswordDialogMode.SET: {
        const didSetPassword = await window.api.security.setPassword(values.newPassword);

        if (didSetPassword) {
          props.onAppSettingsChange({
            ...props.appSettings,
            lockScreenEnabled: true
          });
          setPasswordDialogMode(null);
        }

        return didSetPassword;
      }
      case SecurityPasswordDialogMode.ENABLE: {
        const isPasswordValid = await window.api.security.verifyPassword(values.currentPassword);

        if (isPasswordValid) {
          props.onAppSettingsChange({
            ...props.appSettings,
            lockScreenEnabled: true
          });
          setPasswordDialogMode(null);
        }

        return isPasswordValid;
      }
      case SecurityPasswordDialogMode.DISABLE: {
        const isPasswordValid = await window.api.security.verifyPassword(values.currentPassword);

        if (!isPasswordValid) {
          return false;
        }

        const didClearPassword = await window.api.security.clearPassword();

        if (didClearPassword) {
          props.onAppSettingsChange({
            ...props.appSettings,
            lockScreenEnabled: false
          });
          setPasswordDialogMode(null);
        }

        return didClearPassword;
      }
      case SecurityPasswordDialogMode.CHANGE: {
        const didChangePassword = await window.api.security.changePassword(values.currentPassword, values.newPassword);

        if (didChangePassword) {
          setPasswordDialogMode(null);
        }

        return didChangePassword;
      }
      case SecurityPasswordDialogMode.ENABLE_ENCRYPTION: {
        try {
          const didEnableEncryption = await window.api.security.enableEncryption(values.currentPassword);

          if (didEnableEncryption) {
            props.onAppSettingsChange({
              ...props.appSettings,
              notesEncryptionEnabled: true
            });
            setPasswordDialogMode(null);
          }

          return didEnableEncryption;
        } finally {
          setEncryptionProgress(null);
        }
      }
      case SecurityPasswordDialogMode.DISABLE_ENCRYPTION: {
        try {
          const didDisableEncryption = await window.api.security.disableEncryption(values.currentPassword);

          if (didDisableEncryption) {
            props.onAppSettingsChange({
              ...props.appSettings,
              notesEncryptionEnabled: false
            });
            setPasswordDialogMode(null);
          }

          return didDisableEncryption;
        } finally {
          setEncryptionProgress(null);
        }
      }
      default:
        return false;
    }
  }

  function getEncryptionProgressTitle(progress: EncryptionProgressEvent): string {
    return t(progress.operation === EncryptionProgressOperation.ENCRYPT
      ? "encryptingNotes"
      : "decryptingNotes");
  }

  function getEncryptionProgressStatus(progress: EncryptionProgressEvent): string {
    if (progress.phase === EncryptionProgressPhase.PROCESSING_NOTES) {
      return t(progress.operation === EncryptionProgressOperation.ENCRYPT
        ? "encryptingNoteCount"
        : "decryptingNoteCount", {
        current: progress.current ?? 0,
        total: progress.total ?? 0
      });
    }

    if (progress.phase === EncryptionProgressPhase.VERIFYING) {
      return t(progress.operation === EncryptionProgressOperation.ENCRYPT
        ? "verifyingEncryptedNotes"
        : "verifyingDecryptedNotes");
    }

    if (progress.phase === EncryptionProgressPhase.CLEANING_UP) {
      return t("cleaningUp");
    }

    return t("preparing");
  }

  return (
    <div className={styles.securityPage}>
      {encryptionProgress && (
        <BlockingProgressDialog
          open={true}
          status={getEncryptionProgressStatus(encryptionProgress)}
          theme={props.theme}
          title={getEncryptionProgressTitle(encryptionProgress)}
          value={encryptionProgress.progress}
        />
      )}
      {passwordDialogMode && (
        <SecurityPasswordDialog
          mode={passwordDialogMode}
          open={true}
          theme={props.theme}
          onCancel={() => {
            setPasswordDialogMode(null);
          }}
          onSubmit={handlePasswordDialogSubmit}
        />
      )}
      <ConfirmationDialog
        theme={props.theme}
        open={isDisableBruteForceProtectionDialogOpen}
        title={t("turnOffBruteForceProtection")}
        message={t("bruteForceProtectionDisableWarning")}
        confirmLabel={t("turnOff")}
        onConfirm={handleDisableBruteForceProtectionConfirm}
        onCancel={() => setDisableBruteForceProtectionDialogOpen(false)}
      />
      <ConfirmationDialog
        theme={props.theme}
        open={isEnableEncryptionDialogOpen}
        title={t("enableNoteEncryptionQuestion")}
        message={t("enableNoteEncryptionWarning")}
        confirmLabel={t("enable")}
        cancelLabel={t("cancel")}
        onConfirm={handleEnableEncryptionConfirm}
        onCancel={() => setEnableEncryptionDialogOpen(false)}
      />
      <section className={styles.settingsSection} aria-labelledby="application-lock-heading">
        <h2 className={styles.settingsSubsectionHeader} id="application-lock-heading">{t("applicationLock")}</h2>
        <div className={styles.settingsRows}>
          <Tooltip
            arrow
            disableFocusListener={!isLockScreenRowDisabled}
            disableHoverListener={!isLockScreenRowDisabled}
            disableTouchListener={!isLockScreenRowDisabled}
            enterDelay={300}
            enterNextDelay={300}
            title={t("turnOffEncryptionFirst")}
          >
            <div className={`${styles.settingsRow} ${isLockScreenRowDisabled ? styles.settingsRowDisabled : ""}`}>
              <div className={styles.settingsRowText}>
                <h3 className={styles.settingsSectionTitle} id="lock-screen-enabled-title">{t("notesLock")}</h3>
                <p className={styles.settingsSectionDescription}>{t("notesLockHelp")}</p>
              </div>
              <label className={styles.switchControl}>
                <input
                  aria-labelledby="lock-screen-enabled-title"
                  checked={props.appSettings.lockScreenEnabled}
                  className={styles.switchInput}
                  disabled={isLockScreenRowDisabled}
                  type="checkbox"
                  onChange={handleLockScreenEnabledChange}
                />
                <span className={styles.switchTrack} aria-hidden="true">
                  <span className={styles.switchThumb} />
                </span>
                <span className={styles.visuallyHidden}>{t("notesLock")}</span>
              </label>
            </div>
          </Tooltip>
          <Tooltip
            arrow
            disableFocusListener={!isPasswordRowDisabled}
            disableHoverListener={!isPasswordRowDisabled}
            disableTouchListener={!isPasswordRowDisabled}
            enterDelay={300}
            enterNextDelay={300}
            title={t("lockScreenRequired")}
          >
            <div className={`${styles.settingsRow} ${isPasswordRowDisabled ? styles.settingsRowDisabled : ""}`}>
              <div className={styles.settingsRowText}>
                <h3 className={styles.settingsSectionTitle}>{t("password")}</h3>
                <p className={styles.settingsSectionDescription}>{t("changePasswordHelp")}</p>
              </div>
              <button
                className={styles.settingsButton}
                disabled={isPasswordRowDisabled}
                type="button"
                onClick={(event) => {
                  event.currentTarget.blur();
                  setPasswordDialogMode(SecurityPasswordDialogMode.CHANGE);
                }}
              >
                {t("changePassword")}
              </button>
            </div>
          </Tooltip>
          {shouldShowRequirePasswordDelay && (
            <Tooltip
              arrow
              disableFocusListener={!isRequirePasswordDelayRowDisabled}
              disableHoverListener={!isRequirePasswordDelayRowDisabled}
              disableTouchListener={!isRequirePasswordDelayRowDisabled}
              enterDelay={300}
              enterNextDelay={300}
              title={t("lockScreenRequired")}
            >
              <div className={`${styles.settingsRow} ${isRequirePasswordDelayRowDisabled ? styles.settingsRowDisabled : ""}`}>
                <div className={styles.settingsRowText}>
                  <label className={styles.settingsSectionTitle} htmlFor="lock-screen-require-password-delay">
                    {t("requirePasswordDelay")}
                  </label>
                  <p className={styles.settingsSectionDescription}>{t("requirePasswordDelayHelp")}</p>
                </div>
                <select
                  className={styles.settingsSelect}
                  disabled={isRequirePasswordDelayRowDisabled}
                  id="lock-screen-require-password-delay"
                  value={props.appSettings.lockScreenRequirePasswordDelay}
                  onChange={handleRequirePasswordDelayChange}
                >
                  <option value={LockScreenRequirePasswordDelay.IMMEDIATELY}>{t("time.immediately")}</option>
                  <option value={LockScreenRequirePasswordDelay.FIVE_SECONDS}>{t("time.fiveSeconds")}</option>
                  <option value={LockScreenRequirePasswordDelay.TEN_SECONDS}>{t("time.tenSeconds")}</option>
                  <option value={LockScreenRequirePasswordDelay.THIRTY_SECONDS}>{t("time.thirtySeconds")}</option>
                  <option value={LockScreenRequirePasswordDelay.ONE_MINUTE}>{t("time.oneMinute")}</option>
                  <option value={LockScreenRequirePasswordDelay.FIVE_MINUTES}>{t("time.fiveMinutes")}</option>
                </select>
              </div>
            </Tooltip>
          )}
          <Tooltip
            arrow
            disableFocusListener={!isBruteForceProtectionRowDisabled}
            disableHoverListener={!isBruteForceProtectionRowDisabled}
            disableTouchListener={!isBruteForceProtectionRowDisabled}
            enterDelay={300}
            enterNextDelay={300}
            title={t("lockScreenRequired")}
          >
            <div className={`${styles.settingsRow} ${isBruteForceProtectionRowDisabled ? styles.settingsRowDisabled : ""}`}>
              <div className={styles.settingsRowText}>
                <h3 className={styles.settingsSectionTitle} id="brute-force-protection-enabled-title">{t("bruteForceProtection")}</h3>
                <p className={styles.settingsSectionDescription}>{t("bruteForceProtectionHelp")}</p>
              </div>
              <label className={styles.switchControl}>
                <input
                  aria-labelledby="brute-force-protection-enabled-title"
                  checked={props.appSettings.bruteForceProtectionEnabled}
                  className={styles.switchInput}
                  disabled={isBruteForceProtectionRowDisabled}
                  type="checkbox"
                  onChange={handleBruteForceProtectionEnabledChange}
                />
                <span className={styles.switchTrack} aria-hidden="true">
                  <span className={styles.switchThumb} />
                </span>
                <span className={styles.visuallyHidden}>{t("bruteForceProtection")}</span>
              </label>
            </div>
          </Tooltip>
        </div>
      </section>
      <section className={styles.settingsSection} aria-labelledby="note-encryption-heading">
        <h2 className={`${styles.settingsSubsectionHeader} ${styles.settingsSubsectionHeaderSpaced}`} id="note-encryption-heading">{t("notesEncryption")}</h2>
        <div className={styles.settingsRows}>
          <Tooltip
            arrow
            disableFocusListener={!isEncryptionRowDisabled}
            disableHoverListener={!isEncryptionRowDisabled}
            disableTouchListener={!isEncryptionRowDisabled}
            enterDelay={300}
            enterNextDelay={300}
            title={t("lockScreenRequired")}
          >
            <div className={`${styles.settingsRow} ${isEncryptionRowDisabled ? styles.settingsRowDisabled : ""}`}>
              <div className={styles.settingsRowText}>
                <h3 className={styles.settingsSectionTitle} id="notes-encryption-enabled-title">{t("notesEncryption")}</h3>
                <p className={styles.settingsSectionDescription}>{t("notesEncryptionHelp")}</p>
              </div>
              <label className={styles.switchControl}>
                <input
                  aria-labelledby="notes-encryption-enabled-title"
                  checked={props.appSettings.notesEncryptionEnabled}
                  className={styles.switchInput}
                  disabled={isEncryptionRowDisabled}
                  type="checkbox"
                  onChange={handleNotesEncryptionEnabledChange}
                />
                <span className={styles.switchTrack} aria-hidden="true"><span className={styles.switchThumb} /></span>
                <span className={styles.visuallyHidden}>{t("notesEncryption")}</span>
              </label>
            </div>
          </Tooltip>
        </div>
      </section>
      <section className={styles.settingsSection} aria-labelledby="automatic-locking-heading">
        <h2 className={`${styles.settingsSubsectionHeader} ${styles.settingsSubsectionHeaderSpaced}`} id="automatic-locking-heading">{t("automaticLocking")}</h2>
        <div className={styles.settingsRows}>
          <Tooltip
            arrow
            disableFocusListener={!isLockOnSystemSleepRowDisabled}
            disableHoverListener={!isLockOnSystemSleepRowDisabled}
            disableTouchListener={!isLockOnSystemSleepRowDisabled}
            enterDelay={300}
            enterNextDelay={300}
            title={t("lockScreenRequired")}
          >
            <div className={`${styles.settingsRow} ${isLockOnSystemSleepRowDisabled ? styles.settingsRowDisabled : ""}`}>
              <div className={styles.settingsRowText}>
                <h3 className={styles.settingsSectionTitle} id="lock-screen-on-system-sleep-enabled-title">{t("lockOnSystemSleep")}</h3>
                <p className={styles.settingsSectionDescription}>{t("lockOnSystemSleepHelp")}</p>
              </div>
              <label className={styles.switchControl}>
                <input
                  aria-labelledby="lock-screen-on-system-sleep-enabled-title"
                  checked={props.appSettings.lockScreenOnSystemSleepEnabled}
                  className={styles.switchInput}
                  disabled={isLockOnSystemSleepRowDisabled}
                  type="checkbox"
                  onChange={handleLockOnSystemSleepEnabledChange}
                />
                <span className={styles.switchTrack} aria-hidden="true"><span className={styles.switchThumb} /></span>
                <span className={styles.visuallyHidden}>{t("lockOnSystemSleep")}</span>
              </label>
            </div>
          </Tooltip>
          <Tooltip
            arrow
            disableFocusListener={!isIdleTimeoutRowDisabled}
            disableHoverListener={!isIdleTimeoutRowDisabled}
            disableTouchListener={!isIdleTimeoutRowDisabled}
            enterDelay={300}
            enterNextDelay={300}
            title={t("lockScreenRequired")}
          >
            <div className={`${styles.settingsRow} ${isIdleTimeoutRowDisabled ? styles.settingsRowDisabled : ""}`}>
              <div className={styles.settingsRowText}>
                <label className={styles.settingsSectionTitle} htmlFor="lock-screen-idle-timeout">{t("lockAfterIdle")}</label>
                <p className={styles.settingsSectionDescription}>{t("lockAfterIdleHelp")}</p>
              </div>
              <select
                className={styles.settingsSelect}
                disabled={isIdleTimeoutRowDisabled}
                id="lock-screen-idle-timeout"
                value={props.appSettings.lockScreenIdleTimeout}
                onChange={handleLockScreenIdleTimeoutChange}
              >
                <option value={LockScreenIdleTimeout.NEVER}>{t("time.never")}</option>
                <option value={LockScreenIdleTimeout.ONE_MINUTE}>{t("time.oneMinute")}</option>
                <option value={LockScreenIdleTimeout.FIVE_MINUTES}>{t("time.fiveMinutes")}</option>
                <option value={LockScreenIdleTimeout.TEN_MINUTES}>{t("time.tenMinutes")}</option>
                <option value={LockScreenIdleTimeout.TWENTY_MINUTES}>{t("time.twentyMinutes")}</option>
                <option value={LockScreenIdleTimeout.FORTY_FIVE_MINUTES}>{t("time.fortyFiveMinutes")}</option>
                <option value={LockScreenIdleTimeout.SIXTY_MINUTES}>{t("time.sixtyMinutes")}</option>
              </select>
            </div>
          </Tooltip>
        </div>
      </section>
      <section className={styles.settingsSection} aria-labelledby="privacy-heading">
        <h2 className={`${styles.settingsSubsectionHeader} ${styles.settingsSubsectionHeaderSpaced}`} id="privacy-heading">{t("privacy")}</h2>
        <div className={styles.settingsRows}>
          <Tooltip
            arrow
            disableFocusListener={!isContentProtectionRowDisabled}
            disableHoverListener={!isContentProtectionRowDisabled}
            disableTouchListener={!isContentProtectionRowDisabled}
            enterDelay={300}
            enterNextDelay={300}
            title={t("lockScreenRequired")}
          >
            <div className={`${styles.settingsRow} ${isContentProtectionRowDisabled ? styles.settingsRowDisabled : ""}`}>
              <div className={styles.settingsRowText}>
                <h3 className={styles.settingsSectionTitle} id="lock-screen-content-protection-enabled-title">{t("preventScreenCapture")}</h3>
                <p className={styles.settingsSectionDescription}>{t("preventScreenCaptureHelp")}</p>
              </div>
              <label className={styles.switchControl}>
                <input
                  aria-labelledby="lock-screen-content-protection-enabled-title"
                  checked={props.appSettings.lockScreenContentProtectionEnabled}
                  className={styles.switchInput}
                  disabled={isContentProtectionRowDisabled}
                  type="checkbox"
                  onChange={handleLockScreenContentProtectionEnabledChange}
                />
                <span className={styles.switchTrack} aria-hidden="true"><span className={styles.switchThumb} /></span>
                <span className={styles.visuallyHidden}>{t("preventScreenCapture")}</span>
              </label>
            </div>
          </Tooltip>
          <div className={styles.settingsRow}>
            <div className={styles.settingsRowText}>
              <label className={styles.settingsSectionTitle} htmlFor="clipboard-clear-delay">{t("clearCopiedNoteTextAfter")}</label>
              <p className={styles.settingsSectionDescription}>{t("clearCopiedNoteTextAfterHelp")}</p>
            </div>
            <select
              className={styles.settingsSelect}
              id="clipboard-clear-delay"
              value={props.appSettings.clipboardClearDelay}
              onChange={handleClipboardClearDelayChange}
            >
              <option value={ClipboardClearDelay.NEVER}>{t("time.never")}</option>
              <option value={ClipboardClearDelay.THIRTY_SECONDS}>{t("time.thirtySeconds")}</option>
              <option value={ClipboardClearDelay.TWO_MINUTES}>{t("time.twoMinutes")}</option>
              <option value={ClipboardClearDelay.FIVE_MINUTES}>{t("time.fiveMinutes")}</option>
              <option value={ClipboardClearDelay.TEN_MINUTES}>{t("time.tenMinutes")}</option>
              <option value={ClipboardClearDelay.THIRTY_MINUTES}>{t("time.thirtyMinutes")}</option>
            </select>
          </div>
          <Tooltip
            arrow
            disableFocusListener={!isClearCopiedTextOnLockRowDisabled}
            disableHoverListener={!isClearCopiedTextOnLockRowDisabled}
            disableTouchListener={!isClearCopiedTextOnLockRowDisabled}
            enterDelay={300}
            enterNextDelay={300}
            title={t("lockScreenRequired")}
          >
            <div className={`${styles.settingsRow} ${isClearCopiedTextOnLockRowDisabled ? styles.settingsRowDisabled : ""}`}>
              <div className={styles.settingsRowText}>
                <h3 className={styles.settingsSectionTitle} id="clear-copied-text-on-lock-enabled-title">{t("clearCopiedTextOnLock")}</h3>
                <p className={styles.settingsSectionDescription}>{t("clearCopiedTextOnLockHelp")}</p>
              </div>
              <label className={styles.switchControl}>
                <input
                  aria-labelledby="clear-copied-text-on-lock-enabled-title"
                  checked={props.appSettings.clearCopiedTextOnLockEnabled}
                  className={styles.switchInput}
                  disabled={isClearCopiedTextOnLockRowDisabled}
                  type="checkbox"
                  onChange={handleClearCopiedTextOnLockEnabledChange}
                />
                <span className={styles.switchTrack} aria-hidden="true"><span className={styles.switchThumb} /></span>
                <span className={styles.visuallyHidden}>{t("clearCopiedTextOnLock")}</span>
              </label>
            </div>
          </Tooltip>
        </div>
      </section>
    </div>
  );
}

export default Security;
