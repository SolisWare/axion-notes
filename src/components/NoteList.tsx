/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { CSSProperties, PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from "react";
import PushPinRoundedIcon from "@mui/icons-material/PushPinRounded";
import { closestCenter, DndContext, DragEndEvent, PointerSensor, PointerSensorOptions, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { useTranslation } from "react-i18next";
import { NoteType } from "../types/NoteType";
import { getNoteFontFamily, NoteFontPreference } from "../settings/NoteFontPreference";
import { NoteFontSize } from "../settings/NoteFontSize";
import { NoteSizePreference } from "../settings/noteSizePreference";
import { getAppColors } from "../theme/AppColors";
import { getNoteColor, NoteColorKey } from "../theme/NoteColors";
import { SystemTheme } from "../theme/SystemTheme";
import { DateFormat } from "../utils/dt-formatter/DateFormat";
import { TimeFormat } from "../utils/dt-formatter/TimeFormat";
import Note from "./Note";
import NoteContextMenu, { NoteContextMenuPosition } from "./NoteContextMenu";
import SortableNoteListItem from "./SortableNoteListItem";
import styles from "./NoteList.module.css";

type NoteListProps = {
  theme: SystemTheme;
  notes: NoteType[];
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
  showFloatingFormatToolbar: boolean;
  dragAndDropSortingEnabled: boolean;
  handleDeleteNoteButton: (noteId: string) => void;
  handleDuplicateNote: (note: NoteType) => void;
  handleOpenNoteWindow?: (noteId: string) => void;
  handleMoveNoteToBottom: (noteId: string) => void;
  handleMoveNoteToTop: (noteId: string) => void;
  handleNoteSave: (note: NoteType) => void;
  handleNoteReorder: (activeNoteId: string, overNoteId: string) => void;
  handleToggleNotePin: (note: NoteType) => void;
  isSelectionMode: boolean;
  selectedNoteIds: Set<string>;
  onEnterSelectionMode: () => void;
  onSelectNoteSelection: (noteId: string) => void;
  onDeselectNoteSelection: (noteId: string) => void;
  onToggleNoteSelection: (noteId: string) => void;
}

type FoldedNoteContent = {
  body: string;
  title?: string;
};

type DragIndicatorClick = {
  noteId: string;
  timeoutId: number;
};

const NOTE_EDITABLE_SELECTOR = "input, textarea, [contenteditable='true']";
const DRAG_INDICATOR_CLICK_DELAY = 220;

type NoteListPointerSensorOptions = PointerSensorOptions & {
  enabled?: boolean;
};

function isFocusedEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return false;
  }

  const editableTarget = target.closest(NOTE_EDITABLE_SELECTOR);

  if (!(editableTarget instanceof HTMLElement)) {
    return false;
  }

  const activeElement = editableTarget.ownerDocument.activeElement;

  return activeElement === editableTarget || editableTarget.contains(activeElement);
}

class NoteListPointerSensor extends PointerSensor {
  static activators = [{
    eventName: "onPointerDown" as const,
    handler: ({ nativeEvent: event }: ReactPointerEvent, { enabled, onActivation }: NoteListPointerSensorOptions) => {
      if (enabled === false || !event.isPrimary || event.button !== 0 || isFocusedEditableTarget(event.target)) {
        return false;
      }

      onActivation?.({ event });
      return true;
    }
  }];
}

function getFirstContentLine(note: NoteType): string {
  return note.content.split(/\r?\n/).find((line) => line.trim().length > 0)?.trim() ?? "";
}

function getFoldedNoteContent(note: NoteType, showTitles: boolean): FoldedNoteContent {
  const isTitleHidden = note.isTitleHidden ?? !showTitles;
  const title = note.title?.trim();
  const body = getFirstContentLine(note);

  if (!isTitleHidden && title) {
    return {
      title,
      body
    };
  }

  return { body };
}

