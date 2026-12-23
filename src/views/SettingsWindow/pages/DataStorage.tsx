/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { UserAgent } from "../../../utils/UserAgent";
import styles from "./SettingsPages.module.css";

function DataStorage() {
  const { t } = useTranslation();
  const [notesLocation, setNotesFolderLocation] = useState("");
  const [backupLocation, setBackupFolderLocation] = useState("");
  const [passwordEncryptionDataLocation, setSecurityFolderLocation] = useState("");
  const [settingsLocation, setSettingsFolderLocation] = useState("");
  const [hasOpenDataFolderError, setHasOpenDataFolderError] = useState(false);

  useEffect(() => {
    window.api.storage.getNotesFolderLocation()
      .then(setNotesFolderLocation)
      .catch((err: Error) => {
        console.error("Failed to load notes folder location:", err.message);
      });

    if (UserAgent.isElectron) {
      window.api.storage.getBackupFolderLocation()
        .then(setBackupFolderLocation)
        .catch((err: Error) => {
          console.error("Failed to load backup folder location:", err.message);
        });
    }

    window.api.settings.getSettingsFolderLocation()
      .then(setSettingsFolderLocation)
      .catch((err: Error) => {
        console.error("Failed to load settings folder location:", err.message);
      });

    if (UserAgent.isElectron) {
      window.api.security.getSecurityFolderLocation()
        .then(setSecurityFolderLocation)
        .catch((err: Error) => {
          console.error("Failed to load security folder location:", err.message);
        });
    }
  }, []);

  const handleOpenDataFolder = async (): Promise<void> => {
    setHasOpenDataFolderError(false);

    if (!await window.api.storage.openAppDataFolder()) {
      setHasOpenDataFolderError(true);
    }
  };

  return (
    <div className={styles.dataStoragePage}>
      <section className={styles.settingsSection} aria-labelledby="notes-folder-location-title">
        <div className={styles.settingsRows}>
          <div className={styles.settingsRow}>
            <div className={styles.settingsRowText}>
              <h3 className={styles.settingsSectionTitle} id="notes-folder-location-title">{t("notesLocation")}</h3>
              <p className={styles.settingsSectionDescription}>{notesLocation}</p>
            </div>
          </div>
          <div className={styles.settingsRow}>
            <div className={styles.settingsRowText}>
              <h3 className={styles.settingsSectionTitle}>{t("settingsLocation")}</h3>
              <p className={styles.settingsSectionDescription}>{settingsLocation}</p>
            </div>
          </div>
          {UserAgent.isElectron && (
            <div className={styles.settingsRow}>
              <div className={styles.settingsRowText}>
                <h3 className={styles.settingsSectionTitle}>{t("passwordEncryptionDataLocation")}</h3>
                <p className={styles.settingsSectionDescription}>{passwordEncryptionDataLocation}</p>
              </div>
            </div>
          )}
          {UserAgent.isElectron && (
            <div className={styles.settingsRow}>
              <div className={styles.settingsRowText}>
                <h3 className={styles.settingsSectionTitle}>{t("backupLocation")}</h3>
                <p className={styles.settingsSectionDescription}>{backupLocation}</p>
              </div>
            </div>
          )}
        </div>
      </section>
      {UserAgent.isElectron && (
        <div className={styles.dataStorageAction}>
          {hasOpenDataFolderError && (
            <p className={styles.settingsSectionError} role="alert">{t("openDataFolderFailed")}</p>
          )}
          <button className={styles.settingsButton} type="button" onClick={handleOpenDataFolder}>
            {t("openDataFolder")}
          </button>
        </div>
      )}
    </div>
  );
}

export default DataStorage;
