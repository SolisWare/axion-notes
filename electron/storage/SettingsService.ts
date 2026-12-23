/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import * as path from "node:path";
import { AppSettings } from "../../src/settings/AppSettings";
import { getSettings, replaceSettings, setSettings } from "./appSettingsStorage";

/**
 * Provides cached app settings access for the Electron main process.
 */
export class SettingsService {
  
  private settings: AppSettings | undefined;
  private pendingSettingsWrite: Promise<void> = Promise.resolve();

  public constructor(private readonly appSettingsFilePath: string) {
  }

  /**
   * Returns cached settings, loading them from disk when needed.
   */
  public async getSettings(): Promise<AppSettings | undefined> {
    if (!this.settings) {
      this.settings = await getSettings(this.appSettingsFilePath);
    }

    return this.settings;
  }

  /**
   * Returns settings currently held in memory without reading from disk.
   */
  public getCachedSettings(): AppSettings | undefined {
    return this.settings;
  }

  /**
   * Reloads settings from disk and replaces the in-memory cache.
   */
  public async refreshSettings(): Promise<AppSettings | undefined> {
    this.settings = await getSettings(this.appSettingsFilePath);
    return this.settings;
  }

  /**
   * Stores settings in memory and writes them to disk.
   *
   * @param settings Updated app settings.
   */
  public setSettings(settings: AppSettings): void {
    this.settings = settings;
    this.pendingSettingsWrite = this.pendingSettingsWrite.then(() => setSettings(this.appSettingsFilePath, settings));
  }

  /**
   * Replaces settings atomically and waits until the new settings are durable.
   */
  public async replaceSettings(settings: AppSettings): Promise<void> {
    await this.pendingSettingsWrite;
    await replaceSettings(this.appSettingsFilePath, settings);
    this.settings = settings;
  }

  /**
   * Waits for settings changes already accepted by this service to be saved.
   */
  public async waitForPendingSettingsWrite(): Promise<void> {
    await this.pendingSettingsWrite;
  }

  /**
   * Returns the settings folder path.
   */
  public getSettingsFolderLocation(): string {
    return path.dirname(this.appSettingsFilePath);
  }
}