function NoteList(props: NoteListProps) {
  const { t } = useTranslation();
  const foldedNoteIds = useRef<Set<string>>(new Set());
  const lastDragIndicatorClick = useRef<DragIndicatorClick | null>(null);
  const [initialDragIndicatorNoteId, setInitialDragIndicatorNoteId] = useState<string | null>(null);
  const [foldedNoteContextMenuPosition, setFoldedNoteContextMenuPosition] = useState<NoteContextMenuPosition | null>(null);
  const [contextMenuNote, setContextMenuNote] = useState<NoteType | null>(null);
  const sensors = useSensors(useSensor(NoteListPointerSensor, {
    activationConstraint: {
      distance: 8
    },
    enabled: props.dragAndDropSortingEnabled
  }));
  
  const appColors = getAppColors(props.theme);
  const noteFontFamily = getNoteFontFamily(props.noteFont);
  const titleFontFamily = getNoteFontFamily(props.titleFont);
  const noteListStyle = {
    "--note-list-text": appColors.NOTE_TEXT,
    "--note-list-background": appColors.ACCENT,
    "--note-list-selection-color": appColors.NOTE_SELECTION
  } as CSSProperties;
  const noteIds = useMemo(() => props.notes.map((note) => note.id), [props.notes]);

  function handleUnfoldNote(note: NoteType, showInitialDragIndicator = false) {
    foldedNoteIds.current.delete(note.id);
    setInitialDragIndicatorNoteId(showInitialDragIndicator ? note.id : null);

    props.handleNoteSave({
      ...note,
      isFolded: false
    });
  }

  function handleDragIndicatorClick(noteId: string, singleClickAction: () => void) {
    const previousClick = lastDragIndicatorClick.current;

    if (previousClick?.noteId === noteId) {
      window.clearTimeout(previousClick.timeoutId);
      lastDragIndicatorClick.current = null;
      props.handleOpenNoteWindow?.(noteId);
      return;
    }

    if (previousClick) {
      window.clearTimeout(previousClick.timeoutId);
    }

    const timeoutId = window.setTimeout(() => {
      lastDragIndicatorClick.current = null;
      singleClickAction();
    }, DRAG_INDICATOR_CLICK_DELAY);

    lastDragIndicatorClick.current = {
      noteId,
      timeoutId
    };
  }

  function handleFoldedNoteDragIndicatorRowClick(note: NoteType) {
    handleDragIndicatorClick(note.id, () => handleUnfoldNote(note, true));
  }

  function handleFoldedNoteDragIndicatorRowSelectionClick(event: React.MouseEvent, note: NoteType) {
    if (!(event.metaKey || event.ctrlKey)) {
      handleFoldedNoteDragIndicatorRowClick(note);
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    props.onToggleNoteSelection(note.id);
  }

  function handleFoldNote(note: NoteType) {
    foldedNoteIds.current.add(note.id);

    props.handleNoteSave({
      ...note,
      isFolded: true
    });
  }

  function handleExpandedNoteDragIndicatorRowClick(note: NoteType) {
    handleDragIndicatorClick(note.id, () => handleFoldNote(note));
  }

  function handleExpandedNoteSave(note: NoteType) {
    props.handleNoteSave({
      ...note,
      isFolded: foldedNoteIds.current.has(note.id) ? true : note.isFolded
    });
  }

  function handleDragEnd(event: DragEndEvent) {
    if (props.dragAndDropSortingEnabled === false || !event.over || event.active.id === event.over.id) {
      return;
    }

    props.handleNoteReorder(String(event.active.id), String(event.over.id));
  }

  function handleFoldedNoteContextMenu(event: React.MouseEvent, note: NoteType) {
    event.preventDefault();
    setContextMenuNote(note);
    setFoldedNoteContextMenuPosition({
      mouseX: event.clientX + 2,
      mouseY: event.clientY - 6
    });
  }

  function handleCloseFoldedNoteContextMenu() {
    setFoldedNoteContextMenuPosition(null);
    setContextMenuNote(null);
  }

  function handleContextMenuDuplicateNote() {
    if (!contextMenuNote) {
      return;
    }

    handleCloseFoldedNoteContextMenu();
    props.handleDuplicateNote(contextMenuNote);
  }

  const handleContextMenuOpenNoteWindow = props.handleOpenNoteWindow && contextMenuNote
    ? () => {
      handleCloseFoldedNoteContextMenu();
      props.handleNoteSave(contextMenuNote);
      props.handleOpenNoteWindow?.(contextMenuNote.id);
    }
    : undefined;

  function handleContextMenuMoveNoteToTop() {
    if (!contextMenuNote) {
      return;
    }

    handleCloseFoldedNoteContextMenu();
    props.handleMoveNoteToTop(contextMenuNote.id);
  }

  function handleContextMenuMoveNoteToBottom() {
    if (!contextMenuNote) {
      return;
    }

    handleCloseFoldedNoteContextMenu();
    props.handleMoveNoteToBottom(contextMenuNote.id);
  }

  function handleContextMenuDeleteNote() {
    if (!contextMenuNote) {
      return;
    }

    handleCloseFoldedNoteContextMenu();
    props.handleDeleteNoteButton(contextMenuNote.id);
  }

  function handleContextMenuNoteColorChange(colorKey: NoteColorKey) {
    if (!contextMenuNote) {
      return;
    }

    handleCloseFoldedNoteContextMenu();

    if (contextMenuNote.bgcolor === colorKey) {
      return;
    }

    props.handleNoteSave({
      ...contextMenuNote,
      bgcolor: colorKey
    });
  }

  function handleContextMenuToggleTitleVisibility() {
    if (!contextMenuNote) {
      return;
    }

    const isTitleHidden = contextMenuNote.isTitleHidden ?? !props.showTitles;

    handleCloseFoldedNoteContextMenu();
    props.handleNoteSave({
      ...contextMenuNote,
      isTitleHidden: !isTitleHidden
    });
  }

  function handleContextMenuTogglePin() {
    if (!contextMenuNote) {
      return;
    }

    handleCloseFoldedNoteContextMenu();
    props.handleToggleNotePin(contextMenuNote);
  }

  function handleContextMenuSelectNote() {
    const noteId = contextMenuNote?.id;

    handleCloseFoldedNoteContextMenu();

    if (!noteId) {
      return;
    }

    if (props.isSelectionMode && props.selectedNoteIds.has(noteId)) {
      props.onDeselectNoteSelection(noteId);
      return;
    }

    props.onSelectNoteSelection(noteId);
  }

  function handleContextMenuToggleFold() {
    if (!contextMenuNote) {
      return;
    }

    handleCloseFoldedNoteContextMenu();
    handleUnfoldNote(contextMenuNote);
  }

  useEffect(() => {
    if (foldedNoteContextMenuPosition === null) {
      return;
    }

    const handleDocumentPointerDown = () => handleCloseFoldedNoteContextMenu();
    const handleDocumentKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        handleCloseFoldedNoteContextMenu();
      }
    };

    document.addEventListener("pointerdown", handleDocumentPointerDown);
    document.addEventListener("keydown", handleDocumentKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handleDocumentPointerDown);
      document.removeEventListener("keydown", handleDocumentKeyDown);
    };
  }, [foldedNoteContextMenuPosition]);

  useEffect(() => {
    return () => {
      if (lastDragIndicatorClick.current) {
        window.clearTimeout(lastDragIndicatorClick.current.timeoutId);
      }
    };
  }, []);

  return (
    <div className={styles.wrapper} style={noteListStyle}>
      <DndContext
        autoScroll={false}
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={noteIds} strategy={verticalListSortingStrategy}>
          <div className={styles.list}>
            {props.notes.map((note) => {
              const isFolded = note.isFolded ?? true;
              const foldedNoteContent = getFoldedNoteContent(note, props.showTitles);

              if (isFolded) {
                const noteColor = getNoteColor(note.bgcolor, props.theme);

                return (
                  <SortableNoteListItem
                    id={note.id}
                    isFolded={isFolded}
                    disabled={props.dragAndDropSortingEnabled === false}
                    key={note.id}
                  >
                    <div
                      className={`${styles.listItem} ${props.isSelectionMode ? styles.listItemSelectionMode : ""}`}
                      onContextMenu={(event) => handleFoldedNoteContextMenu(event, note)}
                      style={{
                        "--note-bg-color": noteColor,
                        backgroundColor: noteColor
                      } as CSSProperties}
                    >
                      {props.isSelectionMode && (
                        <button
                          aria-label={props.selectedNoteIds.has(note.id) ? t("deselectNote") : t("selectNote")}
                          aria-pressed={props.selectedNoteIds.has(note.id)}
                          className={`${styles.selectionButton} ${props.selectedNoteIds.has(note.id) ? styles.selectionButtonSelected : ""}`}
                          style={{ color: appColors.NOTE_SELECTION }}
                          type="button"
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            props.onToggleNoteSelection(note.id);
                          }}
                          onPointerDown={(event) => event.stopPropagation()}
                        >
                          {props.selectedNoteIds.has(note.id) && <span className={styles.selectionCheck} aria-hidden="true" />}
                        </button>
                      )}
                      {note.isPinned && (
                        <button
                          aria-label={t("unpinNote")}
                          className={styles.pinnedFoldedNoteMarker}
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            props.handleToggleNotePin(note);
                          }}
                          onPointerDown={(event) => event.stopPropagation()}
                          title={t("unpinNote")}
                          type="button"
                        >
                          <PushPinRoundedIcon fontSize="small" />
                        </button>
                      )}
                      <div
                        aria-hidden="true"
                        className={styles.foldedNoteDragIndicatorRow}
                        onClick={props.dragAndDropSortingEnabled !== false
                          ? (event) => handleFoldedNoteDragIndicatorRowSelectionClick(event, note)
                          : undefined}
                        style={props.dragAndDropSortingEnabled === false ? { visibility: "hidden" } : undefined}
                      >
                        <div className={styles.foldedNoteDragIndicator} />
                      </div>
                      <div className={styles.listItemContent}>
                        {foldedNoteContent.title && (
                          <span className={styles.listItemTitle} style={{ fontFamily: titleFontFamily, fontSize: props.titleFontSize }}>
                            {foldedNoteContent.title}
                          </span>
                        )}
                        <span
                          className={foldedNoteContent.title ? styles.listItemBody : styles.listItemBodyPrimary}
                          style={{ fontFamily: noteFontFamily, fontSize: props.contentFontSize }}
                        >
                          {foldedNoteContent.body}
                        </span>
                      </div>
                      <button
                        aria-label={t("unfoldNote")}
                        className={styles.unfoldButton}
                        data-testid="note-list-unfold-button"
                        onClick={() => handleUnfoldNote(note)}
                        onPointerDown={(event) => event.stopPropagation()}
                        title={t("unfoldNote")}
                        type="button"
                      />
                    </div>
                  </SortableNoteListItem>
                );
              }

              return (
                <SortableNoteListItem
                  id={note.id}
                  isFolded={isFolded}
                  disabled={props.dragAndDropSortingEnabled === false}
                  key={note.id}
                >
                  <div
                    className={styles.expandedListItem}
                    style={{ "--note-bg-color": getNoteColor(note.bgcolor, props.theme) } as CSSProperties}
                  >
                    <Note
                      theme={props.theme}
                      note={note}
                      dateFormat={props.dateFormat}
                      timeFormat={props.timeFormat}
                      noteFont={props.noteFont}
                      titleFont={props.titleFont}
                      contentFontSize={props.contentFontSize}
                      titleFontSize={props.titleFontSize}
                      richTextEditorEnabled={props.richTextEditorEnabled}
                      noteSize={NoteSizePreference.WIDE}
                      showTitles={props.showTitles}
                      showNoteFooters={props.showNoteFooters}
                      showFloatingFormatToolbar={props.showFloatingFormatToolbar}
                      showDragIndicator={props.dragAndDropSortingEnabled !== false}
                      reserveDragIndicatorSpace
                      initiallyShowDragIndicator={initialDragIndicatorNoteId === note.id}
                      handleDeleteNoteButton={props.handleDeleteNoteButton}
                      handleDuplicateNote={props.handleDuplicateNote}
                      handleOpenNoteWindow={props.handleOpenNoteWindow}
                      handleMoveNoteToBottom={props.handleMoveNoteToBottom}
                      handleMoveNoteToTop={props.handleMoveNoteToTop}
                      handleToggleNotePin={props.handleToggleNotePin}
                      handleToggleNoteFold={handleExpandedNoteDragIndicatorRowClick}
                      handleNoteSave={handleExpandedNoteSave}
                      isSelectionMode={props.isSelectionMode}
                      isSelected={props.selectedNoteIds.has(note.id)}
                      onEnterSelectionMode={props.onEnterSelectionMode}
                      onSelectSelection={props.onSelectNoteSelection}
                      onDeselectSelection={props.onDeselectNoteSelection}
                      onToggleSelection={props.onToggleNoteSelection}
                      style={{
                        width: "100%",
                        maxWidth: "100%",
                        boxSizing: "border-box",
                        marginBottom: 0
                      }}
                    />
                    <button
                      aria-label={t("foldNote")}
                      className={styles.foldButton}
                      onClick={() => handleFoldNote(note)}
                      title={t("foldNote")}
                      type="button"
                    />
                  </div>
                </SortableNoteListItem>
              );
            })}
          </div>
        </SortableContext>
      </DndContext>
      {contextMenuNote && foldedNoteContextMenuPosition !== null && (
        <NoteContextMenu
          theme={props.theme}
          position={foldedNoteContextMenuPosition}
          selectedColor={contextMenuNote.bgcolor}
          isTitleHidden={contextMenuNote.isTitleHidden ?? !props.showTitles}
          isPinned={contextMenuNote.isPinned === true}
          isSelectionMode={props.isSelectionMode}
          isSelected={props.selectedNoteIds.has(contextMenuNote.id)}
          isFolded={true}
          onDeleteNote={handleContextMenuDeleteNote}
          onDuplicateNote={handleContextMenuDuplicateNote}
          onOpenNoteWindow={handleContextMenuOpenNoteWindow}
          onTogglePin={handleContextMenuTogglePin}
          onSelectNote={handleContextMenuSelectNote}
          onToggleFold={handleContextMenuToggleFold}
          onMoveNoteToBottom={handleContextMenuMoveNoteToBottom}
          onMoveNoteToTop={handleContextMenuMoveNoteToTop}
          onNoteColorChange={handleContextMenuNoteColorChange}
          onToggleTitleVisibility={handleContextMenuToggleTitleVisibility}
          showFormatActions={false}
        />
      )}
    </div>
  );
}

export default NoteList;
