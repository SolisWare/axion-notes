/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { ChangeEvent, CSSProperties, ReactNode, useLayoutEffect, useRef, useState } from "react";
import SyncIcon from "@mui/icons-material/Sync";
import { useTranslation } from "react-i18next";
import { AppSettings } from "../../../settings/AppSettings";
import { getLanguagePickerLabel, SUPPORTED_LANGUAGES, SupportedLanguageCode } from "../../../i18n/languageConfig";
import { NoteLayoutPreference } from "../../../settings/NoteLayoutPreference";
import { NoteSortOrder } from "../../../settings/noteSortOrder";
import { UserAgent } from "../../../utils/UserAgent";
import { DateFormat } from "../../../utils/dt-formatter/DateFormat";
import { Formatter } from "../../../utils/dt-formatter/Formatter";
import { TimeFormat } from "../../../utils/dt-formatter/TimeFormat";
import styles from "./SettingsPages.module.css";

type GeneralProps = {
  appSettings: AppSettings;
  onLanguageChange?: () => void;
  onResortNotes?: () => void;
  onAppSettingsChange: (settings: AppSettings) => void;
};

type FittedSelectProps = {
  children: ReactNode;
  className: string;
  id: string;
  selectedLabel: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLSelectElement>) => void;
};

function General(props: GeneralProps) {
  const { i18n, t } = useTranslation();
  const currentLanguage = i18n?.language;
  const dateTimeControlsRef = useRef<HTMLDivElement | null>(null);
  const timeFormatRadioGroupRef = useRef<HTMLFieldSetElement | null>(null);
  const [isTimeFormatStacked, setIsTimeFormatStacked] = useState(false);
  const currentYear = new Date().getFullYear();
  const dateFormatSampleDate = new Date(currentYear, 5, 20);
  const dateTimeFormatPreview = new Date();
  const formattedDateTimePreview = `${t("exampleLabel")} ${Formatter.getFormattedDate(dateTimeFormatPreview, props.appSettings.dateFormat)} ${t("at")} ${Formatter.getFormattedTimestamp(dateTimeFormatPreview, props.appSettings.timeFormat)}`;
  const dateFormatGroups = [
    {
      label: "MM-DD-YYYY",
      options: [
        DateFormat.MonthDayYearShortSlash,
        DateFormat.MonthDayYearSlash
      ]
    },
    {
      label: "DD-MM-YYYY",
      options: [
        DateFormat.DayMonthYearShortSlash,
        DateFormat.DayMonthYearSlash,
        DateFormat.DayMonthYearDot,
        DateFormat.DayMonthYearDash
      ]
    },
    {
      label: "YYYY-MM-DD",
      options: [
        DateFormat.YearMonthDaySlash,
        DateFormat.YearMonthDayDot,
        DateFormat.YearMonthDayDash
      ]
    }
  ];
  const noteSortOptions = [
    { value: NoteSortOrder.DATE_CREATED_ASC, label: t("noteSortDateCreatedAsc") },
    { value: NoteSortOrder.DATE_CREATED_DESC, label: t("noteSortDateCreatedDesc") },
    { value: NoteSortOrder.LAST_MODIFIED, label: t("lastModified") },
    { value: NoteSortOrder.TITLE_ASC, label: t("titleAsc") },
    { value: NoteSortOrder.TITLE_DESC, label: t("titleDesc") }
  ];
  const isResortNotesDisabled = props.appSettings.notesSortOrder === NoteSortOrder.CUSTOM;
  const customNoteSortLabel = t("noteSortCustom");
  const selectedNoteSortLabel = isResortNotesDisabled
    ? customNoteSortLabel
    : noteSortOptions.find((option) => option.value === props.appSettings.notesSortOrder)?.label ?? "";

  useLayoutEffect(() => {
    const dateTimeControls = dateTimeControlsRef.current;
    const timeFormatRadioGroup = timeFormatRadioGroupRef.current;

    if (!dateTimeControls || !timeFormatRadioGroup) {
      return;
    }

    const measure = () => {
      const radioOptionWidths = Array.from(timeFormatRadioGroup.children)
        .reduce((totalWidth, option) => totalWidth + option.getBoundingClientRect().width, 0);
      const radioOptionGap = parseFloat(window.getComputedStyle(timeFormatRadioGroup).columnGap) || 0;
      const requiredWidth = radioOptionWidths + radioOptionGap;
      const shouldStack = timeFormatRadioGroup.clientWidth > 0
        && requiredWidth > timeFormatRadioGroup.clientWidth;

      setIsTimeFormatStacked((currentValue) => currentValue === shouldStack ? currentValue : shouldStack);
    };

    measure();

    const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : undefined;
    resizeObserver?.observe(dateTimeControls);
    window.addEventListener("resize", measure);

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [currentLanguage]);

  function handleKeepNotesOnTopChange(event: ChangeEvent<HTMLInputElement>) {
    props.onAppSettingsChange({
      ...props.appSettings,
      keepNotesMainWindowOnTop: event.target.checked
    });
  }

  function handleNoteSortOrderChange(event: ChangeEvent<HTMLSelectElement>) {
    props.onAppSettingsChange({
      ...props.appSettings,
      notesSortOrder: event.target.value as NoteSortOrder
    });

    event.currentTarget.blur();
  }

  function handleNoteLayoutChange(event: ChangeEvent<HTMLSelectElement>) {
    props.onAppSettingsChange({
      ...props.appSettings,
      noteLayout: event.target.value as NoteLayoutPreference
    });

    event.currentTarget.blur();
  }

  function handleLanguageChange(event: ChangeEvent<HTMLSelectElement>) {
    const language = event.target.value as SupportedLanguageCode;

    props.onAppSettingsChange({
      ...props.appSettings,
      language
    });
    if (language !== i18n.language) {
      props.onLanguageChange?.();
    }

    event.currentTarget.blur();
  }

  function handleDateFormatChange(event: ChangeEvent<HTMLSelectElement>) {
    props.onAppSettingsChange({
      ...props.appSettings,
      dateFormat: event.target.value as DateFormat
    });

    event.currentTarget.blur();
  }

  function handleTimeFormatChange(event: ChangeEvent<HTMLInputElement>) {
    props.onAppSettingsChange({
      ...props.appSettings,
      timeFormat: event.target.value as TimeFormat
    });
  }

  return (
    <div className={styles.generalPage}>
      <section className={styles.settingsSection} aria-labelledby="note-sort-order-title">
        <div className={styles.settingsRows}>
          <div className={styles.settingsRow}>
            <label className={styles.settingsSectionTitle} id="note-sort-order-title" htmlFor="note-sort-order">{t("sortNotesBy")}</label>
            <div className={styles.sortControls}>
              <FittedSelect
                className={styles.settingsSelect}
                id="note-sort-order"
                selectedLabel={selectedNoteSortLabel}
                value={props.appSettings.notesSortOrder}
                onChange={handleNoteSortOrderChange}
              >
                {isResortNotesDisabled && (
                  <option value={NoteSortOrder.CUSTOM} hidden>{customNoteSortLabel}</option>
                )}
                {noteSortOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </FittedSelect>
              <button className={styles.linkButton} disabled={isResortNotesDisabled} type="button" onClick={props.onResortNotes ?? window.api.noteSort.requestSort}>
                <SyncIcon fontSize="small" />
                <span>{t("resortNotes")}</span>
              </button>
            </div>
          </div>
          {UserAgent.isElectron && (
            <div className={styles.settingsRow}>
              <div className={styles.settingsRowText}>
                <label className={styles.settingsSectionTitle} id="note-layout-title" htmlFor="note-layout">{t("noteLayout")}</label>
                <p className={styles.settingsSectionDescription}>{t("noteLayoutHelp")}</p>
              </div>
              <select
                className={styles.settingsSelect}
                id="note-layout"
                value={props.appSettings.noteLayout}
                onChange={handleNoteLayoutChange}
              >
                <option value={NoteLayoutPreference.GRID}>{t("grid")}</option>
                <option value={NoteLayoutPreference.LIST}>{t("list")}</option>
              </select>
            </div>
          )}
          {UserAgent.isElectron && (
            <div className={styles.settingsRow}>
              <div className={styles.settingsRowText}>
                <h3 className={styles.settingsSectionTitle} id="keep-notes-on-top-title">{t("keepNotesOnTop")}</h3>
                <p className={styles.settingsSectionDescription}>{t("keepNotesOnTopHelp")}</p>
              </div>
              <label className={styles.switchControl}>
                <input
                  checked={props.appSettings.keepNotesMainWindowOnTop}
                  className={styles.switchInput}
                  type="checkbox"
                  onChange={handleKeepNotesOnTopChange}
                />
                <span className={styles.switchTrack} aria-hidden="true">
                  <span className={styles.switchThumb} />
                </span>
                <span className={styles.visuallyHidden}>{t("keepNotesOnTop")}</span>
              </label>
            </div>
          )}
          <div className={styles.settingsRow}>
            <label className={styles.settingsSectionTitle} id="date-time-format-title" htmlFor="date-format">
              {t("dateTimeFormat")}
            </label>
            <div className={styles.dateTimeControls} ref={dateTimeControlsRef}>
              <select
                className={styles.settingsSelect}
                id="date-format"
                value={props.appSettings.dateFormat}
                onChange={handleDateFormatChange}
              >
                {dateFormatGroups.map((dateFormatGroup) => (
                  <optgroup key={dateFormatGroup.label} label={dateFormatGroup.label}>
                    {dateFormatGroup.options.map((dateFormat) => (
                      <option key={dateFormat} value={dateFormat}>
                        {Formatter.getFormattedDate(dateFormatSampleDate, dateFormat)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <fieldset
                className={`${styles.timeFormatRadioGroup}${isTimeFormatStacked ? ` ${styles.timeFormatRadioGroupStacked}` : ""}`}
                aria-label={t("timeFormat")}
                ref={timeFormatRadioGroupRef}
              >
                <label className={styles.timeFormatRadioOption}>
                  <input
                    checked={props.appSettings.timeFormat === TimeFormat.Regular}
                    className={styles.radioInput}
                    name="time-format"
                    type="radio"
                    value={TimeFormat.Regular}
                    onChange={handleTimeFormatChange}
                  />
                  <span className={styles.radioControl} aria-hidden="true" />
                  <span className={styles.radioLabel}>{t("timeFormatOptions.regular")}</span>
                </label>
                <label className={styles.timeFormatRadioOption}>
                  <input
                    checked={props.appSettings.timeFormat === TimeFormat.Military}
                    className={styles.radioInput}
                    name="time-format"
                    type="radio"
                    value={TimeFormat.Military}
                    onChange={handleTimeFormatChange}
                  />
                  <span className={styles.radioControl} aria-hidden="true" />
                  <span className={styles.radioLabel}>{t("timeFormatOptions.military")}</span>
                </label>
              </fieldset>
              <span className={styles.dateTimeFormatPreview}>{formattedDateTimePreview}</span>
            </div>
          </div>
          <div className={styles.settingsRow}>
            <label className={styles.settingsSectionTitle} id="language-title" htmlFor="language">
              {t("language")}
            </label>
            <div className={styles.sortControls}>
              <select
                className={styles.settingsSelect}
                id="language"
                value={props.appSettings.language}
                onChange={handleLanguageChange}
              >
                {SUPPORTED_LANGUAGES.map((language) => (
                  <option key={language.code} value={language.code}>
                    {getLanguagePickerLabel(language)}
                  </option>
                ))}
              </select>
              {UserAgent.isElectron && (
                <span className={styles.settingsLanguageSwitcherNote}>{t("requiresRestart")}</span>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function FittedSelect(props: FittedSelectProps) {
  const SELECT_MIN_FONT_SIZE = 10;
  const SELECT_NATIVE_CONTROL_RESERVED_WIDTH = 34;

  const selectRef = useRef<HTMLSelectElement | null>(null);
  const measurementRef = useRef<HTMLSpanElement | null>(null);
  const [fontSize, setFontSize] = useState<number | undefined>();

  useLayoutEffect(() => {
    const select = selectRef.current;
    const measurement = measurementRef.current;

    if (!select || !measurement) {
      return;
    }

    const measure = () => {
      const previousFontSize = select.style.fontSize;
      select.style.fontSize = "";

      const baseComputedStyle = window.getComputedStyle(select);
      const baseSelectFontSize = parseFloat(baseComputedStyle.fontSize);
      const horizontalPadding = parseFloat(baseComputedStyle.paddingLeft) + parseFloat(baseComputedStyle.paddingRight);
      const availableWidth = select.clientWidth - horizontalPadding - SELECT_NATIVE_CONTROL_RESERVED_WIDTH;

      measurement.style.font = baseComputedStyle.font;
      measurement.textContent = props.selectedLabel;
      const measuredTextWidth = measurement.getBoundingClientRect().width;

      const nextFontSize = measuredTextWidth > availableWidth && availableWidth > 0
        ? Math.max(
            SELECT_MIN_FONT_SIZE,
            Math.floor((baseSelectFontSize * availableWidth / measuredTextWidth) * 10) / 10
          )
        : undefined;

      select.style.fontSize = previousFontSize;
      setFontSize((currentFontSize) => currentFontSize === nextFontSize ? currentFontSize : nextFontSize);
    };

    measure();

    const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : undefined;
    resizeObserver?.observe(select);
    window.addEventListener("resize", measure);

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [props.selectedLabel]);

  const selectStyle: CSSProperties | undefined = fontSize ? { fontSize } : undefined;

  return (
    <>
      <select
        className={props.className}
        id={props.id}
        ref={selectRef}
        style={selectStyle}
        value={props.value}
        onChange={props.onChange}
      >
        {props.children}
      </select>
      <span
        ref={measurementRef}
        style={{
          left: -9999,
          position: "absolute",
          top: -9999,
          visibility: "hidden",
          whiteSpace: "nowrap"
        }}
      />
    </>
  );
}

export default General;
