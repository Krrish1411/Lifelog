/* ------------------------------------------------------------------ */
/* Unified LifeLog SQLite Database Layer (Desktop, Mobile, Web)       */
/* Handles row-level AES-GCM-256 E2EE, cross-platform persistence,     */
/* and portable .lifelog backup/restore operations.                   */
/* ------------------------------------------------------------------ */

import { Capacitor } from "@capacitor/core";
import type { State, Task, Note, Attachment, Habit, Project, Folder, Session, DayLog, Settings, Meta, SqliteAllData } from "../types";
import { DEFAULT_SETTINGS, STATE_VERSION } from "../types";
import { todayIso } from "../utils/core";
import { decryptText, encryptText, getDeviceKey } from "../utils/crypto";
import {
  getActiveVaultKey,
  isMasterPasswordEnabled,
  encryptData,
  decryptData,
  deriveMasterKey,
  generateSalt,
  saltToB64,
  b64ToSalt,
  createVerificationPayload,
  verifyMasterKey,
  cacheMasterKeyOnDevice,
  getCachedMasterKey,
  clearVaultLockFlag,
} from "../security/masterKey";
import {
  initWebDatabase,
  webSaveRow,
  webDeleteRow,
  webBatchSave,
  webReconcileTable,
  webWipeDatabase,
  webLoadAllData,
  webExportDatabase,
  webImportDatabase,
} from "./webSqlite";

const isElectron = typeof window !== "undefined" && !!window.electronAPI;

export async function initDb(): Promise<void> {
  if (isElectron && window.electronAPI) {
    await window.electronAPI.dbInit();
  } else {
    await initWebDatabase();
  }
}

async function saveRow(table: string, row: Record<string, unknown>): Promise<void> {
  if (isElectron && window.electronAPI) {
    await window.electronAPI.dbSaveRow(table, row);
  } else {
    webSaveRow(table, row);
  }
}

async function batchSave(table: string, rows: Record<string, unknown>[]): Promise<void> {
  if (!rows || rows.length === 0) return;
  if (isElectron && window.electronAPI) {
    await window.electronAPI.dbBatchSave(table, rows);
  } else {
    webBatchSave(table, rows);
  }
}

export async function reconcileDbTable(table: string, activeIds: string[], idCol: string = "id"): Promise<void> {
  if (isElectron && window.electronAPI) {
    await window.electronAPI.dbReconcile(table, activeIds, idCol);
  } else {
    webReconcileTable(table, activeIds, idCol);
  }
}

export async function deleteFromDb(table: string, id: string): Promise<void> {
  if (isElectron && window.electronAPI) {
    await window.electronAPI.dbDeleteRow(table, id);
  } else {
    webDeleteRow(table, id);
  }
}

export async function wipeAllDatabaseData(): Promise<void> {
  clearVaultLockFlag();
  if (isElectron && window.electronAPI) {
    await window.electronAPI.dbWipeAll();
  } else {
    webWipeDatabase();
  }
}

async function loadRawData(): Promise<SqliteAllData | null> {
  if (isElectron && window.electronAPI) {
    return await window.electronAPI.dbLoadAll();
  } else {
    return webLoadAllData();
  }
}

/**
 * Load and decrypt the entire application state from the SQLite database.
 */
