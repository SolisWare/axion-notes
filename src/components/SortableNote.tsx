/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { CSS } from "@dnd-kit/utilities";
import { useSortable } from "@dnd-kit/sortable";
import Note from "./Note";
import { NoteType } from "../types/NoteType";
import { NoteFontPreference } from "../settings/NoteFontPreference";
import { NoteFontSize } from "../settings/NoteFontSize";
import { NoteSizePreference } from "../settings/noteSizePreference";
import { SystemTheme } from "../theme/SystemTheme";
import { DateFormat } from "../utils/dt-formatter/DateFormat";
import { TimeFormat } from "../utils/dt-formatter/TimeFormat";

type SortableNoteProps = {
  note: NoteType;
  theme: SystemTheme;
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
  handleToggleNotePin: (note: NoteType) => void;
  isSelectionMode?: boolean;
  isSelected?: boolean;
  onEnterSelectionMode?: () => void;
  onSelectSelection?: (noteId: string) => void;
  onDeselectSelection?: (noteId: string) => void;
  onToggleSelection?: (noteId: string) => void;
};

function SortableNote(props: SortableNoteProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: props.note.id, disabled: props.dragAndDropSortingEnabled === false });

  return (
    <div
      ref={setNodeRef}
      style={{
        opacity: isDragging ? 0.72 : 1,
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 1 : undefined
      }}
      {...attributes}
      {...listeners}
    >
      <Note
        theme={props.theme}
        note={props.note}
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
        showDragIndicator={props.dragAndDropSortingEnabled !== false}
        reserveDragIndicatorSpace
        handleNoteSave={props.handleNoteSave}
        handleDeleteNoteButton={props.handleDeleteNoteButton}
        handleDuplicateNote={props.handleDuplicateNote}
        handleOpenNoteWindow={props.handleOpenNoteWindow}
        handleMoveNoteToBottom={props.handleMoveNoteToBottom}
        handleMoveNoteToTop={props.handleMoveNoteToTop}
        handleToggleNotePin={props.handleToggleNotePin}
        isSelectionMode={props.isSelectionMode}
        isSelected={props.isSelected}
        onEnterSelectionMode={props.onEnterSelectionMode}
        onSelectSelection={props.onSelectSelection}
        onDeselectSelection={props.onDeselectSelection}
        onToggleSelection={props.onToggleSelection}
      />
    </div>
  );
}

export default SortableNote;
