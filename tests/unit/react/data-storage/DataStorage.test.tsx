/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import DataStorage from "../../../../src/views/SettingsWindow/pages/DataStorage";
import { installDesktopApiMock } from "../../../utils/electron/createDesktopApiMock";

vi.mock("../../../../src/utils/UserAgent", () => ({
  UserAgent: {
    isElectron: true
  }
}));

const translations: Record<string, string> = {
  backupLocation: "Backup location",
  notesLocation: "Notes location",
  passwordEncryptionDataLocation: "Password encryption data location",
  settingsLocation: "Settings location",
  openDataFolder: "Open data folder",
  openDataFolderFailed: "Couldn't open the Axion Notes data folder."
};

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => translations[key] ?? key
  })
}));

describe("DataStorage", () => {
  it("displays the managed backup folder location", async () => {
    installDesktopApiMock({
      security: {
        getSecurityFolderLocation: vi.fn().mockResolvedValue("/private/security")
      },
      settings: {
        getSettingsFolderLocation: vi.fn().mockResolvedValue("/private/settings")
      },
      storage: {
        getBackupFolderLocation: vi.fn().mockResolvedValue("/private/backup"),
        getNotesFolderLocation: vi.fn().mockResolvedValue("/private/data")
      }
    });

    render(<DataStorage />);

    expect(await screen.findByText("/private/backup")).toBeInTheDocument();
    expect(screen.getByText("Backup location")).toBeInTheDocument();
  });

  it("opens the shared parent folder that contains the managed data locations", async () => {
    const desktopApi = installDesktopApiMock({
      storage: {
        openAppDataFolder: vi.fn().mockResolvedValue(true)
      }
    });

    render(<DataStorage />);

    fireEvent.click(screen.getByRole("button", { name: "Open data folder" }));

    await vi.waitFor(() => {
      expect(desktopApi.storage.openAppDataFolder).toHaveBeenCalledOnce();
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows an error when the managed data folder cannot be opened", async () => {
    installDesktopApiMock({
      storage: {
        openAppDataFolder: vi.fn().mockResolvedValue(false)
      }
    });

    render(<DataStorage />);

    fireEvent.click(screen.getByRole("button", { name: "Open data folder" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't open the Axion Notes data folder.");
  });
});