export async function loadFullStateFromDb(): Promise<State | null> {
  await initDb();
  const raw = await loadRawData();
  if (!raw) return null;

  // Check if database has any records at all
  const hasRecords =
    raw.tasks.length > 0 ||
    raw.notes.length > 0 ||
    raw.habits.length > 0 ||
    raw.projects.length > 0 ||
    raw.folders.length > 0 ||
    raw.sessions.length > 0 ||
    raw.dayLogs.length > 0 ||
    raw.appSettings.length > 0;

  if (!hasRecords) {
    return null;
  }

  const key = await getActiveVaultKey(raw.meta);

  // Decrypt tasks
  const tasks: Task[] = [];
  for (const t of raw.tasks) {
    try {
      const decrypted = await decryptData<Task>(key, t.encrypted_payload);
      tasks.push({ ...decrypted, id: t.id });
    } catch (e) {
      console.warn(`Failed decrypting task ${t.id}:`, e);
    }
  }

  // Decrypt attachments indexed by note_id
  const attachmentsByNoteId: Record<string, Attachment[]> = {};
  if (raw.attachments && raw.attachments.length > 0) {
    for (const attRow of raw.attachments) {
      try {
        const decryptedAtt = await decryptData<Attachment>(key, attRow.encrypted_blob);
        if (!attachmentsByNoteId[attRow.note_id]) {
          attachmentsByNoteId[attRow.note_id] = [];
        }
        attachmentsByNoteId[attRow.note_id].push({ ...decryptedAtt, id: attRow.id });
      } catch (e) {
        console.warn(`Failed decrypting attachment ${attRow.id}:`, e);
      }
    }
  }

  // Decrypt notes & rehydrate binary attachments from attachments table (falling back to inline dataUrl for legacy rows)
  const notes: Note[] = [];
  for (const n of raw.notes) {
    try {
      const decrypted = await decryptData<Note>(key, n.encrypted_payload);
      const tableAtts = attachmentsByNoteId[n.id] || [];
      const tableAttMap = new Map(tableAtts.map((a) => [a.id, a]));
      const mergedAtts: Attachment[] =
        decrypted.attachments && decrypted.attachments.length > 0
          ? decrypted.attachments.map((meta) => tableAttMap.get(meta.id) ?? meta)
          : tableAtts;
      notes.push({ ...decrypted, id: n.id, attachments: mergedAtts });
    } catch (e) {
      console.warn(`Failed decrypting note ${n.id}:`, e);
    }
  }

  // Decrypt habits
  const habits: Habit[] = [];
  for (const h of raw.habits) {
    try {
      const decrypted = await decryptData<Habit>(key, h.encrypted_payload);
      habits.push({ ...decrypted, id: h.id });
    } catch (e) {
      console.warn(`Failed decrypting habit ${h.id}:`, e);
    }
  }

  // Decrypt projects
  const projects: Project[] = [];
  for (const p of raw.projects) {
    try {
      const decrypted = await decryptData<Project>(key, p.encrypted_payload);
      projects.push({ ...decrypted, id: p.id });
    } catch (e) {
      console.warn(`Failed decrypting project ${p.id}:`, e);
    }
  }

  // Decrypt folders
  const folders: Folder[] = [];
  for (const f of raw.folders) {
    try {
      const decrypted = await decryptData<Folder>(key, f.encrypted_payload);
      folders.push({ ...decrypted, id: f.id });
    } catch (e) {
      console.warn(`Failed decrypting folder ${f.id}:`, e);
    }
  }

  // Decrypt sessions
  const sessions: Session[] = [];
  for (const s of raw.sessions) {
    try {
      const decrypted = await decryptData<Session>(key, s.encrypted_payload);
      sessions.push({ ...decrypted, id: s.id });
    } catch (e) {
      console.warn(`Failed decrypting session ${s.id}:`, e);
    }
  }

  // Decrypt day_logs
  const dayLogs: Record<string, DayLog> = {};
  for (const dl of raw.dayLogs) {
    try {
      const decrypted = await decryptData<DayLog>(key, dl.encrypted_payload);
      dayLogs[dl.day_iso] = decrypted;
    } catch (e) {
      console.warn(`Failed decrypting dayLog ${dl.day_iso}:`, e);
    }
  }

  // Decrypt app settings
  let settings: Settings | null = null;
  let metaObj: Meta | null = null;
  let tagColors: Record<string, string> = {};

  for (const settingRow of raw.appSettings) {
    try {
      const decrypted = await decryptData<unknown>(key, settingRow.encrypted_payload);
      if (settingRow.id === "settings") {
        settings = decrypted as Settings;
      } else if (settingRow.id === "meta") {
        metaObj = decrypted as Meta;
      } else if (settingRow.id === "tagColors") {
        tagColors = decrypted as Record<string, string>;
      }
    } catch (e) {
      console.warn(`Failed decrypting appSetting ${settingRow.id}:`, e);
    }
  }

  // Safety guard: abort load if existing encrypted tables failed all decryptions
  if (
    (raw.tasks.length > 0 && tasks.length === 0) ||
    (raw.notes.length > 0 && notes.length === 0) ||
    (raw.habits.length > 0 && habits.length === 0) ||
    (raw.projects.length > 0 && projects.length === 0) ||
    (raw.folders.length > 0 && folders.length === 0) ||
    (raw.sessions.length > 0 && sessions.length === 0) ||
    (raw.dayLogs.length > 0 && Object.keys(dayLogs).length === 0) ||
    (raw.appSettings.length > 0 && !settings && !metaObj)
  ) {
    throw new Error("Decryption failed for existing vault rows — aborting load to prevent wipe");
  }

  return {
    version: STATE_VERSION,
    projects,
    tasks,
    habits,
    folders,
    notes,
    sessions,
    dayLogs,
    tagColors,
    settings: settings || DEFAULT_SETTINGS,
    meta: metaObj || { createdAt: Date.now(), lastGreetingDay: null },
  };
}

