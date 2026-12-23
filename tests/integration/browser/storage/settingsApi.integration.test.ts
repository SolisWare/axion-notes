/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { settingsApi } from "../../../../src/browser/storage/settingsApi";
import { appSettingsKey } from "../../../../src/browser/storage/appSettingsStorage";
import { defaultAppSettings } from "../../../../src/settings/defaultSettings";

afterEach(() => {
  localStorage.clear();
});

describe("browser settings API integration", () => {
  it("persists settings and forwards valid external storage changes", async () => {
    const savedSettings = { ...defaultAppSettings, language: "es" };
    const externallyUpdatedSettings = { ...savedSettings, language: "pl" };
    const listener = vi.fn();
    const unsubscribe = settingsApi.onSettingsChange(listener);

    settingsApi.setSettings(savedSettings);

    await expect(settingsApi.getSettings()).resolves.toEqual(savedSettings);
    expect(JSON.parse(localStorage.getItem(appSettingsKey) ?? "")).toEqual(savedSettings);

    window.dispatchEvent(new StorageEvent("storage", {
      key: appSettingsKey,
      newValue: JSON.stringify(externallyUpdatedSettings)
    }));

    expect(listener).toHaveBeenCalledWith(externallyUpdatedSettings);
    unsubscribe();
  });
});
