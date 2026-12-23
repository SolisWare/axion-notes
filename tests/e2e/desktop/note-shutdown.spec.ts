/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { expect, test } from "@playwright/test";
import { mkdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { NoteColorKey } from "../../../src/theme/NoteColors";
import { launchTestElectronApp, removeTestUserDataDir } from "../../utils/e2e/electronApp";

for (const action of ["quit", "restart"]) {
  test(`persists the last rapid edit on immediate ${action}`, async () => {
    let desktop = await launchTestElectronApp();
    const { userDataDir } = desktop;
    try {
      await desktop.page.getByRole("button", { name: "Get Started" }).click();
      // Playwright launches the replacement process itself with the same profile.
      await desktop.app.evaluate(({ app }) => { app.relaunch = () => undefined; });
      const closed = desktop.app.waitForEvent("close");
      await desktop.page.evaluate((action) => {
        window.addEventListener("beforeunload", () => {
          window.api.storage.setNote({
            id: "final-note",
            bgcolor: "yellow" as NoteColorKey,
            title: "Closing editor",
            content: "Saved during close",
            createdOn: new Date(),
            lastModifiedOn: new Date()
          });
        });
        for (let revision = 1; revision <= 20; revision++) {
          window.api.storage.setNote({
            id: "shutdown-note",
            bgcolor: "yellow" as NoteColorKey,
            title: "Shutdown test",
            content: `Revision ${revision}`,
            createdOn: new Date(),
            lastModifiedOn: new Date()
          });
        }
        if (action === "restart") {
          window.api.appWindow.restart();
        }
      }, action);
      if (action === "quit") {
        await desktop.app.evaluate(({ app }) => app.quit());
      }
      await closed;
      desktop = await launchTestElectronApp(userDataDir);
      await desktop.page.getByRole("button", { name: "Get Started" }).click();
      expect(await desktop.page.evaluate(() => window.api.storage.getNotes())).toMatchObject([
        { id: "shutdown-note", content: "Revision 20" },
        { id: "final-note", content: "Saved during close" }
      ]);
    } finally {
      await desktop.close();
      await removeTestUserDataDir(userDataDir);
    }
  });
}

for (const outcome of ["retry", "discard"] as const) {
  test(`keeps unsaved changes after canceling restart, then honors ${outcome} on quit`, async () => {
    const desktop = await launchTestElectronApp();
    const { app, page, userDataDir } = desktop;
    const destination = path.join(userDataDir, "data", "blocked-note.json");
    const log = path.join(userDataDir, "shutdown-prompts.txt");
    try {
      await page.getByRole("button", { name: "Get Started" }).click();
      await expect(page.getByText("You don't have any notes yet!")).toBeVisible();
      // An empty directory at the destination makes the atomic rename fail.
      await mkdir(destination, { recursive: true });
      await app.evaluate(({ app, dialog }, { destination, log, outcome }) => {
        const files = process.getBuiltinModule("fs")!;
        const responses = outcome === "retry" ? [1, 0] : [2, 0, 2, 1];
        app.relaunch = () => { files.appendFileSync(log, "relaunch\n"); };
        dialog.showMessageBoxSync = (first: Electron.BaseWindow | Electron.MessageBoxSyncOptions, second?: Electron.MessageBoxSyncOptions) => {
          const options = second ?? first as Electron.MessageBoxSyncOptions;
          files.appendFileSync(log, options.buttons?.join("|") + "\n");
          const response = responses.shift();
          if (outcome === "retry" && response === 0) {
            files.rmdirSync(destination);
          }
          return response ?? 1;
        };
      }, { destination, log, outcome });
      await page.evaluate(() => {
        window.api.storage.setNote({
          id: "blocked-note", bgcolor: "yellow" as NoteColorKey, title: "Test", content: "Unsaved edit",
          createdOn: new Date(), lastModifiedOn: new Date()
        });
        window.api.appWindow.restart();
      });
      const prompts = () => readFile(log, "utf8").catch(() => "");
      const canceled = outcome === "retry" ? "Retry|Cancel|Restart Anyway\n"
        : "Retry|Cancel|Restart Anyway\nCancel|Restart Anyway\n";
      await expect.poll(prompts).toBe(canceled);
      expect(await page.evaluate(() => window.api.storage.getNotes())).toMatchObject([{ content: "Unsaved edit" }]);
      expect((await stat(destination)).isDirectory()).toBe(true);

      const closed = app.waitForEvent("close");
      await app.evaluate(({ app }) => app.quit());
      await closed;
      const quit = "Retry|Cancel|Quit Anyway\n";
      if (outcome === "retry") {
        expect(await prompts()).toBe(canceled + quit);
        expect(JSON.parse(await readFile(destination, "utf8")).content).toBe("Unsaved edit");
      } else {
        expect(await prompts()).toBe(canceled + quit + "Cancel|Quit Anyway\n");
        expect((await stat(destination)).isDirectory()).toBe(true);
      }
    } finally {
      await desktop.close();
      await removeTestUserDataDir(userDataDir);
    }
  });
}

for (const action of ["quit", "restart", "last-window"] as const) {
  test(`shows blocking progress until a slow ${action} save finishes`, async () => {
    const desktop = await launchTestElectronApp();
    const { app, page, userDataDir } = desktop;
    try {
      await page.getByRole("button", { name: "Get Started" }).click();
      await expect(page.getByText("You don't have any notes yet!")).toBeVisible();
      // Hold one real atomic write in this isolated Electron process.
      await app.evaluate(({ app }) => {
        app.relaunch = () => undefined;
        const files = process.getBuiltinModule("fs")!.promises;
        const open = files.open;
        files.open = async (...args) => {
          if (String(args[0]).includes(".slow-note.json.")) {
            files.open = open;
            await new Promise<void>((resolve) => {
              (app as NodeJS.EventEmitter).once("release-test-write", () => resolve());
              setTimeout(resolve, 15000);
            });
          }
          return open(...args);
        };
      });
      const closed = app.waitForEvent("close");
      const fallback = action === "last-window" ? app.waitForEvent("window") : undefined;
      await page.evaluate((action) => {
        const save = () => window.api.storage.setNote({
          id: "slow-note", bgcolor: "yellow" as NoteColorKey, title: "Slow write", content: "Keep me",
          createdOn: new Date(), lastModifiedOn: new Date()
        });
        if (action === "last-window") {
          window.addEventListener("beforeunload", save);
          return;
        }
        save();
        if (action === "restart") {
          window.api.appWindow.restart();
        }
      }, action);
      if (action !== "restart") {
        await app.evaluate(({ app }) => app.quit());
      }
      const progressPage = fallback ? await fallback : page;
      const progress = progressPage.getByRole("dialog", { name: "Saving changes" });
      await expect(progress).toContainText(action === "restart" ? "before restarting" : "before closing");
      await expect(progress.getByRole("progressbar")).toBeVisible();
      await progressPage.keyboard.press("Escape");
      await progressPage.mouse.click(10, 10);
      await expect(progress).toBeVisible();
      await app.evaluate(({ app }) => app.emit("release-test-write"));
      await closed;
    } finally {
      await desktop.close();
      await removeTestUserDataDir(userDataDir);
    }
  });
}