/**
 * Persist changed tables into SQLite with row-level encryption.
 * When `prevState` is provided, only dirty entity tables (whose reference changed) are encrypted and written.
 */
export async function saveFullStateToDb(state: State, prevState?: State | null): Promise<void> {
  await initDb();
  const key = await getActiveVaultKey();

  const dirtyTasks = !prevState || state.tasks !== prevState.tasks;
  const dirtyNotes = !prevState || state.notes !== prevState.notes;
  const dirtyHabits = !prevState || state.habits !== prevState.habits;
  const dirtyProjects = !prevState || state.projects !== prevState.projects;
  const dirtyFolders = !prevState || state.folders !== prevState.folders;
  const dirtySessions = !prevState || state.sessions !== prevState.sessions;
  const dirtyDayLogs = !prevState || state.dayLogs !== prevState.dayLogs;
  const dirtySettings = !prevState || state.settings !== prevState.settings;
  const dirtyMeta = !prevState || state.meta !== prevState.meta;
  const dirtyTagColors = !prevState || state.tagColors !== prevState.tagColors;

  // 1. Prepare tasks
  if (dirtyTasks) {
    const taskRows: Record<string, unknown>[] = [];
    for (const task of state.tasks) {
      const enc = await encryptData(key, task);
      taskRows.push({
        id: task.id,
        project_id: task.projectId || null,
        updated_at: task.createdAt || Date.now(),
        is_deleted: 0,
        encrypted_payload: enc,
      });
    }
    if (taskRows.length > 0) {
      await batchSave("tasks", taskRows);
    }
    await reconcileDbTable("tasks", state.tasks.map((t) => t.id));
  }

  // 2. Prepare notes & attachments (strip binary dataUrl from notes table so binaries live once in attachments table)
  if (dirtyNotes) {
    const noteRows: Record<string, unknown>[] = [];
    const attachmentRows: Record<string, unknown>[] = [];
    for (const note of state.notes) {
      const noteForRow: Note =
        note.attachments && note.attachments.length > 0
          ? {
              ...note,
              attachments: note.attachments.map((att) => ({ ...att, dataUrl: "" })),
            }
          : note;
      const enc = await encryptData(key, noteForRow);
      noteRows.push({
        id: note.id,
        folder_id: note.folderId || null,
        updated_at: note.updatedAt || Date.now(),
        is_deleted: 0,
        encrypted_payload: enc,
      });
      if (note.attachments && note.attachments.length > 0) {
        for (const att of note.attachments) {
          const encBlob = await encryptData(key, att);
          attachmentRows.push({
            id: att.id,
            note_id: note.id,
            mime_type: att.kind,
            byte_size: att.size,
            created_at: att.createdAt,
            encrypted_blob: encBlob,
          });
        }
      }
    }
    if (noteRows.length > 0) {
      await batchSave("notes", noteRows);
    }
    await reconcileDbTable("notes", state.notes.map((n) => n.id));

    if (attachmentRows.length > 0) {
      await batchSave("attachments", attachmentRows);
    }
    await reconcileDbTable("attachments", attachmentRows.map((a) => a.id as string));
  }

  // 3. Prepare habits
  if (dirtyHabits) {
    const habitRows: Record<string, unknown>[] = [];
    for (const habit of state.habits) {
      const enc = await encryptData(key, habit);
      habitRows.push({
        id: habit.id,
        updated_at: habit.createdAt || Date.now(),
        is_deleted: 0,
        encrypted_payload: enc,
      });
    }
    if (habitRows.length > 0) {
      await batchSave("habits", habitRows);
    }
    await reconcileDbTable("habits", state.habits.map((h) => h.id));
  }

  // 4. Prepare projects
  if (dirtyProjects) {
    const projectRows: Record<string, unknown>[] = [];
    for (const project of state.projects) {
      const enc = await encryptData(key, project);
      projectRows.push({
        id: project.id,
        updated_at: project.createdAt || Date.now(),
        is_deleted: 0,
        encrypted_payload: enc,
      });
    }
    if (projectRows.length > 0) {
      await batchSave("projects", projectRows);
    }
    await reconcileDbTable("projects", state.projects.map((p) => p.id));
  }

  // 5. Prepare folders
  if (dirtyFolders) {
    const folderRows: Record<string, unknown>[] = [];
    for (const folder of state.folders) {
      const enc = await encryptData(key, folder);
      folderRows.push({
        id: folder.id,
        updated_at: Date.now(),
        encrypted_payload: enc,
      });
    }
    if (folderRows.length > 0) {
      await batchSave("folders", folderRows);
    }
    await reconcileDbTable("folders", state.folders.map((f) => f.id));
  }

  // 6. Prepare sessions
  if (dirtySessions) {
    const sessionRows: Record<string, unknown>[] = [];
    for (const session of state.sessions) {
      const enc = await encryptData(key, session);
      sessionRows.push({
        id: session.id,
        started_at: session.startedAt,
        updated_at: session.endedAt || session.startedAt || Date.now(),
        encrypted_payload: enc,
      });
    }
    if (sessionRows.length > 0) {
      await batchSave("sessions", sessionRows);
    }
    await reconcileDbTable("sessions", state.sessions.map((s) => s.id));
  }

  // 7. Prepare day logs
  if (dirtyDayLogs) {
    const dayLogRows: Record<string, unknown>[] = [];
    const activeDayIsos: string[] = [];
    for (const [dayIso, dayLog] of Object.entries(state.dayLogs || {})) {
      activeDayIsos.push(dayIso);
      const enc = await encryptData(key, dayLog);
      dayLogRows.push({
        day_iso: dayIso,
        updated_at: dayLog.updatedAt || Date.now(),
        encrypted_payload: enc,
      });
    }
    if (dayLogRows.length > 0) {
      await batchSave("day_logs", dayLogRows);
    }
    await reconcileDbTable("day_logs", activeDayIsos, "day_iso");
  }

  // 8. Prepare app settings & meta
  const appSettingRows: Record<string, unknown>[] = [];
  if (dirtySettings) {
    appSettingRows.push({ id: "settings", encrypted_payload: await encryptData(key, state.settings) });
  }
  if (dirtyMeta) {
    appSettingRows.push({ id: "meta", encrypted_payload: await encryptData(key, state.meta) });
  }
  if (dirtyTagColors) {
    appSettingRows.push({ id: "tagColors", encrypted_payload: await encryptData(key, state.tagColors) });
  }
  if (appSettingRows.length > 0) {
    await batchSave("app_settings", appSettingRows);
  }
}

