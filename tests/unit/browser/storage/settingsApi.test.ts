/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppSettings } from "../../../../src/settings/AppSettings";
import { defaultAppSettings } from "../../../../src/settings/defaultSettings";
import { settingsApi } from "../../../../src/browser/storage/settingsApi";

const { getSettings, setSettings, translate } = vi.hoisted(() => ({
  getSettings: vi.fn(),
  setSettings: vi.fn(),
  translate: vi.fn((key: string) => key)
}));

vi.mock("../../../../src/browser/storage/appSettingsStorage", () => ({
  appSettingsKey: "solisware.axion-notes.app-settings",
  getSettings,
  setSettings
}));
vi.mock("../../../../src/i18n/i18n", () => ({
  default: { t: translate }
}));

const appSettingsKey = "solisware.axion-notes.app-settings";

beforeEach(() => {
  getSettings.mockReset();
  setSettings.mockReset();
  translate.mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("browser settings API", () => {
  it("loads persisted settings and returns the localized browser storage location", async () => {
    getSettings.mockResolvedValue(defaultAppSettings);
    translate.mockReturnValue("Local storage");

    await expect(settingsApi.getSettings()).resolves.toEqual(defaultAppSettings);
    await expect(settingsApi.getSettingsFolderLocation()).resolves.toBe("Local storage");
    expect(translate).toHaveBeenCalledWith("localStorage");
  });

  it("returns undefined when settings storage cannot be read", async () => {
    const error = new Error("Storage unavailable");
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    getSettings.mockRejectedValue(error);

    await expect(settingsApi.getSettings()).resolves.toBeUndefined();
    expect(consoleError).toHaveBeenCalledWith("Failed to load browser app settings:", error);
  });

  it("saves settings and contains write failures", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    settingsApi.setSettings(defaultAppSettings);
    expect(setSettings).toHaveBeenCalledWith(defaultAppSettings);

    const error = new Error("Storage quota exceeded");
    setSettings.mockImplementation(() => {
      throw error;
    });
    settingsApi.setSettings(defaultAppSettings);

    expect(consoleError).toHaveBeenCalledWith("Failed to save browser app settings:", error);
  });

  it("forwards valid cross-tab settings changes and stops after unsubscribe", () => {
    const callback = vi.fn();
    const unsubscribe = settingsApi.onSettingsChange(callback);
    const updatedSettings = { ...defaultAppSettings, language: "es" } as AppSettings;

    window.dispatchEvent(new StorageEvent("storage", {
      key: "another-key",
      newValue: JSON.stringify(updatedSettings)
    }));
    window.dispatchEvent(new StorageEvent("storage", {
      key: appSettingsKey,
      newValue: JSON.stringify(updatedSettings)
    }));

    expect(callback).toHaveBeenCalledOnce();
    expect(callback).toHaveBeenCalledWith(updatedSettings);

    unsubscribe();
    window.dispatchEvent(new StorageEvent("storage", {
      key: appSettingsKey,
      newValue: JSON.stringify({ ...updatedSettings, language: "pl" })
    }));
    expect(callback).toHaveBeenCalledOnce();
  });

  it("ignores removed and malformed cross-tab settings values", () => {
    const callback = vi.fn();
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const unsubscribe = settingsApi.onSettingsChange(callback);

    window.dispatchEvent(new StorageEvent("storage", { key: appSettingsKey, newValue: null }));
    window.dispatchEvent(new StorageEvent("storage", { key: appSettingsKey, newValue: "not JSON" }));

    expect(callback).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalledWith("Failed to process browser app settings change:", expect.any(SyntaxError));
    unsubscribe();
  });
});
