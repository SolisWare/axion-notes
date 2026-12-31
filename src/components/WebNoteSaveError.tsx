/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { getPendingNotes, getPendingSince } from "../browser/storage/noteStorage";
import ErrorToast from "./ErrorToast";

const errorDelayMs = 1_000;

export default function WebNoteSaveError(props: { isSelectionMode?: boolean }) {
  const { t } = useTranslation();
  const pendingSince = useSyncExternalStore(window.api.storage.onNotesChange, getPendingSince);
  const [showError, setShowError] = useState(false);

  useEffect(() => {
    if (pendingSince === undefined) {
      setShowError(false);
      return;
    }

    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    const remaining = errorDelayMs - (performance.now() - pendingSince);
    const timer = window.setTimeout(() => setShowError(true), Math.max(0, remaining));
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("beforeunload", warnBeforeLeaving);
    };
  }, [pendingSince]);

  function retry() {
    getPendingNotes().forEach(window.api.storage.setNote);
  }

  return showError ? (
    <ErrorToast
      message={t("browserNoteSaveFailed")}
      action={{ label: t("retry"), onClick: retry }}
      bottomOffset={props.isSelectionMode ? 80 : 0}
    />
  ) : null;
}