async function reencryptStateBlobs(
  state: State,
  oldKey: CryptoKey | null,
  newKey: CryptoKey
): Promise<State> {
  const notes = await Promise.all(
    state.notes.map(async (n) => {
      if (!n.blob || (n.blob.plain === undefined && (!n.blob.iv || !n.blob.d))) return n;
      const plain = await decryptText(oldKey, n.blob);
      if (plain === "(decryption failed)") return n;
      const blob = await encryptText(newKey, plain);
      return { ...n, blob };
    })
  );
  const tasks = await Promise.all(
    state.tasks.map(async (t) => {
      if (!t.privateNote) return t;
      const plain = await decryptText(oldKey, t.privateNote);
      if (plain === "(decryption failed)") return t;
      const privateNote = await encryptText(newKey, plain);
      return { ...t, privateNote };
    })
  );
  return { ...state, notes, tasks };
}

/**
 * Configure or change Master Password for the vault.
 * Re-encrypts the vault and note/task blobs with the new derived Master Key.
 */
export async function setVaultMasterPassword(password: string, currentState?: State): Promise<State | undefined> {
  await initDb();
  let oldKey: CryptoKey | null = null;
  try {
    oldKey = await getActiveVaultKey();
  } catch {
    oldKey = await getDeviceKey();
  }

  const salt = generateSalt();
  const newKey = await deriveMasterKey(password, salt);
  const verificationPayload = await createVerificationPayload(newKey);

  // Save auth metadata to SQLite meta table
  await saveRow("meta", { key: "kdf_salt", value: saltToB64(salt) });
  await saveRow("meta", { key: "kdf_iterations", value: "600000" });
  await saveRow("meta", { key: "key_verification", value: verificationPayload });
  await saveRow("meta", { key: "has_master_password", value: "true" });

  // Hold key strictly in RAM & set lock flag
  await cacheMasterKeyOnDevice(newKey);

  // Re-encrypt and persist current state with the new key if state is provided
  if (currentState) {
    const nextState = await reencryptStateBlobs(currentState, oldKey, newKey);
    await saveFullStateToDb(nextState);
    return nextState;
  }
  return undefined;
}

/**
 * Remove Master Password protection and return vault to device-key encryption.
 */
