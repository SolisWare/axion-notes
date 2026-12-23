/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import { channels } from "../ipc/channels";
import { EncryptionProgressEvent } from "../../src/types/EncryptionProgressEvent";
import { LockState } from "../../src/types/LockState";
import { UnlockResult } from "../../src/types/UnlockResult";
import { off, on, receive } from "./ipcHelpers";

export const securityApi = {

  hasPassword: async (): Promise<boolean> => {
    return receive<boolean>(channels.security.hasPassword);
  },

  getLockState: async (): Promise<LockState> => {
    return receive<LockState>(channels.security.getLockState);
  },

  getSecurityFolderLocation: async (): Promise<string> => {
    return receive<string>(channels.security.getSecurityFolderLocation);
  },

  lock: async (): Promise<boolean> => {
    return receive<boolean>(channels.security.lock);
  },

  unlock: async (password: string): Promise<UnlockResult> => {
    return receive<UnlockResult>(channels.security.unlock, password);
  },

  onLockStateChange: (callback: (lockState: LockState) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, lockState: LockState) => callback(lockState);
    on(channels.security.onLockStateChange, listener);
    return () => off(channels.security.onLockStateChange, listener);
  },

  onSecureLockProgress: (callback: (visible: boolean) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, visible: boolean) => callback(visible);
    on(channels.security.onSecureLockProgress, listener);
    return () => off(channels.security.onSecureLockProgress, listener);
  },

  onSecureLockComplete: (callback: () => void) => {
    const listener = () => callback();
    on(channels.security.onSecureLockComplete, listener);
    return () => off(channels.security.onSecureLockComplete, listener);
  },

  onEncryptionProgress: (callback: (progress: EncryptionProgressEvent) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: EncryptionProgressEvent) => callback(progress);
    on(channels.security.onEncryptionProgress, listener);
    return () => off(channels.security.onEncryptionProgress, listener);
  },

  setPassword: async (password: string): Promise<boolean> => {
    return receive<boolean>(channels.security.setPassword, password);
  },

  verifyPassword: async (password: string): Promise<boolean> => {
    return receive<boolean>(channels.security.verifyPassword, password);
  },

  changePassword: async (currentPassword: string, newPassword: string): Promise<boolean> => {
    return receive<boolean>(channels.security.changePassword, currentPassword, newPassword);
  },

  clearPassword: async (): Promise<boolean> => {
    return receive<boolean>(channels.security.clearPassword);
  },

  enableEncryption: async (password: string): Promise<boolean> => {
    return receive<boolean>(channels.security.enableEncryption, password);
  },

  disableEncryption: async (password: string): Promise<boolean> => {
    return receive<boolean>(channels.security.disableEncryption, password);
  }
};
