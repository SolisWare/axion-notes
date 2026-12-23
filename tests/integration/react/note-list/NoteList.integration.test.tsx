/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import NoteList from "../../../../src/components/NoteList";
import { NoteFontPreference } from "../../../../src/settings/NoteFontPreference";
import { NoteSizePreference } from "../../../../src/settings/noteSizePreference";
import { NoteColorKey } from "../../../../src/theme/NoteColors";
import { SystemTheme } from "../../../../src/theme/SystemTheme";
import { NoteType } from "../../../../src/types/NoteType";
import { DateFormat } from "../../../../src/utils/dt-formatter/DateFormat";
import { TimeFormat } from "../../../../src/utils/dt-formatter/TimeFormat";
import { installDesktopApiMock } from "../../../utils/electron/createDesktopApiMock";

const translations: Record<string, string> = {
  deleteNote: "Delete note",
  duplicate: "Duplicate",
  foldNote: "Fold note",
  hideTitle: "Hide title",
  moveNoteToBottom: "Move to bottom",
  moveNoteToTop: "Move to top",
  noteColor: "Note color",
  openInNewWindow: "Open in new window",
  selectNote: "Select note",
  title: "Title",
  unfoldNote: "Unfold note"
};

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => translations[key] ?? key })
}));

describe("NoteList integration", () => {
  beforeEach(() => {
    installDesktopApiMock();
    Object.defineProperty(document, "elementFromPoint", {
      configurable: true,
      value: () => document.body
    });
  });

  it("connects folded-note context actions and unfolding to the rendered note", async () => {
    const user = userEvent.setup();
    const handleMoveNoteToBottom = vi.fn();
    render(<StatefulNoteList handleMoveNoteToBottom={handleMoveNoteToBottom} />);

    const foldedContent = screen.getByText("Folded integration content");
    fireEvent.contextMenu(foldedContent, { clientX: 100, clientY: 100 });
    await user.click(screen.getByRole("menuitem", { name: "Move to bottom" }));
    expect(handleMoveNoteToBottom).toHaveBeenCalledWith("folded-note");

    fireEvent.contextMenu(foldedContent, { clientX: 100, clientY: 100 });
    await user.click(screen.getByRole("menuitem", { name: "Unfold note" }));

    await waitFor(() => expect(screen.getByPlaceholderText("Title")).toHaveValue("Folded integration title"));
  });
});

function StatefulNoteList({ handleMoveNoteToBottom }: { handleMoveNoteToBottom: (noteId: string) => void }) {
  const [notes, setNotes] = useState<NoteType[]>([createFoldedNote()]);

  return (
    <NoteList
      contentFontSize={14}
      dateFormat={DateFormat.MonthDayYearSlash}
      dragAndDropSortingEnabled
      handleDeleteNoteButton={vi.fn()}
      handleDuplicateNote={vi.fn()}
      handleMoveNoteToBottom={handleMoveNoteToBottom}
      handleMoveNoteToTop={vi.fn()}
      handleNoteReorder={vi.fn()}
      handleNoteSave={(updatedNote) => setNotes((currentNotes) => currentNotes.map((note) => note.id === updatedNote.id ? updatedNote : note))}
      handleToggleNotePin={vi.fn()}
      isSelectionMode={false}
      noteFont={NoteFontPreference.SYSTEM}
      noteSize={NoteSizePreference.DEFAULT}
      notes={notes}
      onDeselectNoteSelection={vi.fn()}
      onEnterSelectionMode={vi.fn()}
      onSelectNoteSelection={vi.fn()}
      onToggleNoteSelection={vi.fn()}
      richTextEditorEnabled
      selectedNoteIds={new Set<string>()}
      showFloatingFormatToolbar={false}
      showNoteFooters={false}
      showTitles
      theme={SystemTheme.LIGHT}
      timeFormat={TimeFormat.Regular}
      titleFont={NoteFontPreference.SYSTEM}
      titleFontSize={16}
    />
  );
}

function createFoldedNote(): NoteType {
  return {
    bgcolor: NoteColorKey.YELLOW,
    content: "Folded integration content",
    createdOn: new Date("2026-12-01T12:00:00.000Z"),
    id: "folded-note",
    isFolded: true,
    lastModifiedOn: new Date("2026-12-01T12:00:00.000Z"),
    title: "Folded integration title"
  };
}
