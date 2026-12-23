/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { channels } from "../ipc/channels";
import { NoteLayoutPreference } from "../../src/settings/NoteLayoutPreference";
import { AppRestartOptions } from "../../src/types/AppRestartOptions";
import { off, on, send } from "./ipcHelpers";

export const appWindowApi = {
  onShutdownProgress: (callback: (action: "quit" | "restart" | null) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, action: "quit" | "restart" | null) => callback(action);
    on(channels.appWindow.onShutdownProgress, listener);
    return () => off(channels.appWindow.onShutdownProgress, listener);
  },
  close: () => {
    send(channels.appWindow.close);
  },
  readyToShow: () => {
    send(channels.appWindow.readyToShow);
  },
  restart: (options?: AppRestartOptions) => {
    send(channels.appWindow.restart, options);
  },
  setAlwaysOnTop: (enabled: boolean) => {
    send(channels.appWindow.setAlwaysOnTop, enabled);
  },
  setLayout: (layout: NoteLayoutPreference) => {
    send(channels.appWindow.setLayout, layout);
  }
};
