/**
 * Copyright (c) 2026 SolisWare.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { expect, test } from "@playwright/test";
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
            bgcolor: "yellow",
            title: "Closing editor",
            content: "Saved during close",
            createdOn: new Date(),
            lastModifiedOn: new Date()
          });
        });
        for (let revision = 1; revision <= 20; revision++) {
          window.api.storage.setNote({
            id: "shutdown-note",
            bgcolor: "yellow",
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
