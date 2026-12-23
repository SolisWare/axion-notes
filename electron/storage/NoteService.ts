/**
 * Copyright (c) 2026 SolisWare.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE.txt file in the project root directory for details.
 */
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { EncryptionProgressEvent, EncryptionProgressOperation, EncryptionProgressPhase } from "../../src/types/EncryptionProgressEvent";
import { NoteType } from "../../src/types/NoteType";
import { EncryptedNoteManifest } from "../../src/security/EncryptedNoteManifest";
import { EncryptedNoteRecord } from "../../src/security/EncryptedNoteRecord";
import { EncryptionRecord } from "../../src/security/EncryptionRecord";
import { Formatter } from "../../src/utils/dt-formatter/Formatter";
import { EncryptionKeyService } from "../security/EncryptionKeyService";
import { EncryptionService } from "../security/EncryptionService";

const NOTE_ORDER_FILE_NAME = "note-order.json";
const ENCRYPTED_NOTES_DIR_NAME = "notes";
const ENCRYPTED_NOTES_MANIFEST_FILE_NAME = "notes.manifest";
const ENCRYPTED_NOTE_FILE_EXTENSION = ".note";
const ENCRYPTED_NOTE_RECORD_VERSION = 1;
const ENCRYPTED_NOTE_MANIFEST_VERSION = 1;
const ENCRYPTION_STAGING_DIR_NAME = ".notes-encryption-staging";
const DECRYPTION_STAGING_DIR_NAME = ".notes-decryption-staging";
const NOTE_AAD_PREFIX = "Axion Notes note";
const MANIFEST_AAD = "Axion Notes notes manifest";
const PREPARING_PROGRESS = 5;
const PROCESSING_START_PROGRESS = 5;
const PROCESSING_END_PROGRESS = 80;
const VERIFYING_PROGRESS = 95;
const CLEANING_UP_PROGRESS = 100;

type PlaintextCacheStateListener = (hasPlaintextCache: boolean) => void;
type EncryptionProgressListener = (progress: EncryptionProgressEvent) => void;
type NoteProcessingProgressListener = (current: number, total: number) => void;
type StorageMigrationStateListener = (isMigrationInProgress: boolean) => void;
type RenamePath = (oldPath: string, newPath: string) => Promise<void>;

/**
 * Provides cached note access for the Electron main process.
 *
 * Notes are cached as plaintext in memory after unlock. When note encryption
 * is enabled, note content is written to opaque encrypted note files and the
 * note order / note-id-to-file mapping is stored in an encrypted manifest.
 */
export class NoteService {

  private notes: NoteType[] | undefined;
  private notesEncryptionEnabled = false;
  private encryptionRecord: EncryptionRecord | undefined;
  private encryptedManifest: EncryptedNoteManifest | undefined;
  private readonly pendingEncryptedWrites: Array<() => Promise<void>> = [];
  private encryptedWriteQueue: Promise<void> | undefined;
  private plaintextWriteQueue: Promise<void> = Promise.resolve();
  private masterKey: Uint8Array | undefined;
  private storageMigrationInProgress = false;
  private readonly plaintextCacheStateListeners = new Set<PlaintextCacheStateListener>();
  private readonly storageMigrationStateListeners = new Set<StorageMigrationStateListener>();

  public constructor(
    private readonly appDataDir: string,
    private readonly encryptionRecordPath: string,
    private readonly encryptionService: EncryptionService,
    private readonly encryptionKeyService: EncryptionKeyService,
    private readonly renamePath: RenamePath = fs.promises.rename
  ) {
  }

  /**
   * Applies whether note encryption should be active.
   */
  public applyEncryptionSetting(enabled: boolean): void {
    this.notesEncryptionEnabled = enabled;
    this.emitPlaintextCacheStateChange();
  }

  /**
   * Returns whether encrypted notes can currently be read.
   */
  public isEncryptionUnlocked(): boolean {
    return !this.notesEncryptionEnabled || Boolean(this.masterKey);
  }

  /**
   * Returns whether encrypted plaintext note/key material is currently cached.
   */
  public hasPlaintextCache(): boolean {
    return this.notesEncryptionEnabled && (this.notes !== undefined || this.masterKey !== undefined);
  }

  /**
   * Subscribes to changes in decrypted note/key material availability.
   *
   * @param listener Listener called with the latest plaintext cache state.
   * @returns Unsubscribe function.
   */
  public onPlaintextCacheStateChange(listener: PlaintextCacheStateListener): () => void {
    this.plaintextCacheStateListeners.add(listener);

    return () => {
      this.plaintextCacheStateListeners.delete(listener);
    };
  }

  /**
   * Returns whether an encryption/decryption storage migration is active.
   */
  public getIsStorageMigrationInProgress(): boolean {
    return this.storageMigrationInProgress;
  }

  /**
   * Subscribes to encryption/decryption storage migration state changes.
   *
   * @param listener Listener called when migration starts or finishes.
   * @returns Unsubscribe function.
   */
  public onStorageMigrationStateChange(listener: StorageMigrationStateListener): () => void {
    this.storageMigrationStateListeners.add(listener);

    return () => {
      this.storageMigrationStateListeners.delete(listener);
    };
  }

  /**
   * Clears plaintext notes and unlocked key material from memory.
   */
  public clearPlaintextCache(): void {
    this.notes = undefined;
    this.clearMasterKey();
    this.encryptedManifest = undefined;
    this.emitPlaintextCacheStateChange();
  }