export async function disableVaultMasterPassword(currentState?: State): Promise<State | undefined> {
  await initDb();
  const oldKey = await getActiveVaultKey();
  const deviceKey = await getDeviceKey();
  if (!deviceKey) {
    throw new Error("Device key unavailable");
  }

  await saveRow("meta", { key: "has_master_password", value: "false" });
  clearVaultLockFlag();

  if (currentState) {
    const nextState = await reencryptStateBlobs(currentState, oldKey, deviceKey);
    await saveFullStateToDb(nextState);
    return nextState;
  }
  return undefined;
}

/**
 * Check if the current database is protected by a Master Password.
 */
export async function getVaultAuthInfo(): Promise<{
  hasMasterPassword: boolean;
  isUnlocked: boolean;
}> {
  await initDb();
  const raw = await loadRawData();
  const metaRows = raw?.meta ?? [];
  const hasMasterPw = await isMasterPasswordEnabled(metaRows);
  const cachedKey = await getCachedMasterKey();

  return {
    hasMasterPassword: hasMasterPw,
    isUnlocked: !hasMasterPw || !!cachedKey,
  };
}

/**
 * Unlock database using Master Password on a locked vault.
 */
export async function unlockVaultWithPassword(password: string): Promise<{ success: boolean; error?: string }> {
  await initDb();
  const raw = await loadRawData();
  const metaRows = raw?.meta ?? [];

  const saltRow = metaRows.find((r) => r.key === "kdf_salt");
  const verifyRow = metaRows.find((r) => r.key === "key_verification");

  if (!saltRow || !verifyRow) {
    return { success: false, error: "No Master Password configuration found in database." };
  }

  try {
    const salt = b64ToSalt(saltRow.value);
    const candidateKey = await deriveMasterKey(password, salt);
    const isValid = await verifyMasterKey(candidateKey, verifyRow.value);

    if (!isValid) {
      return { success: false, error: "Incorrect Master Password. Please try again." };
    }

    await cacheMasterKeyOnDevice(candidateKey);
    return { success: true };
  } catch (err) {
    return { success: false, error: String(err) };
  }
}

/**
 * Universal Backup Export (.lifelog)
 * Returns file path or triggers download.
 */
export async function exportVaultBackup(): Promise<{ success: boolean; path?: string; canceled?: boolean }> {
  if (isElectron && window.electronAPI) {
    const res = await window.electronAPI.dbExportBackup();
    return { success: !!res.success, path: res.path, canceled: res.canceled };
  }

  // Web & Native Android/iOS: Export SQLite WASM binary buffer as .lifelog file
  try {
    await initDb();
    const bytes = await webExportDatabase();
    const now = todayIso();
    const fileName = `lifelog_backup_${now}.lifelog`;

    if (Capacitor.isNativePlatform()) {
      const [{ Filesystem, Directory }, { Share }] = await Promise.all([
        import("@capacitor/filesystem"),
        import("@capacitor/share"),
      ]);
      let binary = "";
      const chunkSize = 0x8000;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
      }
      const base64 = btoa(binary);
      const written = await Filesystem.writeFile({
        path: fileName,
        data: base64,
        directory: Directory.Cache,
      });
      try {
        await Share.share({
          title: "LifeLog Vault Backup",
          text: "Encrypted LifeLog (.lifelog) vault backup",
          url: written.uri,
          dialogTitle: "Save or Share Vault Backup",
        });
      } catch (shareErr) {
        const msg = shareErr instanceof Error ? shareErr.message : String(shareErr);
        if (/cancel/i.test(msg)) {
          return { success: false, canceled: true };
        }
        throw shareErr;
      }
      return { success: true, path: fileName };
    }

    const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const blob = new Blob([arrayBuffer], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return { success: true, path: fileName };
  } catch (err) {
    console.error("Export backup error:", err);
    return { success: false };
  }
}

/**
 * Universal Backup Import (.lifelog)
 */
export async function importVaultBackupFromFile(fileOrData: File | Uint8Array): Promise<{ success: boolean; error?: string }> {
  if (isElectron && window.electronAPI) {
    // In electron, invoke dialog
    const res = await window.electronAPI.dbImportBackup();
    if (res.canceled) return { success: false, error: "Cancelled" };
    return { success: !!res.success, error: res.error };
  }

  // Web / Mobile
  try {
    let bytes: Uint8Array;
    if (fileOrData instanceof File) {
      const buffer = await fileOrData.arrayBuffer();
      bytes = new Uint8Array(buffer);
    } else {
      bytes = fileOrData;
    }
    await webImportDatabase(bytes);
    return { success: true };
  } catch (err) {
    return { success: false, error: String(err) };
  }
}
