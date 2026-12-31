/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import CancelRoundedIcon from "@mui/icons-material/CancelRounded";
import styles from "./AppToast.module.css";

type ErrorToastProps = {
  message: string;
  action?: { label: string; onClick: () => void };
  bottomOffset?: number;
};

export default function ErrorToast({ message, action, bottomOffset }: ErrorToastProps) {
  return (
    <div className={`${styles.toast} ${styles.error}`} role="alert" style={{ marginBottom: bottomOffset }}>
      <CancelRoundedIcon fontSize="small" aria-hidden="true" />
      <span>{message}</span>
      {action && (
        <button type="button" className={styles.action} onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  );
}