  /**
   * Checks whether encryption metadata exists on disk.
   */
  public async hasEncryptionRecord(): Promise<boolean> {
    try {
      await fs.promises.access(this.encryptionRecordPath, fs.constants.F_OK);
      return true;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") {
        return false;
      }

      throw err;
    }
  }

  /**
   * Encrypts existing plaintext notes on disk and stores encryption metadata.
   */
  public async enableEncryption(password: string, onProgress?: EncryptionProgressListener): Promise<void> {
    this.setStorageMigrationInProgress(true);
    let masterKey: Uint8Array | undefined;
    let didComplete = false;

    try {
      const notes = await this.getNotes();
      const { record, masterKey: createdMasterKey } = await this.encryptionKeyService.createRecord(password);
      masterKey = createdMasterKey;
      const operation = EncryptionProgressOperation.ENCRYPT;

      this.emitEncryptionProgress(onProgress, operation, EncryptionProgressPhase.PREPARING, PREPARING_PROGRESS);
      await this.writeEncryptedLayoutToStaging(notes, masterKey, operation, onProgress);
      this.emitEncryptionProgress(onProgress, operation, EncryptionProgressPhase.VERIFYING, VERIFYING_PROGRESS);
      await this.verifyEncryptedStaging(notes, masterKey);
      this.emitEncryptionProgress(onProgress, operation, EncryptionProgressPhase.CLEANING_UP, CLEANING_UP_PROGRESS);
      await this.installEncryptedStaging();
      await this.verifyFinalEncryptedLayout(notes, masterKey);
      await this.writeEncryptionRecord(record);
      await this.removePlaintextLayout();
      await this.verifyFinalEncryptedLayout(notes, masterKey);

      this.notesEncryptionEnabled = true;
      this.encryptionRecord = record;
      this.masterKey = masterKey;
      this.encryptedManifest = await this.readEncryptedManifest(masterKey);
      this.notes = notes;
      didComplete = true;
      this.emitPlaintextCacheStateChange();
    } finally {
      if (!didComplete) {
        masterKey?.fill(0);
      }

      this.setStorageMigrationInProgress(false);
    }
  }

  /**
   * Unlocks encrypted notes and loads plaintext notes into memory.
   */
  public async unlockEncryption(password: string): Promise<void> {
    const record = await this.readEncryptionRecord();
    const masterKey = await this.encryptionKeyService.unlock(password, record);

    try {
      const notes = this.notes ?? await this.readEncryptedNotes(masterKey);

      this.notesEncryptionEnabled = true;
      this.encryptionRecord = record;
      this.masterKey = masterKey;
      this.notes = notes;
      this.emitPlaintextCacheStateChange();
    } catch (err) {
      masterKey.fill(0);
      this.encryptedManifest = undefined;
      throw err;
    }
  }

  /**
   * Verifies whether a password can unwrap the current encryption master key.
   */
  public async verifyEncryptionPassword(password: string): Promise<boolean> {
    try {
      const record = this.encryptionRecord ?? await this.readEncryptionRecord();
      await this.encryptionKeyService.unlock(password, record);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Decrypts notes back to plaintext disk files and removes encryption metadata.
   */
  public async disableEncryption(password: string, onProgress?: EncryptionProgressListener): Promise<NoteType[]> {
    const operation = EncryptionProgressOperation.DECRYPT;

    if (!this.masterKey) {
      await this.unlockEncryption(password);
    } else {
      const isPasswordValid = await this.verifyEncryptionPassword(password);

      if (!isPasswordValid) {
        throw new Error("Invalid encryption password.");
      }
    }

    await this.waitForPendingWrites();
    const notes = await this.getNotes();

    this.setStorageMigrationInProgress(true);

    try {
      this.emitEncryptionProgress(onProgress, operation, EncryptionProgressPhase.PREPARING, PREPARING_PROGRESS);
      await this.writePlaintextLayoutToStaging(notes, operation, onProgress);
      this.emitEncryptionProgress(onProgress, operation, EncryptionProgressPhase.VERIFYING, VERIFYING_PROGRESS);
      await this.verifyPlaintextStaging(notes);
      this.emitEncryptionProgress(onProgress, operation, EncryptionProgressPhase.CLEANING_UP, CLEANING_UP_PROGRESS);
      await this.installPlaintextStaging();
      await this.verifyFinalPlaintextLayout(notes);
      await this.removeEncryptedLayout();
      await this.removeEncryptionRecord();
      await this.verifyFinalPlaintextLayout(notes);

      this.notesEncryptionEnabled = false;
      this.encryptionRecord = undefined;
      this.encryptedManifest = undefined;
      this.clearMasterKey();
      this.notes = notes;
      this.emitPlaintextCacheStateChange();

      return notes;
    } finally {
      this.setStorageMigrationInProgress(false);
    }
  }

  /**
   * Rewraps the encryption master key with a new password.
   */
  public async changeEncryptionPassword(currentPassword: string, newPassword: string): Promise<void> {
    const record = this.encryptionRecord ?? await this.readEncryptionRecord();
    const nextRecord = await this.encryptionKeyService.changePassword(currentPassword, newPassword, record);

    this.encryptionRecord = nextRecord;
    await this.writeEncryptionRecord(nextRecord);
  }

  /**
   * Returns all notes, loading them from disk only when the cache is empty.
   */
  public async getNotes(): Promise<NoteType[]> {
    if (!this.notes) {
      if (this.notesEncryptionEnabled) {
        if (!this.masterKey) {
          return [];
        }

        this.notes = await this.readEncryptedNotes(this.masterKey);
        this.emitPlaintextCacheStateChange();
      } else {
        this.notes = await this.readPlaintextNotes();
      }
    }

    return [...this.notes];
  }

  /**
   * Returns plaintext notes for a backup without changing the live encryption
   * state. Encrypted notes require their encryption password when they are not
   * already unlocked in memory.
   */
  public async getNotesForBackup(password?: string): Promise<NoteType[]> {
    if (!this.notesEncryptionEnabled || this.masterKey) {
      return this.getNotes();
    }

    if (!password) {
      throw new Error("An encryption password is required for backup.");
    }

    const record = await this.readEncryptionRecord();
    const masterKey = await this.encryptionKeyService.unlock(password, record);

    try {
      return await this.readEncryptedNotes(masterKey);
    } finally {
      masterKey.fill(0);
      this.encryptedManifest = undefined;
    }
  }

  /**
   * Waits for accepted changes, retrying any previously failed encrypted writes
   * in order. Rejects if an encrypted write fails so the key stays available.
   */
  public async waitForPendingWrites(): Promise<void> {
    await this.plaintextWriteQueue;
    if (this.pendingEncryptedWrites.length) {
      await this.flushEncryptedWrites();
    }
  }

  /**
   * Replaces the complete note library after first writing and verifying a staged layout.
   * Encrypted libraries require their current password when they are locked.
   */
  public async replaceNotes(notes: NoteType[], password?: string, onProgress?: NoteProcessingProgressListener): Promise<void> {
    await this.waitForPendingWrites();

    if (!this.notesEncryptionEnabled) {
      await this.writePlaintextLayoutToStaging(notes, undefined, undefined, onProgress);
      await this.verifyPlaintextStaging(notes);
      await this.installPlaintextStaging();
      await this.verifyFinalPlaintextLayout(notes);
      this.notes = [...notes];
      return;
    }

    const isUnlocked = this.masterKey !== undefined;
    const masterKey = this.masterKey ?? await this.getRestoreMasterKey(password);

    try {
      await this.writeEncryptedLayoutToStaging(notes, masterKey, undefined, undefined, onProgress);
      await this.verifyEncryptedStaging(notes, masterKey);
      await this.installEncryptedStaging();
      await this.verifyFinalEncryptedLayout(notes, masterKey);
      this.notes = isUnlocked ? [...notes] : undefined;

      if (!isUnlocked) {
        this.encryptedManifest = undefined;
      }
    } finally {
      if (!isUnlocked) {
        masterKey.fill(0);
      }
    }
  }

  /**
   * Stores a note and updates the in-memory cache.
   */
  public setNote(note: NoteType): void {
    if (this.notesEncryptionEnabled) {
      this.enqueueEncryptedWrite(() => this.writeEncryptedNote(note));
    } else {
      this.enqueuePlaintextWrite(() => this.writePlaintextNote(note));
    }

    if (!this.notes) {
      return;
    }

    const existingNoteIndex = this.notes.findIndex((storedNote) => storedNote.id === note.id);

    if (existingNoteIndex === -1) {
      this.notes = [...this.notes, note];
      return;
    }

    this.notes = this.notes.map((storedNote, index) => (
      index === existingNoteIndex ? note : storedNote
    ));
  }

  /**
   * Stores note order and reorders the in-memory cache.
   */
  public setNoteOrder(noteIds: string[]): void {
    if (this.notesEncryptionEnabled) {
      this.enqueueEncryptedWrite(() => this.writeEncryptedNoteOrder(noteIds));
    } else {
      this.enqueuePlaintextWrite(() => this.writeNoteOrder(noteIds));
    }

    if (!this.notes) {
      return;
    }

    const noteOrderIndexes = new Map(noteIds.map((noteId, index) => [noteId, index]));

    this.notes = this.sortNotes(this.notes, noteOrderIndexes);
  }

  /**
   * Deletes a note and removes it from the in-memory cache.
   */
  public deleteNote(noteId: string): void {
    if (this.notesEncryptionEnabled) {
      this.enqueueEncryptedWrite(() => this.deleteEncryptedNote(noteId));
    } else {
      this.enqueuePlaintextWrite(() => this.deletePlaintextNote(noteId));
    }

    this.notes = this.notes?.filter((note) => note.id !== noteId);
  }

  /**
   * Deletes all notes and clears the in-memory cache.
   */
  public deleteAllNotes(): void {
    if (this.notesEncryptionEnabled) {
      this.enqueueEncryptedWrite(() => this.deleteAllEncryptedNotes());
    } else {
      this.enqueuePlaintextWrite(() => this.deleteAllPlaintextNotes());
    }

    this.notes = [];
    this.emitPlaintextCacheStateChange();
  }

  private emitPlaintextCacheStateChange(): void {
    const hasPlaintextCache = this.hasPlaintextCache();

    this.plaintextCacheStateListeners.forEach((listener) => listener(hasPlaintextCache));
  }

  private clearMasterKey(): void {
    this.masterKey?.fill(0);
    this.masterKey = undefined;
  }

  private setStorageMigrationInProgress(inProgress: boolean): void {
    if (this.storageMigrationInProgress === inProgress) {
      return;
    }

    this.storageMigrationInProgress = inProgress;
    this.storageMigrationStateListeners.forEach((listener) => listener(inProgress));
  }

  private emitEncryptionProgress(
    listener: EncryptionProgressListener | undefined,
    operation: EncryptionProgressOperation,
    phase: EncryptionProgressPhase,
    progress: number,
    current?: number,
    total?: number
  ): void {
    listener?.({
      operation,
      phase,
      current,
      total,
      progress
    });
  }

  private getProcessingProgress(current: number, total: number): number {
    if (total === 0) {
      return PROCESSING_END_PROGRESS;
    }

    return PROCESSING_START_PROGRESS + ((PROCESSING_END_PROGRESS - PROCESSING_START_PROGRESS) * (current / total));
  }

  private async readPlaintextNotes(baseDir = this.appDataDir): Promise<NoteType[]> {
    const files = await this.getPlaintextNoteFiles(baseDir);
    const noteOrderIndexes = new Map(this.readNoteOrder(baseDir).map((noteId, index) => [noteId, index]));
    const notes = await Promise.all(files.map((file) => this.readPlaintextNote(baseDir, file)));

    return this.sortNotes(notes.filter((note): note is NoteType => note !== null), noteOrderIndexes);
  }

  private async readEncryptedNotes(masterKey: Uint8Array, baseDir = this.appDataDir): Promise<NoteType[]> {
    if (await this.hasEncryptedManifest(baseDir)) {
      const manifest = await this.readEncryptedManifest(masterKey, baseDir);
      const notes = await Promise.all(Object.entries(manifest.files).map(([noteId, fileName]) => (
        this.readEncryptedManifestNote(baseDir, noteId, fileName, masterKey)
      )));

      if (baseDir === this.appDataDir) {
        this.encryptedManifest = manifest;
      }

      return this.sortNotes(notes.filter((note): note is NoteType => note !== null), new Map(manifest.noteOrder.map((noteId, index) => [noteId, index])));
    }

    if (await this.pathExists(this.getEncryptedNotesDirPath(baseDir))) {
      throw new Error("Encrypted notes manifest is missing.");
    }

    const notes = await this.readLegacyEncryptedNotes(masterKey, baseDir);

    if (baseDir === this.appDataDir && notes.length > 0) {
      await this.writeEncryptedLayoutToStaging(notes, masterKey);
      await this.verifyEncryptedStaging(notes, masterKey);
      await this.installEncryptedStaging();
      await this.removePlaintextLayout();
      this.encryptedManifest = await this.readEncryptedManifest(masterKey);
    }

    return notes;
  }

  private async readPlaintextNote(baseDir: string, file: string): Promise<NoteType | null> {
    try {
      const content = await fs.promises.readFile(path.join(baseDir, file), "utf-8");
      return this.hydrateNote(JSON.parse(content) as NoteType);
    } catch {
      console.warn(`Skipping corrupt note file: ${file}`);
      return null;
    }
  }

  private async readLegacyEncryptedNotes(masterKey: Uint8Array, baseDir: string): Promise<NoteType[]> {
    const files = await this.getPlaintextNoteFiles(baseDir);
    const noteOrderIndexes = new Map(this.readNoteOrder(baseDir).map((noteId, index) => [noteId, index]));
    const notes = await Promise.all(files.map((file) => this.readLegacyEncryptedNote(baseDir, file, masterKey)));

    return this.sortNotes(notes.filter((note): note is NoteType => note !== null), noteOrderIndexes);
  }

  private async readLegacyEncryptedNote(baseDir: string, file: string, masterKey: Uint8Array): Promise<NoteType> {
    try {
      const content = await fs.promises.readFile(path.join(baseDir, file), "utf-8");
      const record = this.migrateEncryptedNoteRecord(JSON.parse(content));
      const noteId = path.basename(file, ".json");
      const plaintext = this.encryptionService.decrypt(record, masterKey, this.getNoteAad(noteId));
      const serializedNote = new TextDecoder().decode(plaintext);

      return this.hydrateNote(JSON.parse(serializedNote) as NoteType);
    } catch (err) {
      throw new Error(`Could not read encrypted note file: ${file}`);
    }
  }

  private async readEncryptedManifestNote(
    baseDir: string,
    noteId: string,
    fileName: string,
    masterKey: Uint8Array
  ): Promise<NoteType> {
    try {
      const content = await fs.promises.readFile(path.join(this.getEncryptedNotesDirPath(baseDir), fileName), "utf-8");
      const record = this.migrateEncryptedNoteRecord(JSON.parse(content));
      const plaintext = this.encryptionService.decrypt(record, masterKey, this.getNoteAad(noteId));
      const serializedNote = new TextDecoder().decode(plaintext);

      return this.hydrateNote(JSON.parse(serializedNote) as NoteType);
    } catch (err) {
      throw new Error(`Could not read encrypted note file: ${fileName}`);
    }
  }

  private hydrateNote(note: NoteType): NoteType {
    return {
      ...note,
      createdOn: new Date(note.createdOn),
      lastModifiedOn: new Date(note.lastModifiedOn),
      pinnedOn: Formatter.toOptionalDate(note.pinnedOn)
    };
  }

  private enqueueEncryptedWrite(write: () => Promise<void>): void {
    this.pendingEncryptedWrites.push(write);
    if (!this.encryptedWriteQueue) {
      void this.flushEncryptedWrites().catch((err) => console.error(err));
    }
  }

  private flushEncryptedWrites(): Promise<void> {
    return this.encryptedWriteQueue ??= this.drainEncryptedWrites();
  }

  private async drainEncryptedWrites(): Promise<void> {
    try {
      while (this.pendingEncryptedWrites.length) {
        // Keep the failed operation and its successors in memory for retry.
        await this.pendingEncryptedWrites[0]();
        this.pendingEncryptedWrites.shift();
      }
    } finally {
      this.encryptedWriteQueue = undefined;
    }
  }

  private enqueuePlaintextWrite(write: () => Promise<void>): void {
    this.plaintextWriteQueue = this.plaintextWriteQueue.then(write).catch((err) => {
      console.error(err);
    });
  }

  private async writePlaintextNote(note: NoteType): Promise<void> {
    const noteOrder = this.readNoteOrder();

    if (!noteOrder.includes(note.id)) {
      await this.writeNoteOrder([...noteOrder, note.id]);
    }

    await this.writeFileAtomic(this.getPlaintextNoteFilePath(note.id), JSON.stringify(note));
  }

  private async deletePlaintextNote(noteId: string): Promise<void> {
    try {
      await fs.promises.unlink(this.getPlaintextNoteFilePath(noteId));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
        throw err;
      }
    }

    await this.writeNoteOrder(this.readNoteOrder().filter((storedNoteId) => storedNoteId !== noteId));
  }

  private async deleteAllPlaintextNotes(): Promise<void> {
    const files = await this.readDirectoryFiles(this.appDataDir);

    await Promise.all(files
      .filter((file) => file === NOTE_ORDER_FILE_NAME || file.endsWith(".json"))
      .map((file) => fs.promises.unlink(path.join(this.appDataDir, file))));
  }

  private async writeEncryptedNote(note: NoteType): Promise<void> {
    if (!this.masterKey) {
      throw new Error("Cannot write encrypted note before encryption has been unlocked.");
    }

    const manifest = await this.getOrCreateEncryptedManifest(this.masterKey);
    const nextManifest = {
      ...manifest,
      noteOrder: manifest.noteOrder.includes(note.id)
        ? manifest.noteOrder
        : [...manifest.noteOrder, note.id],
      files: {
        ...manifest.files,
        [note.id]: manifest.files[note.id] ?? await this.createEncryptedNoteFileName()
      }
    };

    await fs.promises.mkdir(this.getEncryptedNotesDirPath(), { recursive: true });
    await this.writeFileAtomic(
      path.join(this.getEncryptedNotesDirPath(), nextManifest.files[note.id]),
      JSON.stringify(this.encryptNote(note))
    );
    // Reuse the same encrypted file if publishing its manifest needs a retry.
    this.encryptedManifest = nextManifest;
    await this.writeEncryptedManifest(nextManifest, this.masterKey);
  }

  private async writeEncryptedNoteOrder(noteIds: string[]): Promise<void> {
    if (!this.masterKey) {
      throw new Error("Cannot write encrypted note order before encryption has been unlocked.");
    }

    const manifest = await this.getOrCreateEncryptedManifest(this.masterKey);
    const nextManifest = {
      ...manifest,
      noteOrder: noteIds
    };

    await this.writeEncryptedManifest(nextManifest, this.masterKey);
    this.encryptedManifest = nextManifest;
  }

  private async deleteEncryptedNote(noteId: string): Promise<void> {
    if (!this.masterKey) {
      throw new Error("Cannot delete encrypted note before encryption has been unlocked.");
    }

    const manifest = await this.getOrCreateEncryptedManifest(this.masterKey);
    const fileName = manifest.files[noteId];
    const { [noteId]: _deletedFile, ...files } = manifest.files;
    const nextManifest = {
      ...manifest,
      noteOrder: manifest.noteOrder.filter((storedNoteId) => storedNoteId !== noteId),
      files
    };

    if (fileName) {
      await this.removePathIfExists(path.join(this.getEncryptedNotesDirPath(), fileName));
    }

    await this.writeEncryptedManifest(nextManifest, this.masterKey);
    this.encryptedManifest = nextManifest;
  }

  private async deleteAllEncryptedNotes(): Promise<void> {
    if (!this.masterKey) {
      throw new Error("Cannot delete encrypted notes before encryption has been unlocked.");
    }

    await this.removePathIfExists(this.getEncryptedNotesDirPath());
    await fs.promises.mkdir(this.getEncryptedNotesDirPath(), { recursive: true });
    this.encryptedManifest = this.createEncryptedManifest([]);
    await this.writeEncryptedManifest(this.encryptedManifest, this.masterKey);
  }

  private async writeEncryptedLayoutToStaging(
    notes: NoteType[],
    masterKey: Uint8Array,
    progressOperation?: EncryptionProgressOperation,
    onProgress?: EncryptionProgressListener,
    onNotesProgress?: NoteProcessingProgressListener
  ): Promise<void> {
    const stagingDir = this.getEncryptionStagingDirPath();
    const stagingNotesDir = this.getEncryptedNotesDirPath(stagingDir);
    const manifest = this.createEncryptedManifest(notes);

    await this.removePathIfExists(stagingDir);
    await fs.promises.mkdir(stagingNotesDir, { recursive: true });

    this.emitProcessingProgress(progressOperation, onProgress, 0, notes.length);
    onNotesProgress?.(0, notes.length);

    for (const [index, note] of notes.entries()) {
      const fileName = manifest.files[note.id];
      const record = this.encryptNoteWithKey(note, masterKey);

      await this.writeFileAtomic(path.join(stagingNotesDir, fileName), JSON.stringify(record));
      this.emitProcessingProgress(progressOperation, onProgress, index + 1, notes.length);
      onNotesProgress?.(index + 1, notes.length);
    }

    await this.writeEncryptedManifest(manifest, masterKey, stagingDir);
  }

  private async writePlaintextLayoutToStaging(
    notes: NoteType[],
    progressOperation?: EncryptionProgressOperation,
    onProgress?: EncryptionProgressListener,
    onNotesProgress?: NoteProcessingProgressListener
  ): Promise<void> {
    const stagingDir = this.getDecryptionStagingDirPath();

    await this.removePathIfExists(stagingDir);
    await fs.promises.mkdir(stagingDir, { recursive: true });
    await this.writeNoteOrder(notes.map((note) => note.id), stagingDir);
    this.emitProcessingProgress(progressOperation, onProgress, 0, notes.length);
    onNotesProgress?.(0, notes.length);

    for (const [index, note] of notes.entries()) {
      await this.writeFileAtomic(path.join(stagingDir, `${note.id}.json`), JSON.stringify(note));
      this.emitProcessingProgress(progressOperation, onProgress, index + 1, notes.length);
      onNotesProgress?.(index + 1, notes.length);
    }
  }

  private emitProcessingProgress(
    progressOperation: EncryptionProgressOperation | undefined,
    onProgress: EncryptionProgressListener | undefined,
    current: number,
    total: number
  ): void {
    if (!progressOperation) {
      return;
    }

    this.emitEncryptionProgress(
      onProgress,
      progressOperation,
      EncryptionProgressPhase.PROCESSING_NOTES,
      this.getProcessingProgress(current, total),
      current,
      total
    );
  }

  private async verifyEncryptedStaging(notes: NoteType[], masterKey: Uint8Array): Promise<void> {
    const stagedNotes = await this.readEncryptedNotes(masterKey, this.getEncryptionStagingDirPath());

    if (!this.areNoteListsEqual(notes, stagedNotes)) {
      throw new Error("Encrypted note verification failed.");
    }
  }

  private async verifyFinalEncryptedLayout(notes: NoteType[], masterKey: Uint8Array): Promise<void> {
    const finalNotes = await this.readEncryptedNotes(masterKey);

    if (!this.areNoteListsEqual(notes, finalNotes)) {
      throw new Error("Final encrypted note verification failed.");
    }
  }

  private async verifyPlaintextStaging(notes: NoteType[]): Promise<void> {
    const stagedNotes = await this.readPlaintextNotes(this.getDecryptionStagingDirPath());

    if (!this.areNoteListsEqual(notes, stagedNotes)) {
      throw new Error("Decrypted note verification failed.");
    }
  }

  private async verifyFinalPlaintextLayout(notes: NoteType[]): Promise<void> {
    const finalNotes = await this.readPlaintextNotes();

    if (!this.areNoteListsEqual(notes, finalNotes)) {
      throw new Error("Final decrypted note verification failed.");
    }
  }

  private async installEncryptedStaging(): Promise<void> {
    const stagingDir = this.getEncryptionStagingDirPath();

    await this.removeEncryptedLayout();

    try {
      await this.renamePath(this.getEncryptedNotesManifestPath(stagingDir), this.getEncryptedNotesManifestPath());
      await this.renamePath(this.getEncryptedNotesDirPath(stagingDir), this.getEncryptedNotesDirPath());
      await this.removePathIfExists(stagingDir);
    } catch (err) {
      await this.removeEncryptedLayout();
      throw err;
    }
  }

  private async installPlaintextStaging(): Promise<void> {
    const stagingDir = this.getDecryptionStagingDirPath();
    const files = await this.readDirectoryFiles(stagingDir);

    await this.removePlaintextLayout();

    try {
      for (const file of files) {
        await this.renamePath(path.join(stagingDir, file), path.join(this.appDataDir, file));
      }

      await this.removePathIfExists(stagingDir);
    } catch (err) {
      await this.removePlaintextLayout();
      throw err;
    }
  }

  private encryptNote(note: NoteType): EncryptedNoteRecord {
    if (!this.masterKey) {
      throw new Error("Cannot encrypt note before encryption has been unlocked.");
    }

    return this.encryptNoteWithKey(note, this.masterKey);
  }

  private encryptNoteWithKey(note: NoteType, masterKey: Uint8Array): EncryptedNoteRecord {
    const payload = this.encryptionService.encrypt(
      new TextEncoder().encode(JSON.stringify(note)),
      masterKey,
      this.getNoteAad(note.id)
    );

    return {
      version: ENCRYPTED_NOTE_RECORD_VERSION,
      ...payload
    };
  }

  private async getOrCreateEncryptedManifest(masterKey: Uint8Array): Promise<EncryptedNoteManifest> {
    if (this.encryptedManifest) {
      return this.encryptedManifest;
    }

    if (await this.hasEncryptedManifest()) {
      this.encryptedManifest = await this.readEncryptedManifest(masterKey);
      return this.encryptedManifest;
    }

    this.encryptedManifest = this.createEncryptedManifest([]);
    return this.encryptedManifest;
  }

  private createEncryptedManifest(notes: NoteType[]): EncryptedNoteManifest {
    const files: Record<string, string> = {};

    notes.forEach((note) => {
      files[note.id] = this.createEncryptedNoteFileNameSync();
    });

    return {
      version: ENCRYPTED_NOTE_MANIFEST_VERSION,
      noteOrder: notes.map((note) => note.id),
      files
    };
  }

  private async readEncryptedManifest(masterKey: Uint8Array, baseDir = this.appDataDir): Promise<EncryptedNoteManifest> {
    const content = await fs.promises.readFile(this.getEncryptedNotesManifestPath(baseDir), "utf-8");
    const record = this.migrateEncryptedNoteRecord(JSON.parse(content));
    const plaintext = this.encryptionService.decrypt(record, masterKey, new TextEncoder().encode(MANIFEST_AAD));
    const manifest = this.migrateEncryptedManifest(JSON.parse(new TextDecoder().decode(plaintext)));

    return manifest;
  }

  private async writeEncryptedManifest(manifest: EncryptedNoteManifest, masterKey: Uint8Array, baseDir = this.appDataDir): Promise<void> {
    await fs.promises.mkdir(baseDir, { recursive: true });
    const payload = this.encryptionService.encrypt(
      new TextEncoder().encode(JSON.stringify(manifest)),
      masterKey,
      new TextEncoder().encode(MANIFEST_AAD)
    );

    await this.writeFileAtomic(
      this.getEncryptedNotesManifestPath(baseDir),
      JSON.stringify({
        version: ENCRYPTED_NOTE_RECORD_VERSION,
        ...payload
      })
    );
  }

  private migrateEncryptedNoteRecord(value: unknown): EncryptedNoteRecord {
    this.assertEncryptedNoteRecordShape(value);

    if (value.version === ENCRYPTED_NOTE_RECORD_VERSION) {
      return value;
    }

    throw new Error(`Unsupported encrypted note record version: ${value.version}.`);
  }

  private migrateEncryptedManifest(value: unknown): EncryptedNoteManifest {
    this.assertEncryptedManifestShape(value);

    if (value.version === ENCRYPTED_NOTE_MANIFEST_VERSION) {
      const manifest = {
        version: value.version,
        noteOrder: value.noteOrder,
        files: value.files
      };

      this.assertEncryptedManifestIntegrity(manifest);
      return manifest;
    }

    throw new Error(`Unsupported encrypted note manifest version: ${value.version}.`);
  }

  private assertEncryptedNoteRecordShape(value: unknown): asserts value is EncryptedNoteRecord {
    if (!this.isObjectRecord(value)
      || typeof value.version !== "number"
      || typeof value.algorithm !== "string"
      || typeof value.iv !== "string"
      || typeof value.authTag !== "string"
      || typeof value.ciphertext !== "string"
    ) {
      throw new Error("Invalid encrypted note record.");
    }
  }

  private assertEncryptedManifestShape(value: unknown): asserts value is EncryptedNoteManifest {
    if (!this.isObjectRecord(value)
      || typeof value.version !== "number"
      || !Array.isArray(value.noteOrder)
      || !value.noteOrder.every((noteId): noteId is string => typeof noteId === "string")
      || !this.isEncryptedManifestFilesRecord(value.files)
    ) {
      throw new Error("Invalid encrypted note manifest.");
    }
  }

  private isEncryptedManifestFilesRecord(value: unknown): value is Record<string, string> {
    return this.isObjectRecord(value)
      && Object.entries(value).every(([noteId, fileName]) => typeof noteId === "string" && typeof fileName === "string");
  }

  private assertEncryptedManifestIntegrity(manifest: EncryptedNoteManifest): void {
    const noteIds = new Set(manifest.noteOrder);
    const fileNames = Object.values(manifest.files);

    if (
      noteIds.size !== manifest.noteOrder.length
      || Object.keys(manifest.files).length !== noteIds.size
      || Object.keys(manifest.files).some((noteId) => !noteIds.has(noteId))
      || fileNames.some((fileName) => path.basename(fileName) !== fileName || path.extname(fileName) !== ENCRYPTED_NOTE_FILE_EXTENSION)
      || new Set(fileNames).size !== fileNames.length
    ) {
      throw new Error("Invalid encrypted note manifest.");
    }
  }

  private isObjectRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  private async hasEncryptedManifest(baseDir = this.appDataDir): Promise<boolean> {
    try {
      await fs.promises.access(this.getEncryptedNotesManifestPath(baseDir), fs.constants.F_OK);
      return true;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") {
        return false;
      }

      throw err;
    }
  }

  private async pathExists(filePath: string): Promise<boolean> {
    try {
      await fs.promises.access(filePath, fs.constants.F_OK);
      return true;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") {
        return false;
      }

      throw err;
    }
  }

  private async getPlaintextNoteFiles(baseDir: string): Promise<string[]> {
    const files = await this.readDirectoryFiles(baseDir);

    return files.filter((file) => file !== NOTE_ORDER_FILE_NAME && file.endsWith(".json"));
  }

  private getPlaintextNoteFilePath(noteId: string): string {
    return path.join(this.appDataDir, `${noteId}.json`);
  }

  private getNoteOrderFilePath(baseDir = this.appDataDir): string {
    return path.join(baseDir, NOTE_ORDER_FILE_NAME);
  }

  private readNoteOrder(baseDir = this.appDataDir): string[] {
    try {
      const content = fs.readFileSync(this.getNoteOrderFilePath(baseDir), "utf-8");
      const noteIds = JSON.parse(content);

      return Array.isArray(noteIds) ? noteIds.filter((noteId): noteId is string => typeof noteId === "string") : [];
    } catch {
      return [];
    }
  }

  private async writeNoteOrder(noteIds: string[], baseDir = this.appDataDir): Promise<void> {
    await fs.promises.mkdir(baseDir, { recursive: true });
    await this.writeFileAtomic(this.getNoteOrderFilePath(baseDir), JSON.stringify(noteIds));
  }

  private sortNotes(notes: NoteType[], noteOrderIndexes: Map<string, number>): NoteType[] {
    return [...notes].sort((firstNote, secondNote) => {
      const firstNoteOrderIndex = noteOrderIndexes.get(firstNote.id);
      const secondNoteOrderIndex = noteOrderIndexes.get(secondNote.id);

      if (firstNoteOrderIndex !== undefined && secondNoteOrderIndex !== undefined) {
        return firstNoteOrderIndex - secondNoteOrderIndex;
      }

      if (firstNoteOrderIndex !== undefined) {
        return -1;
      }

      if (secondNoteOrderIndex !== undefined) {
        return 1;
      }

      return firstNote.createdOn.getTime() - secondNote.createdOn.getTime();
    });
  }

  private async readEncryptionRecord(): Promise<EncryptionRecord> {
    const content = await fs.promises.readFile(this.encryptionRecordPath, "utf-8");
    return JSON.parse(content) as EncryptionRecord;
  }

  private async getRestoreMasterKey(password: string | undefined): Promise<Uint8Array> {
    if (!password) {
      throw new Error("An encryption password is required for restore.");
    }

    return this.encryptionKeyService.unlock(password, await this.readEncryptionRecord());
  }

  private async writeEncryptionRecord(record: EncryptionRecord): Promise<void> {
    await fs.promises.mkdir(path.dirname(this.encryptionRecordPath), { recursive: true });
    await this.writeFileAtomic(this.encryptionRecordPath, JSON.stringify(record, null, 2));
  }

  private async removeEncryptionRecord(): Promise<void> {
    await this.removePathIfExists(this.encryptionRecordPath);
  }

  private async removePlaintextLayout(): Promise<void> {
    await this.removeLegacyJsonNoteFiles();
    await this.removePathIfExists(this.getNoteOrderFilePath());
  }

  private async removeLegacyJsonNoteFiles(): Promise<void> {
    const files = await this.getPlaintextNoteFiles(this.appDataDir);

    await Promise.all(files.map((file) => this.removePathIfExists(path.join(this.appDataDir, file))));
  }

  private async removeEncryptedLayout(): Promise<void> {
    await this.removePathIfExists(this.getEncryptedNotesManifestPath());
    await this.removePathIfExists(this.getEncryptedNotesDirPath());
  }

  private async removePathIfExists(filePath: string): Promise<void> {
    try {
      await fs.promises.rm(filePath, { force: true, recursive: true });
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
        throw err;
      }
    }
  }

  private async readDirectoryFiles(directory: string): Promise<string[]> {
    try {
      return await fs.promises.readdir(directory);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") {
        return [];
      }

      throw err;
    }
  }

  private async writeFileAtomic(filePath: string, content: string): Promise<void> {
    const directory = path.dirname(filePath);
    const temporaryFilePath = path.join(directory, `.${path.basename(filePath)}.${process.pid}.${Date.now()}.tmp`);
    let fileHandle: fs.promises.FileHandle | undefined;

    await fs.promises.mkdir(directory, { recursive: true });

    try {
      fileHandle = await fs.promises.open(temporaryFilePath, "w");
      await fileHandle.writeFile(content, "utf-8");
      await fileHandle.sync();
      await fileHandle.close();
      fileHandle = undefined;
      await this.renamePath(temporaryFilePath, filePath);
      await this.syncDirectory(directory);
    } catch (err) {
      if (fileHandle) {
        await fileHandle.close().catch((): undefined => undefined);
      }

      await this.removePathIfExists(temporaryFilePath);
      throw err;
    }
  }

  private async syncDirectory(directory: string): Promise<void> {
    let directoryHandle: fs.promises.FileHandle | undefined;

    try {
      directoryHandle = await fs.promises.open(directory, "r");
      await directoryHandle.sync();
    } catch {
      // Some filesystems do not allow syncing directories. The atomic rename
      // still protects against torn file contents in that case.
    } finally {
      await directoryHandle?.close().catch((): undefined => undefined);
    }
  }

  private getEncryptedNotesDirPath(baseDir = this.appDataDir): string {
    return path.join(baseDir, ENCRYPTED_NOTES_DIR_NAME);
  }

  private getEncryptedNotesManifestPath(baseDir = this.appDataDir): string {
    return path.join(baseDir, ENCRYPTED_NOTES_MANIFEST_FILE_NAME);
  }

  private getEncryptionStagingDirPath(): string {
    return path.join(this.appDataDir, ENCRYPTION_STAGING_DIR_NAME);
  }

  private getDecryptionStagingDirPath(): string {
    return path.join(this.appDataDir, DECRYPTION_STAGING_DIR_NAME);
  }

  private async createEncryptedNoteFileName(): Promise<string> {
    let fileName = this.createEncryptedNoteFileNameSync();

    while (await this.encryptedNoteFileExists(fileName)) {
      fileName = this.createEncryptedNoteFileNameSync();
    }

    return fileName;
  }

  private createEncryptedNoteFileNameSync(): string {
    return `${crypto.randomBytes(16).toString("hex")}${ENCRYPTED_NOTE_FILE_EXTENSION}`;
  }

  private async encryptedNoteFileExists(fileName: string): Promise<boolean> {
    try {
      await fs.promises.access(path.join(this.getEncryptedNotesDirPath(), fileName), fs.constants.F_OK);
      return true;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") {
        return false;
      }

      throw err;
    }
  }

  private areNoteListsEqual(expectedNotes: NoteType[], actualNotes: NoteType[]): boolean {
    return JSON.stringify(expectedNotes.map((note) => this.serializeNoteForComparison(note)))
      === JSON.stringify(actualNotes.map((note) => this.serializeNoteForComparison(note)));
  }

  private serializeNoteForComparison(note: NoteType): Record<string, unknown> {
    return {
      ...note,
      createdOn: new Date(note.createdOn).toISOString(),
      lastModifiedOn: new Date(note.lastModifiedOn).toISOString(),
      pinnedOn: note.pinnedOn ? new Date(note.pinnedOn).toISOString() : undefined
    };
  }

  private getNoteAad(noteId: string): Uint8Array {
    return new TextEncoder().encode(`${NOTE_AAD_PREFIX}:${noteId}`);
  }
}
