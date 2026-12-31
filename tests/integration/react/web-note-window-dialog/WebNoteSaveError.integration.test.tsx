/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { storageApi } from "../../../../src/browser/storage/storageApi";
import WebNoteSaveError from "../../../../src/components/WebNoteSaveError";
import { NoteType } from "../../../../src/types/NoteType";
import { installDesktopApiMock } from "../../../utils/electron/createDesktopApiMock";

const note: NoteType = {
  id: "test-note", bgcolor: "yellow", title: "Test", content: "", createdOn: new Date(), lastModifiedOn: new Date()
};

function advanceTime(milliseconds: number) {
  act(() => {
    vi.advanceTimersByTime(milliseconds);
  });
}

function failSave() {
  vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
    throw new DOMException("Storage full", "QuotaExceededError");
  });
  act(() => storageApi.setNote(note));
}

describe("Web note save error", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    installDesktopApiMock({ storage: storageApi });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
    storageApi.deleteAllNotes();
  });

  it("protects the tab immediately and stays quiet if saving recovers within a second", () => {
    render(<WebNoteSaveError />);
    failSave();
    expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(false);
    advanceTime(999);
    expect(screen.queryByRole("alert")).toBeNull();
    act(() => storageApi.setNote(note));
    expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(true);
    advanceTime(1_000);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps the first failure's deadline across repeated edits and switching views", () => {
    const board = render(<WebNoteSaveError />);
    failSave();
    advanceTime(500);
    failSave();
    board.unmount();
    render(<WebNoteSaveError />);
    advanceTime(499);
    expect(screen.queryByRole("alert")).toBeNull();
    advanceTime(1);
    const alert = screen.getByRole("alert");
    failSave();
    expect(screen.getByRole("alert")).toBe(alert);
  });
});
