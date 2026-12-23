/**
 * Copyright (c) 2023-2026 SolisWare and contributors.
 * 
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import PushPinRoundedIcon from "@mui/icons-material/PushPinRounded";
import { Divider, Paper, Theme, Typography } from "@mui/material";
import { makeStyles } from "@mui/styles";
import { useTranslation } from "react-i18next";
import { Formatter } from "../utils/dt-formatter/Formatter";
import FloatingNoteFormatToolbar from "./FloatingNoteFormatToolbar";
import NoteFormatToolbar from "./NoteFormatToolbar";
import NoteRichTextEditor from "./NoteRichTextEditor";
import NoteTextarea from "./NoteTextarea";
import NoteContextMenu, { NoteContextMenuPosition } from "./NoteContextMenu";
import { getAppColors } from "../theme/AppColors";
import { NoteType } from "../types/NoteType";
import { RichTextFormatAction } from "../types/RichTextFormatCommand";
import { getInactiveRichTextFormatState, RichTextFormatState } from "../types/RichTextFormatState";
import { SystemTheme } from "../theme/SystemTheme";
import { ChangeEvent, CSSProperties, MouseEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AppColorStyleProps } from "../types/appColorTypes";
import { getNoteColor, NoteColorKey } from "../theme/NoteColors";
import { getNoteFontFamily, NoteFontPreference } from "../settings/NoteFontPreference";
import { NoteFontSize } from "../settings/NoteFontSize";
import { getNoteSizeDefinition, NoteSizePreference } from "../settings/noteSizePreference";
import { DateFormat } from "../utils/dt-formatter/DateFormat";
import { TimeFormat } from "../utils/dt-formatter/TimeFormat";

type NoteProps = {
  theme: SystemTheme;
  note: NoteType;
  dateFormat: DateFormat;
  timeFormat: TimeFormat;
  noteFont: NoteFontPreference;
  titleFont: NoteFontPreference;
  contentFontSize: NoteFontSize;
  titleFontSize: NoteFontSize;
  richTextEditorEnabled: boolean;
  noteSize: NoteSizePreference;
  showTitles: boolean;
  showNoteFooters: boolean;
  onCloseWindow?: () => void;
  handleDeleteNoteButton: (noteId: string) => void;
  handleDuplicateNote: (note: NoteType) => void;
  handleOpenNoteWindow?: (noteId: string) => void;
  handleMoveNoteToBottom: (noteId: string) => void;
  handleMoveNoteToTop: (noteId: string) => void;
  handleNoteSave: (note: NoteType) => void;
  handleToggleNoteFold?: (note: NoteType) => void;
  handleToggleNotePin?: (note: NoteType) => void;
  isSelectionMode?: boolean;
  isSelected?: boolean;
  onEnterSelectionMode?: () => void;
  onSelectSelection?: (noteId: string) => void;
  onDeselectSelection?: (noteId: string) => void;
  onToggleSelection?: (noteId: string) => void;
  showDragIndicator?: boolean;
  reserveDragIndicatorSpace?: boolean;
  showMoveContextActions?: boolean;
  showOpenNoteWindowContextAction?: boolean;
  showTitleVisibilityContextAction?: boolean;
  showFormatToolbar?: boolean;
  showFloatingFormatToolbar?: boolean;
  showWordCharacterCount?: boolean;
  initiallyShowDragIndicator?: boolean;
  reserveCloseButtonSpace?: boolean;
  style?: CSSProperties;
};

type NoteDateLabelProps = {
  className: string;
  text: string;
};

type FormatActionRequest = {
  id: number;
  command: RichTextFormatAction;
};

const useStyles = makeStyles<Theme, AppColorStyleProps>((theme: Theme) => ({
  note: {
    position: "relative",
    marginBottom: "10px"
  },
  pinnedNoteMarker: {
    position: "absolute",
    top: 9,
    right: 9,
    width: 24,
    height: 24,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 0,
    border: 0,
    background: "transparent",
    zIndex: 2,
    color: ({ appColors }) => appColors.NOTE_FOOTER_TEXT,
    opacity: 0.42,
    transform: "rotate(28deg)",
    transition: "color 120ms ease, opacity 120ms ease, transform 120ms ease",
    "&:hover": {
      opacity: 0.72,
      transform: "rotate(18deg)"
    }
  },
  noteSelectionButton: {
    position: "absolute",
    top: -8,
    left: -8,
    width: 22,
    height: 22,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    boxSizing: "border-box",
    padding: 0,
    WebkitAppearance: "none",
    appearance: "none",
    border: "2px solid currentColor",
    borderRadius: "50%",
    background: "rgba(255, 255, 255, 0.72) !important",
    color: ({ appColors }) => appColors.NOTE_SELECTION,
    outline: "none",
    zIndex: 3,
    transition: "background-color 120ms ease, border-color 120ms ease, box-shadow 120ms ease, transform 120ms ease",
    "&:hover": {
      transform: "scale(1.08)",
      boxShadow: "0 1px 4px rgba(31, 41, 51, 0.22)"
    },
    "&:focus-visible": {
      boxShadow: ({ appColors }) => `0 0 0 2px ${appColors.NOTE_SELECTION}66`
    }
  },
  noteSelectionButtonSelected: {
    background: "rgba(255, 255, 255, 0.72) !important"
  },
  noteSelectionCheck: {
    width: 9,
    height: 5,
    marginTop: -1,
    borderLeft: "2px solid currentColor",
    borderBottom: "2px solid currentColor",
    transform: "rotate(-45deg)"
  },
  noteInnerContainer: {
    width: "100%",
    height: "100%",
    maxWidth: "100%",
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between"
  },
  noteDragIndicatorRow: {
    flex: "0 0 auto",
    height: 15,
    display: "flex",
    justifyContent: "center",
    alignItems: "flex-start",
    paddingTop: 7,
    boxSizing: "border-box",
    cursor: "grab",
    "&:active": {
      cursor: "grabbing"
    }
  },
  noteDragIndicator: {
    width: 34,
    height: 3,
    borderRadius: 999
  },
  noteContentWrapper: {
    flex: "1 1 auto",
    minHeight: 0,
    padding: "0 10px 5px 10px",
    wordBreak: "keep-all",
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between"
  },
  noteContentWrapperWithoutDragIndicator: {
    paddingTop: 12
  },
  noteBody: {
    flex: "1 1 auto",
    minHeight: 0,
    display: "flex",
    flexDirection: "column"
  },
  noteTitleWrapper: {
    flex: "0 0 auto",
    marginBottom: "4px",
    padding: "0 2px"
  },
  noteTitleWrapperWithPinnedFormatToolbar: {
    marginBottom: 0
  },
  noteTitleInput: {
    display: "block",
    width: "100%",
    boxSizing: "border-box",
    WebkitAppearance: "none",
    appearance: "none",
    background: "transparent",
    border: "none",
    borderRadius: 0,
    outline: "none",
    padding: 0,
    fontSize: 17,
    fontWeight: 700,
    lineHeight: "22px",
    color: ({ appColors }) => appColors.NOTE_TEXT + " !important",
    caretColor: ({ appColors }) => appColors.NOTE_TEXT,
    WebkitTextFillColor: ({ appColors }) => appColors.NOTE_TEXT + " !important",
    '&::placeholder': {
      color: ({ appColors }) => appColors.NOTE_PLACEHOLDER_TEXT,
      WebkitTextFillColor: ({ appColors }) => appColors.NOTE_PLACEHOLDER_TEXT,
      opacity: 1
    }
  },
  noteTitleUnderline: {
    height: 1,
    marginTop: 4,
    width: "100%"
  },
  noteTitleUnderlineWithPinnedFormatToolbar: {
    marginTop: 12
  },
  noteContent: {
    position: "relative",
    paddingLeft: "2px",
    paddingRight: "2px",
    flex: "1 1 auto",
    minHeight: 0
  },
  noteFooter: {
    
  },
  noteFooterUtilBar: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: "4px",
    padding: "0 3px"
  },
  noteFooterUtilBarDate: {
    flex: "1 1 auto",
    minWidth: 0,
    paddingTop: "5px",
    fontStyle: "italic",
    color: ({ appColors }) => appColors.NOTE_FOOTER_TEXT,
    overflow: "hidden",
    textAlign: "left",
    whiteSpace: "nowrap"
  },
  noteFooterTextStats: {
    flex: "0 0 auto",
    paddingTop: "5px",
    paddingLeft: 10,
    color: ({ appColors }) => appColors.NOTE_FOOTER_TEXT,
    fontStyle: "italic",
    textAlign: "right",
    whiteSpace: "nowrap"
  }
}));

function getWordCount(content: string): number {
  return content.trim().length === 0 ? 0 : content.trim().split(/\s+/).length;
}

function Note(props: NoteProps) {
  const { t } = useTranslation();
  const appColors = getAppColors(props.theme);
  const classes = useStyles({ appColors });
  
  const [note, setNote] = useState<NoteType>(props.note);
  const [noteContextMenuPosition, setNoteContextMenuPosition] = useState<NoteContextMenuPosition | null>(null);
  const [isNoteHovered, setIsNoteHovered] = useState(props.initiallyShowDragIndicator === true);
  const [formatState, setFormatState] = useState<RichTextFormatState>(getInactiveRichTextFormatState);
  const [formatActionRequest, setFormatActionRequest] = useState<FormatActionRequest | null>(null);

  const isDeleting = useRef(false);
  const latestNote = useRef<NoteType>(props.note);
  const hasUnsavedChanges = useRef(false);

  const isDarkTheme = props.theme === SystemTheme.DARK;
  const color = getNoteColor(note.bgcolor, props.theme);
  const noteFontFamily = getNoteFontFamily(props.noteFont);
  const titleFontFamily = getNoteFontFamily(props.titleFont);
  const noteSizeDefinition = getNoteSizeDefinition(props.noteSize);
  const isTitleHidden = note.isTitleHidden ?? !props.showTitles;
  const isPinned = note.isPinned === true;
  const noteTitleWrapperStyle: CSSProperties | undefined = (props.reserveCloseButtonSpace || isPinned)
    ? { paddingRight: (props.reserveCloseButtonSpace ? 34 : 0) + (isPinned ? 24 : 0) }
    : undefined;
  const noteFooterModifiedLabel = props.noteSize === NoteSizePreference.COMPACT ? t("modified") : t("noteLastModified");
  const noteFooterDateText = `${noteFooterModifiedLabel} ${Formatter.getFormattedDate(note.lastModifiedOn, props.dateFormat)} ${t("at")} ${Formatter.getFormattedTimestamp(note.lastModifiedOn, props.timeFormat)}`;
  const noteFooterTextStats = t("wordCharacterCount", {
    characterCount: note.content.length,
    wordCount: getWordCount(note.content)
  });

  const updateNote = (updatedNote: NoteType) => {
    latestNote.current = updatedNote;
    hasUnsavedChanges.current = false;
    setNote(updatedNote);

    if (!isDeleting.current) {
      props.handleNoteSave(updatedNote);
    }
  };

  const handleTitleChange = (event: ChangeEvent<HTMLInputElement>) => {
    updateNote({
      ...note,
      title: event.target.value,
      lastModifiedOn: new Date()
    });
  };
  
  const handleNoteChange = (content: string, richContent: NoteType["richContent"]) => {
    updateNote({
      ...note,
      content,
      richContent,
      lastModifiedOn: new Date()
    });
  };

  const handlePlainTextNoteChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    updateNote({
      ...note,
      content: event.target.value,
      richContent: undefined,
      lastModifiedOn: new Date()
    });
  };

  useEffect(() => {
    latestNote.current = props.note;
    hasUnsavedChanges.current = false;
    setNote(props.note);
  }, [props.note]);

  useEffect(() => {
    const flushUnsavedNote = () => {
      if (!isDeleting.current && hasUnsavedChanges.current) {
        props.handleNoteSave(latestNote.current);
        hasUnsavedChanges.current = false;
      }
    };

    window.addEventListener("beforeunload", flushUnsavedNote);

    return () => {
      window.removeEventListener("beforeunload", flushUnsavedNote);
      flushUnsavedNote();
    };
  }, [props]);

  const handleNoteContextMenu = (event: React.MouseEvent) => {
    event.preventDefault();
    setNoteContextMenuPosition({
      mouseX: event.clientX + 2,
      mouseY: event.clientY - 6
    });
  };

  const handleCloseNoteContextMenu = () => {
    setNoteContextMenuPosition(null);
  };

  const handleContextMenuDuplicateNote = () => {
    handleCloseNoteContextMenu();
    props.handleDuplicateNote(latestNote.current);
  };

  const handleContextMenuCloseWindow = props.onCloseWindow
    ? () => {
      handleCloseNoteContextMenu();
      props.onCloseWindow?.();
    }
    : undefined;

  const handleContextMenuOpenNoteWindow = props.handleOpenNoteWindow && props.showOpenNoteWindowContextAction !== false
    ? () => {
      handleCloseNoteContextMenu();

      props.handleNoteSave(latestNote.current);
      hasUnsavedChanges.current = false;

      props.handleOpenNoteWindow?.(note.id);
    }
    : undefined;

  const handleContextMenuMoveNoteToTop = () => {
    handleCloseNoteContextMenu();
    props.handleMoveNoteToTop(note.id);
  };

  const handleContextMenuMoveNoteToBottom = () => {
    handleCloseNoteContextMenu();
    props.handleMoveNoteToBottom(note.id);
  };

  const handleContextMenuTogglePin = props.handleToggleNotePin
    ? () => {
      handleCloseNoteContextMenu();
      props.handleToggleNotePin?.(latestNote.current);
    }
    : undefined;

  const handleContextMenuSelectNote = props.onSelectSelection
    ? () => {
      handleCloseNoteContextMenu();

      if (props.isSelectionMode && props.isSelected) {
        props.onDeselectSelection?.(note.id);
        return;
      }

      props.onSelectSelection?.(note.id);
    }
    : undefined;

  const handleContextMenuToggleFold = props.handleToggleNoteFold
    ? () => {
      handleCloseNoteContextMenu();
      props.handleToggleNoteFold?.(latestNote.current);
    }
    : undefined;

  const handlePinnedNoteMarkerClick = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    props.handleToggleNotePin?.(latestNote.current);
  };

  const handleNoteDragIndicatorRowClick = (event: MouseEvent<HTMLElement>) => {
    if (event.metaKey || event.ctrlKey) {
      return;
    }

    props.handleToggleNoteFold?.(latestNote.current);
  };

  const handleNoteDragIndicatorRowDoubleClick = () => {
    if (props.handleOpenNoteWindow && props.showOpenNoteWindowContextAction !== false) {
      props.handleNoteSave(latestNote.current);
      hasUnsavedChanges.current = false;
      props.handleOpenNoteWindow(note.id);
      return;
    }

    props.handleToggleNoteFold?.(latestNote.current);
  };

  const handleFormatAction = (command: RichTextFormatAction) => {
    setFormatActionRequest({
      id: Date.now(),
      command
    });
  };

  const handleContextMenuFormatAction = (command: RichTextFormatAction) => {
    handleFormatAction(command);
    handleCloseNoteContextMenu();
  };

  const handleContextMenuDeleteNote = () => {
    handleCloseNoteContextMenu();
    isDeleting.current = true;
    props.handleDeleteNoteButton(note.id);
  };

  const handleContextMenuNoteColorChange = (colorKey: NoteColorKey) => {
    handleCloseNoteContextMenu();

    if (note.bgcolor === colorKey) {
      return;
    }

    const updatedNote = {
      ...note,
      bgcolor: colorKey
    };

    latestNote.current = updatedNote;
    hasUnsavedChanges.current = false;
    setNote(updatedNote);
    props.handleNoteSave(updatedNote);
  };

  const handleContextMenuToggleTitleVisibility = () => {
    handleCloseNoteContextMenu();

    const updatedNote = {
      ...latestNote.current,
      isTitleHidden: !isTitleHidden
    };

    latestNote.current = updatedNote;
    hasUnsavedChanges.current = false;
    setNote(updatedNote);
    props.handleNoteSave(updatedNote);
  };

  useEffect(() => {
    if (noteContextMenuPosition === null) {
      return;
    }

    const handleDocumentPointerDown = () => handleCloseNoteContextMenu();
    const handleDocumentKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        handleCloseNoteContextMenu();
      }
    };

    document.addEventListener("pointerdown", handleDocumentPointerDown);
    document.addEventListener("keydown", handleDocumentKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handleDocumentPointerDown);
      document.removeEventListener("keydown", handleDocumentKeyDown);
    };
  }, [noteContextMenuPosition]);

  useEffect(() => {
    if (props.richTextEditorEnabled) {
      return;
    }

    const inactiveFormatState = getInactiveRichTextFormatState();
    setFormatState(inactiveFormatState);
    window.api.menu.setRichTextFormatState(inactiveFormatState);
  }, [props.richTextEditorEnabled]);
  
  return (
    <Paper
      elevation={4}
      data-note-copy-source
      className={classes.note}
      onContextMenu={handleNoteContextMenu}
      onMouseEnter={() => setIsNoteHovered(true)}
      onMouseLeave={() => setIsNoteHovered(false)}
      style={{
        width: noteSizeDefinition.width,
        height: noteSizeDefinition.height,
        ...(isDarkTheme ? {
          boxShadow: [
            "0px 2px 4px -1px rgba(118, 137, 156, 0.2)",
            "0px 4px 5px 0px rgba(118, 137, 156, 0.14)",
            "0px 1px 10px 0px rgba(118, 137, 156, 0.12)"
          ].join(",")
        } : {}),
        ...props.style
      }}
    >
      {props.isSelectionMode && (
        <button
          aria-label={props.isSelected ? t("deselectNote") : t("selectNote")}
          aria-pressed={props.isSelected === true}
          className={`${classes.noteSelectionButton} ${props.isSelected ? classes.noteSelectionButtonSelected : ""}`}
          style={{ color: appColors.NOTE_SELECTION }}
          type="button"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            props.onToggleSelection?.(note.id);
          }}
          onPointerDown={(event) => event.stopPropagation()}
        >
          {props.isSelected && <span className={classes.noteSelectionCheck} aria-hidden="true" />}
        </button>
      )}
      {isPinned && props.handleToggleNotePin && (
        <button
          aria-label={t("unpinNote")}
          className={classes.pinnedNoteMarker}
          onClick={handlePinnedNoteMarkerClick}
          onPointerDown={(event) => event.stopPropagation()}
          style={props.reserveCloseButtonSpace ? { right: 36 } : undefined}
          title={t("unpinNote")}
          type="button"
        >
          <PushPinRoundedIcon fontSize="small" />
        </button>
      )}
      {isPinned && !props.handleToggleNotePin && (
        <span
          aria-hidden="true"
          className={classes.pinnedNoteMarker}
          style={props.reserveCloseButtonSpace ? { right: 36 } : undefined}
        >
          <PushPinRoundedIcon fontSize="small" />
        </span>
      )}
      <div className={classes.noteInnerContainer} style={{backgroundColor: color}}>
        {(props.showDragIndicator !== false || props.reserveDragIndicatorSpace === true) && (
          <div
            className={classes.noteDragIndicatorRow}
            aria-hidden="true"
            onClick={props.showDragIndicator !== false && props.handleToggleNoteFold ? handleNoteDragIndicatorRowClick : undefined}
            onDoubleClick={props.showDragIndicator !== false && props.handleOpenNoteWindow && !props.handleToggleNoteFold ? handleNoteDragIndicatorRowDoubleClick : undefined}
            style={props.showDragIndicator === false ? { visibility: "hidden" } : undefined}
          >
            <div
              className={classes.noteDragIndicator}
              style={{
                backgroundColor: appColors.NOTE_FOOTER_TEXT,
                opacity: isNoteHovered ? 0.24 : 0,
                transition: "opacity 120ms ease"
              }}
            />
          </div>
        )}
        <div className={`${classes.noteContentWrapper} ${props.showDragIndicator === false && !props.reserveDragIndicatorSpace && !props.showFormatToolbar ? classes.noteContentWrapperWithoutDragIndicator : ""}`}>
          <div className={classes.noteBody}>
            {props.showFormatToolbar && props.richTextEditorEnabled && (
              <NoteFormatToolbar
                theme={props.theme}
                formatState={formatState}
                pinned
                surfaceColor={color}
                onFormatAction={handleFormatAction}
                selectedFont={props.noteFont}
              />
            )}
            {!isTitleHidden && (
              <div
                className={`${classes.noteTitleWrapper} ${props.showFormatToolbar ? classes.noteTitleWrapperWithPinnedFormatToolbar : ""}`}
                style={noteTitleWrapperStyle}
              >
                <input
                  key={props.theme}
                  className={classes.noteTitleInput}
                  style={{
                    fontFamily: titleFontFamily,
                    fontSize: props.titleFontSize,
                    lineHeight: `${props.titleFontSize + 5}px`,
                    color: appColors.NOTE_TEXT,
                    caretColor: appColors.NOTE_TEXT,
                    WebkitTextFillColor: note.title ? appColors.NOTE_TEXT : appColors.NOTE_PLACEHOLDER_TEXT
                  }}
                  value={note.title ?? ""}
                  placeholder={t("title")}
                  onChange={handleTitleChange}
                />
                <div
                  className={`${classes.noteTitleUnderline} ${props.showFormatToolbar ? classes.noteTitleUnderlineWithPinnedFormatToolbar : ""}`}
                  style={{ backgroundColor: appColors.NOTE_TITLE_UNDERLINE }}
                />
              </div>
            )}
            <div className={classes.noteContent}>
              {!props.showFormatToolbar && props.richTextEditorEnabled && props.showFloatingFormatToolbar !== false && (
                <FloatingNoteFormatToolbar
                  theme={props.theme}
                  formatState={formatState}
                  surfaceColor={color}
                  onFormatAction={handleFormatAction}
                />
              )}
              {props.richTextEditorEnabled ? (
                <NoteRichTextEditor
                  theme={props.theme}
                  fontFamily={noteFontFamily}
                  fontSize={props.contentFontSize}
                  contentTopInset={props.showFormatToolbar ? 16 : undefined}
                  placeholder={t("typeHere")}
                  content={note.content}
                  richContent={note.richContent}
                  formatActionRequest={formatActionRequest}
                  onChange={({ content, richContent }) => handleNoteChange(content, richContent)}
                  onFormatStateChange={setFormatState}
                  onFormatActionRequestHandled={(requestId) => {
                    setFormatActionRequest((currentRequest) => (
                      currentRequest?.id === requestId ? null : currentRequest
                    ));
                  }}
                />
              ) : (
                <NoteTextarea
                  theme={props.theme}
                  fontFamily={noteFontFamily}
                  fontSize={props.contentFontSize}
                  placeholder={t("typeHere")}
                  content={note.content}
                  onChange={handlePlainTextNoteChange}
                />
              )}
            </div>
          </div>
          {props.showNoteFooters && (
            <div className={classes.noteFooter}>
              <Divider />
              <div className={classes.noteFooterUtilBar}>
                <NoteDateLabel className={classes.noteFooterUtilBarDate} text={noteFooterDateText} />
                {props.showWordCharacterCount && (
                  <Typography className={classes.noteFooterTextStats} variant="body2">
                    {noteFooterTextStats}
                  </Typography>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      {noteContextMenuPosition !== null && (
        <NoteContextMenu
          theme={props.theme}
          position={noteContextMenuPosition}
          selectedColor={note.bgcolor}
          isTitleHidden={isTitleHidden}
          isPinned={isPinned}
          isSelectionMode={props.isSelectionMode}
          isSelected={props.isSelected}
          isFolded={note.isFolded}
          onDeleteNote={handleContextMenuDeleteNote}
          onCloseWindow={handleContextMenuCloseWindow}
          onDuplicateNote={handleContextMenuDuplicateNote}
          onOpenNoteWindow={handleContextMenuOpenNoteWindow}
          onTogglePin={handleContextMenuTogglePin}
          onSelectNote={handleContextMenuSelectNote}
          onToggleFold={handleContextMenuToggleFold}
          onFormatAction={handleContextMenuFormatAction}
          formatState={formatState}
          showFormatActions={props.richTextEditorEnabled}
          onMoveNoteToBottom={handleContextMenuMoveNoteToBottom}
          onMoveNoteToTop={handleContextMenuMoveNoteToTop}
          onNoteColorChange={handleContextMenuNoteColorChange}
          onToggleTitleVisibility={handleContextMenuToggleTitleVisibility}
          showMoveActions={props.showMoveContextActions}
          showTitleVisibilityAction={props.showTitleVisibilityContextAction}
        />
      )}
    </Paper>
  );
}

function NoteDateLabel(props: NoteDateLabelProps) {
  const NOTE_FOOTER_MIN_FONT_SIZE = 10;
  
  const textRef = useRef<HTMLElement | null>(null);
  const [fontSize, setFontSize] = useState<number | undefined>();

  useLayoutEffect(() => {
    const element = textRef.current;

    if (!element) {
      return;
    }

    const measure = () => {
      const previousFontSize = element.style.fontSize;
      element.style.fontSize = "";

      const baseFontSize = parseFloat(window.getComputedStyle(element).fontSize);
      const nextFontSize = element.scrollWidth > element.clientWidth && element.clientWidth > 0
        ? Math.max(
            NOTE_FOOTER_MIN_FONT_SIZE,
            Math.floor((baseFontSize * element.clientWidth / element.scrollWidth) * 10) / 10
          )
        : undefined;

      element.style.fontSize = previousFontSize;
      setFontSize((currentFontSize) => currentFontSize === nextFontSize ? currentFontSize : nextFontSize);
    };

    measure();

    const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : undefined;
    resizeObserver?.observe(element);
    window.addEventListener("resize", measure);

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [props.text]);

  const style: CSSProperties | undefined = fontSize ? { fontSize } : undefined;

  return (
    <Typography
      className={props.className}
      ref={(element) => {
        textRef.current = element;
      }}
      style={style}
      variant="body2"
    >
      {props.text}
    </Typography>
  );
}

export default Note;
