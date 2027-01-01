/**
 * Copyright (c) 2027 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { describe, expect, it } from "vitest";
import { NoteColorKey } from "../../../src/theme/NoteColors";
import { normalizeNoteDates } from "../../../src/utils/normalizeNoteDates";

const note = {
  id: "note-1",
  bgcolor: NoteColorKey.YELLOW,
  content: "Note content",
  createdOn: "2027-01-01T10:00:00.000Z",
  lastModifiedOn: "2027-01-01T11:00:00.000Z"
};

describe("normalizeNoteDates", () => {
  it("converts serialized timestamps without changing the source or pin history", () => {
    const source = Object.freeze({
      ...note,
      isPinned: true,
      pinnedOn: "2027-01-01T12:00:00.000Z",
      pinnedFromNoteIds: ["other", note.id]
    });

    expect(normalizeNoteDates(source)).toEqual({
      ...source,
      createdOn: new Date(source.createdOn),
      lastModifiedOn: new Date(source.lastModifiedOn),
      pinnedOn: new Date(source.pinnedOn)
    });
  });

  it("preserves existing dates and leaves a missing pin time undefined", () => {
    const createdOn = new Date(note.createdOn);
    const lastModifiedOn = new Date(note.lastModifiedOn);
    const result = normalizeNoteDates({ ...note, createdOn, lastModifiedOn });

    expect(result.createdOn).toBe(createdOn);
    expect(result.lastModifiedOn).toBe(lastModifiedOn);
    expect(result.pinnedOn).toBeUndefined();
  });
});
