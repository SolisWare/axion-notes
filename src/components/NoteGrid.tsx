/**
 * Copyright (c) 2023-2026 SolisWare and contributors.
 * 
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { Theme } from "@mui/material";
import { makeStyles } from "@mui/styles";
import { PointerEvent as ReactPointerEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import { closestCenter, DndContext, DragEndEvent, PointerSensor, PointerSensorOptions, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy } from "@dnd-kit/sortable";
import SortableNote from "./SortableNote";
import { NoteType } from "../types/NoteType";
import { NoteFontPreference } from "../settings/NoteFontPreference";
import { NoteFontSize } from "../settings/NoteFontSize";
import { getNoteSizeDefinition, NoteSizePreference } from "../settings/noteSizePreference";
import { SystemTheme } from "../theme/SystemTheme";
import { DateFormat } from "../utils/dt-formatter/DateFormat";
import { TimeFormat } from "../utils/dt-formatter/TimeFormat";

export type NoteGridProps = {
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

const NOTE_GRID_GAP = 25;
const NOTE_GRID_HORIZONTAL_PADDING = 60;
const NOTE_EDITABLE_SELECTOR = "input, textarea, [contenteditable]";

type NotePointerSensorOptions = PointerSensorOptions & {
  enabled?: boolean;
};

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return false;
  }

  return target.closest(NOTE_EDITABLE_SELECTOR) !== null;
}

class NotePointerSensor extends PointerSensor {
  static activators = [{
    eventName: "onPointerDown" as const,
    handler: ({ nativeEvent: event }: ReactPointerEvent, { enabled, onActivation }: NotePointerSensorOptions) => {
      if (enabled === false || !event.isPrimary || event.button !== 0 || isEditableTarget(event.target)) {
        return false;
      }

      onActivation?.({ event });
      return true;
    }
  }];
}

const useStyles = makeStyles((theme: Theme) => ({
  wrapper: {
    width: "100%",
    boxSizing: "border-box",
    padding: "30px 30px",
    display: "flex",
    justifyContent: "flex-start"
  },
  noteGrid: {
    display: "grid",
    gap: NOTE_GRID_GAP
  }
}));

function NoteGrid (props: NoteGridProps) {
  const classes = useStyles();

  const [columnCount, setColumnCount] = useState(1);

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  
  const sensors = useSensors(useSensor(NotePointerSensor, {
    activationConstraint: {
      distance: 8
    },
    enabled: props.dragAndDropSortingEnabled
  }));

  const noteSizeDefinition = getNoteSizeDefinition(props.noteSize);
  const noteGridStyle = {
    gridTemplateColumns: `repeat(${columnCount}, ${noteSizeDefinition.width}px)`
  };
  const noteIds = useMemo(() => props.notes.map((note) => note.id), [props.notes]);

  useLayoutEffect(() => {
    const wrapper = wrapperRef.current;

    if (!wrapper) {
      return;
    }

    function updateColumnCount() {
      const availableWidth = Math.max(0, wrapper!.getBoundingClientRect().width - NOTE_GRID_HORIZONTAL_PADDING);
      const maxColumnCount = Math.max(1, Math.floor((availableWidth + NOTE_GRID_GAP) / (noteSizeDefinition.width + NOTE_GRID_GAP)));

      setColumnCount(maxColumnCount);
    }

    updateColumnCount();

    window.addEventListener("resize", updateColumnCount);

    return () => window.removeEventListener("resize", updateColumnCount);
  }, [noteSizeDefinition.width]);
  
  function handleDragEnd(event: DragEndEvent) {
    if (props.dragAndDropSortingEnabled === false || !event.over || event.active.id === event.over.id) {
      return;
    }

    props.handleNoteReorder(String(event.active.id), String(event.over.id));
  }

  return (
    <div className={classes.wrapper} ref={wrapperRef}>
      <DndContext
        autoScroll={false}
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={noteIds} strategy={rectSortingStrategy}>
          <div className={classes.noteGrid} style={noteGridStyle}>
            {props.notes.map((note) => (
              <SortableNote
                key={note.id}
                note={note}
                theme={props.theme}
                dateFormat={props.dateFormat}
                timeFormat={props.timeFormat}
                noteFont={props.noteFont}
                titleFont={props.titleFont}
                contentFontSize={props.contentFontSize}
                titleFontSize={props.titleFontSize}
                richTextEditorEnabled={props.richTextEditorEnabled}
                noteSize={props.noteSize}
                showTitles={props.showTitles}
                showNoteFooters={props.showNoteFooters}
                showFloatingFormatToolbar={props.showFloatingFormatToolbar}
                dragAndDropSortingEnabled={props.dragAndDropSortingEnabled}
                handleNoteSave={props.handleNoteSave}
                handleDeleteNoteButton={props.handleDeleteNoteButton}
                handleDuplicateNote={props.handleDuplicateNote}
                handleOpenNoteWindow={props.handleOpenNoteWindow}
                handleMoveNoteToBottom={props.handleMoveNoteToBottom}
                handleMoveNoteToTop={props.handleMoveNoteToTop}
                handleToggleNotePin={props.handleToggleNotePin}
                isSelectionMode={props.isSelectionMode}
                isSelected={props.selectedNoteIds.has(note.id)}
                onEnterSelectionMode={props.onEnterSelectionMode}
                onSelectSelection={props.onSelectNoteSelection}
                onDeselectSelection={props.onDeselectNoteSelection}
                onToggleSelection={props.onToggleNoteSelection}
              />
              ))
            }
          </div>
        </SortableContext>
      </DndContext>
    </div>
  );
}

export default NoteGrid;
