/**
 * Copyright (c) 2027 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { expect, Page } from "@playwright/test";

export async function clearWebStorage({ page }: { page: Page }): Promise<void> {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
}

export async function openNotesView(page: Page): Promise<void> {
  await page.goto("/welcome");
  await page.getByRole("button", { name: "Get Started" }).click();
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByText("You don't have any notes yet!")).toBeVisible();
}
