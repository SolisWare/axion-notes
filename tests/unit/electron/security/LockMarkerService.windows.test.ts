/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LockMarkerService } from "../../../../electron/security/LockMarkerService";

const { execFile } = vi.hoisted(() => ({
  execFile: vi.fn()
}));

vi.mock("node:child_process", () => ({
  default: { execFile },
  execFile
}));
vi.mock("../../../../electron/utils/Platform", () => ({ isWindows: true }));

const temporaryDirectories: string[] = [];

beforeEach(() => {
  execFile.mockImplementation((_fileName: string, _arguments: string[], callback: (error: Error | null) => void) => {
    callback(null);
  });
});

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(temporaryDirectories.splice(0).map((directory) => fs.promises.rm(directory, { force: true, recursive: true })));
});

describe("LockMarkerService on Windows", () => {
  it("marks a newly written lock marker as hidden", async () => {
    const { lockMarkerPath, service } = await createService();

    await service.writeLockMarker();

    expect(execFile).toHaveBeenCalledWith("attrib", ["+h", lockMarkerPath], expect.any(Function));
  });

  it("retains the marker when Windows cannot mark it as hidden", async () => {
    const { lockMarkerPath, service } = await createService();
    const error = new Error("attrib failed");
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    execFile.mockImplementation((_fileName: string, _arguments: string[], callback: (error: Error | null) => void) => {
      callback(error);
    });

    await expect(service.writeLockMarker()).resolves.toBeUndefined();

    await expect(fs.promises.readFile(lockMarkerPath, "utf-8")).resolves.toContain('"lockConfigured": true');
    expect(consoleError).toHaveBeenCalledWith("Failed to hide lock marker on Windows:", error);
  });
});

async function createService(): Promise<{ lockMarkerPath: string; service: LockMarkerService }> {
  const directory = await fs.promises.mkdtemp(path.join(os.tmpdir(), "axion-notes-lock-marker-windows-"));
  temporaryDirectories.push(directory);
  const lockMarkerPath = path.join(directory, "security", ".lock");

  return {
    lockMarkerPath,
    service: new LockMarkerService(lockMarkerPath)
  };
}
