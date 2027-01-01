/**
 * Copyright (c) 2027 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import type { Locator } from "@playwright/test";

export async function selectAllEditorText(editor: Locator): Promise<void> {
  await editor.click();
  await editor.press("ControlOrMeta+A");
}
