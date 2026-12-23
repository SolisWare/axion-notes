/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import type { BrowserWindow } from "electron";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { channels } from "../../../../electron/ipc/channels";
import { registerAppWindowIpc } from "../../../../electron/ipc/appWindowIpc";
import { NoteLayoutPreference } from "../../../../src/settings/NoteLayoutPreference";

const { applyMainWindowLayout, fromWebContents, handlers, restart } = vi.hoisted(() => ({
  applyMainWindowLayout: vi.fn(),
  fromWebContents: vi.fn(),
  handlers: new Map<string, (...args: unknown[]) => unknown>(),
  restart: vi.fn()
}));

vi.mock("electron", () => ({
  BrowserWindow: { fromWebContents },
  ipcMain: { on: vi.fn((channel: string, handler: (...args: unknown[]) => unknown) => handlers.set(channel, handler)) }
}));

vi.mock("../../../../electron/windows/mainWindowState", () => ({ applyMainWindowLayout }));

describe("app window IPC", () => {
  beforeEach(() => {
    applyMainWindowLayout.mockReset();
    fromWebContents.mockReset();
    handlers.clear();
    restart.mockReset();
  });

  it("forwards ordinary restarts and restored window preferences to the shutdown guard", async () => {
    registerAppWindowIpc({
      lockStateService: { getIsLocked: () => false },
      mainWindowStateFilePath: "main-window-state.json",
      restart
    } as never);

    await emit(channels.appWindow.restart);
    await emit(channels.appWindow.restart, { preserveMainWindowState: true });

    expect(restart).toHaveBeenNthCalledWith(1, undefined);
    expect(restart).toHaveBeenNthCalledWith(2, { preserveMainWindowState: true });
  });

  it("closes the requesting window without requiring an unlocked note vault", async () => {
    const window = { close: vi.fn() };
    fromWebContents.mockReturnValue(window);
    registerAppWindowIpc({
      lockStateService: { getIsLocked: vi.fn(() => true) },
      mainWindowStateFilePath: "main-window-state.json",
      restart
    } as never);

    await emit(channels.appWindow.close);

    expect(window.close).toHaveBeenCalledOnce();
  });

  it("updates the requesting window's always-on-top state and applies valid layouts", async () => {
    const window = { setAlwaysOnTop: vi.fn() };
    fromWebContents.mockReturnValue(window);
    registerAppWindowIpc({
      lockStateService: { getIsLocked: vi.fn(() => false) },
      mainWindowStateFilePath: "main-window-state.json",
      restart
    } as never);

    await emit(channels.appWindow.setAlwaysOnTop, true);
    await emit(channels.appWindow.setLayout, NoteLayoutPreference.LIST);
    await emit(channels.appWindow.setLayout, "invalid-layout");

    expect(window.setAlwaysOnTop).toHaveBeenCalledWith(true);
    expect(applyMainWindowLayout).toHaveBeenCalledWith(window, "main-window-state.json", NoteLayoutPreference.LIST);
    expect(applyMainWindowLayout).toHaveBeenCalledOnce();
  });

  it("does not perform protected window operations while the note vault is locked", async () => {
    const window = { setAlwaysOnTop: vi.fn() };
    fromWebContents.mockReturnValue(window);
    registerAppWindowIpc({
      lockStateService: { getIsLocked: vi.fn(() => true) },
      mainWindowStateFilePath: "main-window-state.json",
      restart
    } as never);

    await emit(channels.appWindow.restart);
    await emit(channels.appWindow.setAlwaysOnTop, true);
    await emit(channels.appWindow.setLayout, NoteLayoutPreference.GRID);

    expect(restart).not.toHaveBeenCalled();
    expect(window.setAlwaysOnTop).not.toHaveBeenCalled();
    expect(applyMainWindowLayout).not.toHaveBeenCalled();
  });
});

async function emit(channel: string, ...args: unknown[]): Promise<void> {
  const handler = handlers.get(channel);

  if (!handler) {
    throw new Error(`No IPC listener registered for ${channel}.`);
  }

  await handler({ sender: {} }, ...args);
}
