/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import SettingsWindow from "../../../../src/views/SettingsWindow/SettingsWindow";
import { defaultAppSettings } from "../../../../src/settings/defaultSettings";
import { SystemTheme } from "../../../../src/theme/SystemTheme";
import { UserAgent } from "../../../../src/utils/UserAgent";
import { installDesktopApiMock } from "../../../utils/electron/createDesktopApiMock";

const translations: Record<string, string> = {
  about: "About",
  appearance: "Appearance",
  backups: "Backups",
  dataStorage: "Data & storage",
  editor: "Editor",
  general: "General",
  info: "Info",
  license: "License",
  links: "Links",
  notesLocation: "Notes folder location",
  openDataFolder: "Open data folder",
  passwordEncryptionDataLocation: "Password and encryption data location",
  preferences: "Preferences",
  settingsLocation: "Settings folder location",
  shortcuts: "Shortcuts",
  storage: "Storage"
};

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    i18n: { language: "en" },
    t: (key: string) => translations[key] ?? key
  })
}));

describe("SettingsWindow Data & storage integration", () => {
  afterEach(() => {
    UserAgent.isElectron = false;
  });

  it("routes to Data & storage and opens the managed data folder through the desktop API", async () => {
    const user = userEvent.setup();
    UserAgent.isElectron = true;
    const desktopApi = installDesktopApiMock({
      storage: {
        getBackupFolderLocation: vi.fn().mockResolvedValue("/private/axion-notes/backup"),
        getNotesFolderLocation: vi.fn().mockResolvedValue("/private/axion-notes/data"),
        openAppDataFolder: vi.fn().mockResolvedValue(true)
      },
      security: {
        getSecurityFolderLocation: vi.fn().mockResolvedValue("/private/axion-notes/security")
      },
      settings: {
        getSettingsFolderLocation: vi.fn().mockResolvedValue("/private/axion-notes/settings")
      }
    });

    render(
      <SettingsWindow
        appSettings={defaultAppSettings}
        onAppSettingsChange={vi.fn()}
        theme={SystemTheme.LIGHT}
      />
    );

    await user.click(screen.getByRole("button", { name: "Data & storage" }));
    await user.click(screen.getByRole("button", { name: "Open data folder" }));

    expect(await screen.findByText("/private/axion-notes/backup")).toBeInTheDocument();
    expect(desktopApi.storage.openAppDataFolder).toHaveBeenCalledOnce();
  });
});
