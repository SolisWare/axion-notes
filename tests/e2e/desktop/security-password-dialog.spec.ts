/**
 * Copyright (c) 2026-2027 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 *
 * @author Michael Polowczuk
 */
import { expect, test } from "@playwright/test";
import { launchTestElectronApp, removeTestUserDataDir, TestElectronApp } from "../../utils/e2e/electronApp";
import { clickNativeMenuItem, openSettings } from "../../utils/e2e/electronMenu";

const lockPassword = "V7$kQ2!xLp9#Nz4";

test.describe("Security password dialog", () => {
  let desktopApp: TestElectronApp | undefined;
  let userDataDir: string | undefined;

  test.afterEach(async () => {
    await desktopApp?.close();
    desktopApp = undefined;

    if (userDataDir) {
      await removeTestUserDataDir(userDataDir);
      userDataDir = undefined;
    }
  });

  test("sets a lock password, locks notes, and unlocks them", async () => {
    desktopApp = await launchTestElectronApp();
    userDataDir = desktopApp.userDataDir;

    await desktopApp.page.getByRole("button", { name: "Get Started" }).click();
    await expect(desktopApp.page.getByText("You don't have any notes yet!")).toBeVisible();

    const settingsPage = await openSettings(desktopApp);
    await settingsPage.getByRole("button", { name: "Security" }).click();
    await expect(settingsPage.getByRole("heading", { name: "Security" })).toBeVisible();

    await settingsPage.locator('label:has(input[aria-labelledby="lock-screen-enabled-title"])').click();
    await expect(settingsPage.getByRole("dialog", { name: "Set lock password" })).toBeVisible();
    await settingsPage.getByLabel("New password").fill(lockPassword);
    await settingsPage.getByLabel("Confirm password").fill(lockPassword);
    await settingsPage.getByRole("button", { name: "Set password" }).click();

    await expect(settingsPage.getByRole("dialog", { name: "Set lock password" })).not.toBeVisible();
    await expect(settingsPage.getByRole("checkbox", { name: "Lock screen" })).toBeChecked();

    await clickNativeMenuItem(desktopApp, "lockNotes");

    await expect(desktopApp.page.getByRole("heading", { name: "Your notes are locked" })).toBeVisible();
    await expect.poll(() => settingsPage.isClosed()).toBe(true);
    await desktopApp.page.locator("#unlock-password").fill(lockPassword);
    await desktopApp.page.getByRole("button", { name: "Unlock notes" }).click();

    await expect(desktopApp.page.getByText("You don't have any notes yet!")).toBeVisible();
  });

  test("updates password strength feedback while configuring a lock password", async () => {
    desktopApp = await launchTestElectronApp();
    userDataDir = desktopApp.userDataDir;

    await desktopApp.page.getByRole("button", { name: "Get Started" }).click();

    const settingsPage = await openSettings(desktopApp);
    await settingsPage.getByRole("button", { name: "Security" }).click();
    await settingsPage.locator('label:has(input[aria-labelledby="lock-screen-enabled-title"])').click();
    await expect(settingsPage.getByRole("dialog", { name: "Set lock password" })).toBeVisible();

    const passwordStrength = settingsPage.getByRole("status");
    await expect(passwordStrength).toContainText("Enter a password to estimate its strength.");

    await settingsPage.getByLabel("New password").fill(lockPassword);

    await expect(passwordStrength).toContainText("Password strength");
    await expect(passwordStrength).toContainText("Estimated resistance:");
    await expect(passwordStrength).not.toContainText("Enter a password to estimate its strength.");
  });
});
