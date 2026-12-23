/**
 * Copyright (c) 2026 SolisWare.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerNoteShutdownGuard } from "../../../../electron/storage/NoteShutdownGuard";

const { app, windows, showErrorBox, suppress } = vi.hoisted(() => ({
  app: { on: vi.fn(), quit: vi.fn(), relaunch: vi.fn() },
  windows: vi.fn(),
  showErrorBox: vi.fn(),
  suppress: vi.fn()
}));

vi.mock("electron", () => ({ app, BrowserWindow: { getAllWindows: windows }, dialog: { showErrorBox } }));
vi.mock("../../../../electron/windows/mainWindowState", () => ({ suppressMainWindowStateSaveOnClose: suppress }));
vi.mock("../../../../electron/utils/electronI18n", () => ({ translate: (key: string) => key }));

function emit(name: string, defaultPrevented = false) {
  const preventDefault = vi.fn();
  const handler = app.on.mock.calls.find(([event]) => event === name)![1];
  handler({ defaultPrevented, preventDefault });
  return preventDefault;
}

function setup() {
  const notes = {
    hasPendingWrites: vi.fn(() => false),
    getIsStorageMigrationInProgress: vi.fn(() => false),
    waitForPendingWrites: vi.fn(async (): Promise<void> => undefined)
  };
  const settings = { waitForPendingSettingsWrite: vi.fn(async () => undefined) };
  const reopen = vi.fn();
  const restart = registerNoteShutdownGuard(notes as never, settings as never, reopen);
  return { notes, settings, restart, reopen };
}

describe("note shutdown guard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    windows.mockReturnValue([]);
  });
  afterEach(() => vi.restoreAllMocks());

  it("allows an idle quit without rescheduling it", () => {
    setup();
    expect(emit("before-quit")).not.toHaveBeenCalled();
    expect(emit("will-quit")).not.toHaveBeenCalled();
    expect(app.quit).not.toHaveBeenCalled();
    expect(app.relaunch).not.toHaveBeenCalled();
  });

  it.each(["before-quit", "will-quit"])("holds %s until writes finish and ignores duplicate requests", async (event) => {
    const { notes, restart } = setup();
    let finish!: () => void;
    notes.hasPendingWrites.mockReturnValue(true);
    notes.waitForPendingWrites.mockReturnValue(new Promise<void>((resolve) => { finish = resolve; }));
    expect(emit(event)).toHaveBeenCalledOnce();
    expect(emit("before-quit")).toHaveBeenCalledOnce();
    restart();
    expect(notes.waitForPendingWrites).toHaveBeenCalledOnce();
    expect(app.quit).not.toHaveBeenCalled();
    notes.hasPendingWrites.mockReturnValue(false);
    finish();
    await vi.waitFor(() => expect(app.quit).toHaveBeenCalledOnce());
    expect(emit("before-quit")).not.toHaveBeenCalled();
    expect(emit("will-quit")).not.toHaveBeenCalled();
    expect(app.relaunch).not.toHaveBeenCalled();
  });

  it("waits for settings, notes and final edits from closing windows before relaunching once", async () => {
    const { notes, settings, restart } = setup();
    windows.mockReturnValue([{}, {}]);
    restart({ preserveMainWindowState: true });
    restart();
    await vi.waitFor(() => expect(app.quit).toHaveBeenCalledOnce());
    expect(settings.waitForPendingSettingsWrite).toHaveBeenCalledBefore(notes.waitForPendingWrites);
    expect(notes.waitForPendingWrites).toHaveBeenCalledBefore(app.quit);
    expect(emit("before-quit")).not.toHaveBeenCalled();
    expect(suppress).toHaveBeenCalledTimes(2);
    notes.hasPendingWrites.mockReturnValueOnce(true);
    expect(emit("will-quit")).toHaveBeenCalledOnce();
    expect(app.relaunch).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(app.quit).toHaveBeenCalledTimes(2));
    expect(emit("will-quit")).not.toHaveBeenCalled();
    expect(app.relaunch).toHaveBeenCalledOnce();
  });

  it("cancels a failed restart, warns the user and restores access after the last window closed", async () => {
    const { notes, restart, reopen } = setup();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    notes.waitForPendingWrites.mockRejectedValueOnce(new Error("Disk full"));
    restart();
    await vi.waitFor(() => expect(showErrorBox).toHaveBeenCalledWith("quitSaveFailedTitle", "quitSaveFailed"));
    expect(reopen).toHaveBeenCalledOnce();
    expect(app.quit).not.toHaveBeenCalled();
    expect(emit("will-quit")).not.toHaveBeenCalled();
    expect(app.relaunch).not.toHaveBeenCalled();
    restart();
    await vi.waitFor(() => expect(app.quit).toHaveBeenCalledOnce());
    emit("will-quit");
    expect(app.relaunch).toHaveBeenCalledOnce();
  });

  it("respects the storage migration guard", () => {
    const { notes, restart } = setup();
    notes.getIsStorageMigrationInProgress.mockReturnValue(true);
    notes.hasPendingWrites.mockReturnValue(true);
    restart();
    emit("before-quit", true);
    expect(notes.waitForPendingWrites).not.toHaveBeenCalled();
    expect(app.quit).not.toHaveBeenCalled();
  });
});
