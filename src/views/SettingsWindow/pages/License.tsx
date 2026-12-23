/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { SystemTheme } from "../../../theme/SystemTheme";
import LicenseWindow from "../../LicenseWindow/LicenseWindow";
import styles from "./SettingsPages.module.css";

type LicenseProps = {
  theme: SystemTheme;
};

function License(props: LicenseProps) {
  return (
    <div className={styles.licensePage}>
      <LicenseWindow theme={props.theme} embedded />
    </div>
  );
}

export default License;
