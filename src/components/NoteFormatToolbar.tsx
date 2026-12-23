/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import FormatBoldRoundedIcon from "@mui/icons-material/FormatBoldRounded";
import BorderColorRoundedIcon from "@mui/icons-material/BorderColorRounded";
import CheckBoxOutlinedIcon from "@mui/icons-material/CheckBoxOutlined";
import CodeRoundedIcon from "@mui/icons-material/CodeRounded";
import FormatClearRoundedIcon from "@mui/icons-material/FormatClearRounded";
import FormatItalicRoundedIcon from "@mui/icons-material/FormatItalicRounded";
import FormatListBulletedRoundedIcon from "@mui/icons-material/FormatListBulletedRounded";
import FormatListNumberedRoundedIcon from "@mui/icons-material/FormatListNumberedRounded";
import FormatUnderlinedRoundedIcon from "@mui/icons-material/FormatUnderlinedRounded";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import StrikethroughSRoundedIcon from "@mui/icons-material/StrikethroughSRounded";
import SubscriptRoundedIcon from "@mui/icons-material/SubscriptRounded";
import SuperscriptRoundedIcon from "@mui/icons-material/SuperscriptRounded";
import { IconButton } from "@mui/material";
import { CSSProperties, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import DashedListIcon from "./DashedListIcon";
import { RichTextFormatAction, RichTextFormatCommand } from "../types/RichTextFormatCommand";
import { RichTextFormatState } from "../types/RichTextFormatState";
import { NOTE_FONT_CATEGORIES, NOTE_FONT_OPTIONS, NoteFontPreference } from "../settings/NoteFontPreference";
import { DEFAULT_NOTE_CONTENT_FONT_SIZE, NOTE_CONTENT_FONT_SIZE_OPTIONS, NoteFontSize } from "../settings/NoteFontSize";
import { getAppColors } from "../theme/AppColors";
import { SystemTheme } from "../theme/SystemTheme";
import styles from "./NoteFormatToolbar.module.css";

type NoteFormatToolbarProps = {
  theme: SystemTheme;
  formatState: RichTextFormatState;
  onFormatAction: (command: RichTextFormatAction) => void;
  className?: string;
  pinned?: boolean;
  surfaceColor?: string;
  compactInlineStyles?: boolean;
  selectedFont?: NoteFontPreference;
};

function NoteFormatToolbar(props: NoteFormatToolbarProps) {
  const { t } = useTranslation();
  const [isInlineStyleMenuOpen, setIsInlineStyleMenuOpen] = useState(false);
  const [isListMenuOpen, setIsListMenuOpen] = useState(false);
  const [isFontSizeMenuOpen, setIsFontSizeMenuOpen] = useState(false);
  const [isFontMenuOpen, setIsFontMenuOpen] = useState(false);
  const [selectedFontSize, setSelectedFontSize] = useState<NoteFontSize>(props.formatState.activeFontSize ?? DEFAULT_NOTE_CONTENT_FONT_SIZE);
  const [selectedFont, setSelectedFont] = useState(props.formatState.activeFont ?? props.selectedFont);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const appColors = getAppColors(props.theme);
  const isInlineStyleActive = props.formatState.isBoldActive
    || props.formatState.isItalicActive
    || props.formatState.isUnderlineActive
    || props.formatState.isStrikethroughActive
    || props.formatState.isInlineCodeActive
    || props.formatState.isHighlightActive;
  const isListActive = props.formatState.isBulletListActive
    || props.formatState.isDashedListActive
    || props.formatState.isNumberedListActive
    || props.formatState.isChecklistActive;
  const selectedFontOption = props.formatState.isFontMixed
    ? undefined
    : NOTE_FONT_OPTIONS.find((fontOption) => fontOption.value === (props.formatState.activeFont ?? selectedFont));
  const fontPickerButtonLabel = props.compactInlineStyles
    ? "Aa"
    : props.formatState.isFontMixed
      ? t("multiple")
      : t(selectedFontOption?.labelKey ?? "mainWindow.note.formatToolbar.font");
  const toolbarStyle = {
    "--note-format-toolbar-button-hover-background": appColors.SETTINGS_NAV_HOVER_BACKGROUND,
    "--note-format-toolbar-button-hover-text": appColors.SETTINGS_NAV_HOVER_TEXT,
    "--note-format-toolbar-background": props.pinned
      ? `color-mix(in srgb, ${props.surfaceColor ?? appColors.SETTINGS_CONTENT_BACKGROUND} 32%, ${appColors.SETTINGS_CONTENT_BACKGROUND})`
      : props.surfaceColor
      ? `color-mix(in srgb, ${props.surfaceColor} 42%, rgba(255, 255, 255, 0.96))`
      : undefined,
    "--note-format-toolbar-divider": `color-mix(in srgb, ${appColors.NOTE_TEXT} 20%, transparent)`,
    "--note-format-toolbar-text": appColors.NOTE_TEXT
  } as CSSProperties;

  useEffect(() => {
    setSelectedFont(props.formatState.activeFont ?? props.selectedFont);
  }, [props.formatState.activeFont, props.selectedFont]);

  useEffect(() => {
    setSelectedFontSize(props.formatState.activeFontSize ?? DEFAULT_NOTE_CONTENT_FONT_SIZE);
  }, [props.formatState.activeFontSize]);

  useEffect(() => {
    if (!isInlineStyleMenuOpen && !isListMenuOpen && !isFontSizeMenuOpen && !isFontMenuOpen) {
      return;
    }

    const handleDocumentPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && toolbarRef.current?.contains(event.target)) {
        return;
      }

      setIsInlineStyleMenuOpen(false);
      setIsListMenuOpen(false);
      setIsFontSizeMenuOpen(false);
      setIsFontMenuOpen(false);
    };

    const handleDocumentKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsInlineStyleMenuOpen(false);
        setIsListMenuOpen(false);
        setIsFontSizeMenuOpen(false);
        setIsFontMenuOpen(false);
      }
    };

    document.addEventListener("pointerdown", handleDocumentPointerDown);
    document.addEventListener("keydown", handleDocumentKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handleDocumentPointerDown);
      document.removeEventListener("keydown", handleDocumentKeyDown);
    };
  }, [isInlineStyleMenuOpen, isListMenuOpen, isFontSizeMenuOpen, isFontMenuOpen]);

  return (
    <div
      className={`${styles.toolbar} ${props.pinned ? styles.pinnedToolbar : ""} ${props.className ?? ""}`}
      ref={toolbarRef}
      role="toolbar"
      aria-label={t("format")}
      data-note-format-toolbar="true"
      data-note-format-toolbar-presentation={props.pinned ? "pinned" : "default"}
      onMouseDown={(event) => event.preventDefault()}
      style={toolbarStyle}
    >
      {props.compactInlineStyles ? (
        <div className={styles.compactGroup}>
          <IconButton
            aria-label={t("format")}
            aria-expanded={isInlineStyleMenuOpen}
            aria-haspopup="true"
            aria-pressed={isInlineStyleActive}
            className={`${styles.toolbarButton} ${styles.inlineStyleMenuButton} ${isInlineStyleActive ? styles.toolbarButtonActive : ""}`}
            disableRipple
            disabled={!props.formatState.canFormat}
            onClick={() => {
              setIsListMenuOpen(false);
              setIsFontSizeMenuOpen(false);
              setIsFontMenuOpen(false);
              setIsInlineStyleMenuOpen((isOpen) => !isOpen);
            }}
            size="small"
            title={t("format")}
            type="button"
          >
            <FormatBoldRoundedIcon fontSize="small" />
            <FormatItalicRoundedIcon className={styles.inlineStyleMenuIcon} fontSize="small" />
          </IconButton>
          {isInlineStyleMenuOpen && (
            <div className={styles.inlineStyleSubtoolbar} role="toolbar" aria-label={t("format")}>
              <IconButton
                aria-label={t("formatting.bold")}
                aria-pressed={props.formatState.isBoldActive}
                className={`${styles.toolbarButton} ${props.formatState.isBoldActive ? styles.toolbarButtonActive : ""}`}
                disableRipple
                disabled={!props.formatState.canFormat}
                onClick={() => {
                  props.onFormatAction(RichTextFormatCommand.BOLD);
                  setIsInlineStyleMenuOpen(false);
                }}
                size="small"
                title={t("formatting.bold")}
                type="button"
              >
                <FormatBoldRoundedIcon fontSize="small" />
              </IconButton>
              <IconButton
                aria-label={t("formatting.italic")}
                aria-pressed={props.formatState.isItalicActive}
                className={`${styles.toolbarButton} ${props.formatState.isItalicActive ? styles.toolbarButtonActive : ""}`}
                disableRipple
                disabled={!props.formatState.canFormat}
                onClick={() => {
                  props.onFormatAction(RichTextFormatCommand.ITALIC);
                  setIsInlineStyleMenuOpen(false);
                }}
                size="small"
                title={t("formatting.italic")}
                type="button"
              >
                <FormatItalicRoundedIcon fontSize="small" />
              </IconButton>
              <IconButton
                aria-label={t("formatting.underline")}
                aria-pressed={props.formatState.isUnderlineActive}
                className={`${styles.toolbarButton} ${props.formatState.isUnderlineActive ? styles.toolbarButtonActive : ""}`}
                disableRipple
                disabled={!props.formatState.canFormat}
                onClick={() => {
                  props.onFormatAction(RichTextFormatCommand.UNDERLINE);
                  setIsInlineStyleMenuOpen(false);
                }}
                size="small"
                title={t("formatting.underline")}
                type="button"
              >
                <FormatUnderlinedRoundedIcon fontSize="small" />
              </IconButton>
              <IconButton
                aria-label={t("formatting.strikethrough")}
                aria-pressed={props.formatState.isStrikethroughActive}
                className={`${styles.toolbarButton} ${props.formatState.isStrikethroughActive ? styles.toolbarButtonActive : ""}`}
                disableRipple
                disabled={!props.formatState.canFormat}
                onClick={() => {
                  props.onFormatAction(RichTextFormatCommand.STRIKETHROUGH);
                  setIsInlineStyleMenuOpen(false);
                }}
                size="small"
                title={t("formatting.strikethrough")}
                type="button"
              >
                <StrikethroughSRoundedIcon fontSize="small" />
              </IconButton>
              <IconButton
                aria-label={t("formatting.highlight")}
                aria-pressed={props.formatState.isHighlightActive}
                className={`${styles.toolbarButton} ${props.formatState.isHighlightActive ? styles.toolbarButtonActive : ""}`}
                disableRipple
                disabled={!props.formatState.canFormat}
                onClick={() => {
                  props.onFormatAction(RichTextFormatCommand.HIGHLIGHT);
                  setIsInlineStyleMenuOpen(false);
                }}
                size="small"
                title={t("formatting.highlight")}
                type="button"
              >
                <BorderColorRoundedIcon fontSize="small" />
              </IconButton>
              <IconButton
                aria-label={t("formatting.inlineCode")}
                aria-pressed={props.formatState.isInlineCodeActive}
                className={`${styles.toolbarButton} ${props.formatState.isInlineCodeActive ? styles.toolbarButtonActive : ""}`}
                disableRipple
                disabled={!props.formatState.canFormat}
                onClick={() => {
                  props.onFormatAction(RichTextFormatCommand.INLINE_CODE);
                  setIsInlineStyleMenuOpen(false);
                }}
                size="small"
                title={t("formatting.inlineCode")}
                type="button"
              >
                <CodeRoundedIcon fontSize="small" />
              </IconButton>
            </div>
          )}
        </div>
      ) : (
        <>
          <IconButton
            aria-label={t("formatting.bold")}
            aria-pressed={props.formatState.isBoldActive}
            className={`${styles.toolbarButton} ${props.formatState.isBoldActive ? styles.toolbarButtonActive : ""}`}
            disableRipple
            disabled={!props.formatState.canFormat}
            onClick={() => props.onFormatAction(RichTextFormatCommand.BOLD)}
            size="small"
            title={t("formatting.bold")}
            type="button"
          >
            <FormatBoldRoundedIcon fontSize="small" />
          </IconButton>
          <IconButton
            aria-label={t("formatting.italic")}
            aria-pressed={props.formatState.isItalicActive}
            className={`${styles.toolbarButton} ${props.formatState.isItalicActive ? styles.toolbarButtonActive : ""}`}
            disableRipple
            disabled={!props.formatState.canFormat}
            onClick={() => props.onFormatAction(RichTextFormatCommand.ITALIC)}
            size="small"
            title={t("formatting.italic")}
            type="button"
          >
            <FormatItalicRoundedIcon fontSize="small" />
          </IconButton>
          <IconButton
            aria-label={t("formatting.underline")}
            aria-pressed={props.formatState.isUnderlineActive}
            className={`${styles.toolbarButton} ${props.formatState.isUnderlineActive ? styles.toolbarButtonActive : ""}`}
            disableRipple
            disabled={!props.formatState.canFormat}
            onClick={() => props.onFormatAction(RichTextFormatCommand.UNDERLINE)}
            size="small"
            title={t("formatting.underline")}
            type="button"
          >
            <FormatUnderlinedRoundedIcon fontSize="small" />
          </IconButton>
          <IconButton
            aria-label={t("formatting.strikethrough")}
            aria-pressed={props.formatState.isStrikethroughActive}
            className={`${styles.toolbarButton} ${props.formatState.isStrikethroughActive ? styles.toolbarButtonActive : ""}`}
            disableRipple
            disabled={!props.formatState.canFormat}
            onClick={() => props.onFormatAction(RichTextFormatCommand.STRIKETHROUGH)}
            size="small"
            title={t("formatting.strikethrough")}
            type="button"
          >
            <StrikethroughSRoundedIcon fontSize="small" />
          </IconButton>
          <IconButton
            aria-label={t("formatting.highlight")}
            aria-pressed={props.formatState.isHighlightActive}
            className={`${styles.toolbarButton} ${props.formatState.isHighlightActive ? styles.toolbarButtonActive : ""}`}
            disableRipple
            disabled={!props.formatState.canFormat}
            onClick={() => props.onFormatAction(RichTextFormatCommand.HIGHLIGHT)}
            size="small"
            title={t("formatting.highlight")}
            type="button"
          >
            <BorderColorRoundedIcon fontSize="small" />
          </IconButton>
          <IconButton
            aria-label={t("formatting.inlineCode")}
            aria-pressed={props.formatState.isInlineCodeActive}
            className={`${styles.toolbarButton} ${props.formatState.isInlineCodeActive ? styles.toolbarButtonActive : ""}`}
            disableRipple
            disabled={!props.formatState.canFormat}
            onClick={() => props.onFormatAction(RichTextFormatCommand.INLINE_CODE)}
            size="small"
            title={t("formatting.inlineCode")}
            type="button"
          >
            <CodeRoundedIcon fontSize="small" />
          </IconButton>
        </>
      )}
      <span className={styles.toolbarDivider} aria-hidden="true" />
      {props.compactInlineStyles ? (
        <div className={styles.compactGroup}>
          <IconButton
            aria-label={t("formatting.lists")}
            aria-expanded={isListMenuOpen}
            aria-haspopup="true"
            aria-pressed={isListActive}
            className={`${styles.toolbarButton} ${styles.listMenuButton} ${isListActive ? styles.toolbarButtonActive : ""}`}
            disableRipple
            disabled={!props.formatState.canFormat}
            onClick={() => {
              setIsInlineStyleMenuOpen(false);
              setIsFontSizeMenuOpen(false);
              setIsFontMenuOpen(false);
              setIsListMenuOpen((isOpen) => !isOpen);
            }}
            size="small"
            title={t("formatting.lists")}
            type="button"
          >
            <FormatListBulletedRoundedIcon fontSize="small" />
            <KeyboardArrowDownRoundedIcon className={styles.listMenuButtonIcon} fontSize="small" />
          </IconButton>
          {isListMenuOpen && (
            <div className={styles.listSubtoolbar} role="toolbar" aria-label={t("formatting.lists")}>
              <IconButton
                aria-label={t("formatting.bulletList")}
                aria-pressed={props.formatState.isBulletListActive}
                className={`${styles.toolbarButton} ${props.formatState.isBulletListActive ? styles.toolbarButtonActive : ""}`}
                disableRipple
                disabled={!props.formatState.canFormat}
                onClick={() => {
                  props.onFormatAction(RichTextFormatCommand.BULLET_LIST);
                  setIsListMenuOpen(false);
                }}
                size="small"
                title={t("formatting.bulletList")}
                type="button"
              >
                <FormatListBulletedRoundedIcon fontSize="small" />
              </IconButton>
              <IconButton
                aria-label={t("formatting.dashedList")}
                aria-pressed={props.formatState.isDashedListActive}
                className={`${styles.toolbarButton} ${props.formatState.isDashedListActive ? styles.toolbarButtonActive : ""}`}
                disableRipple
                disabled={!props.formatState.canFormat}
                onClick={() => {
                  props.onFormatAction(RichTextFormatCommand.DASHED_LIST);
                  setIsListMenuOpen(false);
                }}
                size="small"
                title={t("formatting.dashedList")}
                type="button"
              >
                <DashedListIcon />
              </IconButton>
              <IconButton
                aria-label={t("formatting.numberedList")}
                aria-pressed={props.formatState.isNumberedListActive}
                className={`${styles.toolbarButton} ${props.formatState.isNumberedListActive ? styles.toolbarButtonActive : ""}`}
                disableRipple
                disabled={!props.formatState.canFormat}
                onClick={() => {
                  props.onFormatAction(RichTextFormatCommand.NUMBERED_LIST);
                  setIsListMenuOpen(false);
                }}
                size="small"
                title={t("formatting.numberedList")}
                type="button"
              >
                <FormatListNumberedRoundedIcon fontSize="small" />
              </IconButton>
              <IconButton
                aria-label={t("formatting.checklist")}
                aria-pressed={props.formatState.isChecklistActive}
                className={`${styles.toolbarButton} ${props.formatState.isChecklistActive ? styles.toolbarButtonActive : ""}`}
                disableRipple
                disabled={!props.formatState.canFormat}
                onClick={() => {
                  props.onFormatAction(RichTextFormatCommand.CHECKLIST);
                  setIsListMenuOpen(false);
                }}
                size="small"
                title={t("formatting.checklist")}
                type="button"
              >
                <CheckBoxOutlinedIcon fontSize="small" />
              </IconButton>
            </div>
          )}
        </div>
      ) : (
        <>
          <IconButton
            aria-label={t("formatting.bulletList")}
            aria-pressed={props.formatState.isBulletListActive}
            className={`${styles.toolbarButton} ${props.formatState.isBulletListActive ? styles.toolbarButtonActive : ""}`}
            disableRipple
            disabled={!props.formatState.canFormat}
            onClick={() => props.onFormatAction(RichTextFormatCommand.BULLET_LIST)}
            size="small"
            title={t("formatting.bulletList")}
            type="button"
          >
            <FormatListBulletedRoundedIcon fontSize="small" />
          </IconButton>
          <IconButton
            aria-label={t("formatting.dashedList")}
            aria-pressed={props.formatState.isDashedListActive}
            className={`${styles.toolbarButton} ${props.formatState.isDashedListActive ? styles.toolbarButtonActive : ""}`}
            disableRipple
            disabled={!props.formatState.canFormat}
            onClick={() => props.onFormatAction(RichTextFormatCommand.DASHED_LIST)}
            size="small"
            title={t("formatting.dashedList")}
            type="button"
          >
            <DashedListIcon />
          </IconButton>
          <IconButton
            aria-label={t("formatting.numberedList")}
            aria-pressed={props.formatState.isNumberedListActive}
            className={`${styles.toolbarButton} ${props.formatState.isNumberedListActive ? styles.toolbarButtonActive : ""}`}
            disableRipple
            disabled={!props.formatState.canFormat}
            onClick={() => props.onFormatAction(RichTextFormatCommand.NUMBERED_LIST)}
            size="small"
            title={t("formatting.numberedList")}
            type="button"
          >
            <FormatListNumberedRoundedIcon fontSize="small" />
          </IconButton>
          <IconButton
            aria-label={t("formatting.checklist")}
            aria-pressed={props.formatState.isChecklistActive}
            className={`${styles.toolbarButton} ${props.formatState.isChecklistActive ? styles.toolbarButtonActive : ""}`}
            disableRipple
            disabled={!props.formatState.canFormat}
            onClick={() => props.onFormatAction(RichTextFormatCommand.CHECKLIST)}
            size="small"
            title={t("formatting.checklist")}
            type="button"
          >
            <CheckBoxOutlinedIcon fontSize="small" />
          </IconButton>
        </>
      )}
      {!props.compactInlineStyles && (
        <>
          <span className={styles.toolbarDivider} aria-hidden="true" />
          <IconButton
            aria-label={t("formatting.superscript")}
            aria-pressed={props.formatState.isSuperscriptActive}
            className={`${styles.toolbarButton} ${props.formatState.isSuperscriptActive ? styles.toolbarButtonActive : ""}`}
            disableRipple
            disabled={!props.formatState.canFormat}
            onClick={() => props.onFormatAction(RichTextFormatCommand.SUPERSCRIPT)}
            size="small"
            title={t("formatting.superscript")}
            type="button"
          >
            <SuperscriptRoundedIcon className={styles.superscriptIcon} fontSize="small" />
          </IconButton>
          <IconButton
            aria-label={t("formatting.subscript")}
            aria-pressed={props.formatState.isSubscriptActive}
            className={`${styles.toolbarButton} ${props.formatState.isSubscriptActive ? styles.toolbarButtonActive : ""}`}
            disableRipple
            disabled={!props.formatState.canFormat}
            onClick={() => props.onFormatAction(RichTextFormatCommand.SUBSCRIPT)}
            size="small"
            title={t("formatting.subscript")}
            type="button"
          >
            <SubscriptRoundedIcon className={styles.subscriptIcon} fontSize="small" />
          </IconButton>
        </>
      )}
      <span className={styles.toolbarDivider} aria-hidden="true" />
      <div className={styles.fontSizePicker}>
        <button
          aria-label={t("formatting.fontSize")}
          aria-expanded={isFontSizeMenuOpen}
          aria-haspopup="true"
          className={`${styles.fontSizePickerButton} ${props.compactInlineStyles ? styles.compactFontSizePickerButton : styles.expandedFontSizePickerButton}`}
          disabled={!props.formatState.canFormat}
          onClick={() => {
            setIsInlineStyleMenuOpen(false);
            setIsListMenuOpen(false);
            setIsFontMenuOpen(false);
            setIsFontSizeMenuOpen((isOpen) => !isOpen);
          }}
          title={t("formatting.fontSize")}
          type="button"
        >
          <span className={styles.fontSizePickerButtonLabel}>
            {props.formatState.isFontSizeMixed ? "—" : selectedFontSize}
          </span>
          <KeyboardArrowDownRoundedIcon className={styles.fontSizePickerButtonIcon} fontSize="small" />
        </button>
        {isFontSizeMenuOpen && (
          <div className={styles.fontSizePickerMenu} role="menu" aria-label={t("formatting.fontSize")}>
            {NOTE_CONTENT_FONT_SIZE_OPTIONS.map((fontSize) => (
              <button
                className={`${styles.fontSizePickerOption} ${!props.formatState.isFontSizeMixed && selectedFontSize === fontSize ? styles.fontSizePickerOptionActive : ""}`}
                key={fontSize}
                onClick={() => {
                  setSelectedFontSize(fontSize);
                  props.onFormatAction({
                    command: RichTextFormatCommand.FONT_SIZE,
                    fontSize
                  });
                  setIsFontSizeMenuOpen(false);
                }}
                role="menuitem"
                type="button"
              >
                {fontSize}
              </button>
            ))}
          </div>
        )}
      </div>
      <span className={styles.toolbarDivider} aria-hidden="true" />
      <div className={styles.fontPicker}>
        <button
          aria-label={t("formatting.font")}
          aria-expanded={isFontMenuOpen}
          aria-haspopup="true"
          className={`${styles.fontPickerButton} ${props.compactInlineStyles ? styles.compactFontPickerButton : styles.expandedFontPickerButton}`}
          disabled={!props.formatState.canFormat}
          onClick={() => {
            setIsInlineStyleMenuOpen(false);
            setIsListMenuOpen(false);
            setIsFontSizeMenuOpen(false);
            setIsFontMenuOpen((isOpen) => !isOpen);
          }}
          title={t("formatting.font")}
          type="button"
        >
          <span
            className={styles.fontPickerButtonLabel}
            style={{ fontFamily: !props.compactInlineStyles ? selectedFontOption?.fontFamily : undefined }}
          >
            {fontPickerButtonLabel}
          </span>
          <KeyboardArrowDownRoundedIcon className={styles.fontPickerButtonIcon} fontSize="small" />
        </button>
        {isFontMenuOpen && (
          <div className={styles.fontPickerMenu} role="menu" aria-label={t("formatting.font")}>
            {NOTE_FONT_CATEGORIES.map((fontCategory) => (
              <div className={styles.fontPickerCategory} key={fontCategory}>
                <div className={styles.fontPickerCategoryLabel}>
                  {t(`fontCategories.${fontCategory}`)}
                </div>
                {NOTE_FONT_OPTIONS
                  .filter((fontOption) => fontOption.category === fontCategory)
                  .map((fontOption) => (
                    <button
                      className={`${styles.fontPickerOption} ${!props.formatState.isFontMixed && selectedFontOption?.value === fontOption.value ? styles.fontPickerOptionActive : ""}`}
                      key={fontOption.value}
                      onClick={() => {
                        setSelectedFont(fontOption.value);
                        props.onFormatAction({
                          command: RichTextFormatCommand.FONT_FAMILY,
                          noteFont: fontOption.value
                        });
                        setIsFontMenuOpen(false);
                      }}
                      role="menuitem"
                      style={{ fontFamily: fontOption.fontFamily }}
                      type="button"
                    >
                      {t(fontOption.labelKey)}
                    </button>
                  ))}
              </div>
            ))}
          </div>
        )}
      </div>
      <span className={styles.toolbarDivider} aria-hidden="true" />
      <IconButton
        aria-label={t("formatting.clearFormatting")}
        className={styles.toolbarButton}
        disableRipple
        disabled={!props.formatState.canFormat}
        onClick={() => props.onFormatAction(RichTextFormatCommand.CLEAR_FORMATTING)}
        size="small"
        title={t("formatting.clearFormatting")}
        type="button"
      >
        <FormatClearRoundedIcon fontSize="small" />
      </IconButton>
    </div>
  );
}

export default NoteFormatToolbar;
