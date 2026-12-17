/* ------------------------------------------------------------------ */
/* Master Password & End-to-End Encryption (E2EE) Security Layer      */
/*  - Master Encryption Key (MEK) derived via PBKDF2-HMAC-SHA256     */
/*  - 600,000 iterations for brute-force resistance                   */
/*  - AES-GCM-256 authenticated encryption                            */
/*  - Trusted-device local caching for instant daily startup           */
/* ------------------------------------------------------------------ */

import { getDeviceKey, hasCrypto } from "../utils/crypto";

const te = new TextEncoder();
const td = new TextDecoder();

const PBKDF2_ITERATIONS = 600000;
const CACHED_KEY_STORAGE = "lifelog.cached_vault_key.v1";
export const VAULT_LOCKED_STORAGE = "lifelog.vault.locked";
const VERIFICATION_TOKEN = "__LIFELOG_VERIFY_TOKEN_V1__";

export class VaultLockedError extends Error {
  constructor(message = "Vault is locked. Master password required.") {
    super(message);
    this.name = "VaultLockedError";
  }
}

function bufToB64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...Array.from(bytes.subarray(i, i + 0x8000)));
  }
  return btoa(bin);
}

function b64ToBytes(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export interface EncryptedPayload {
  iv: string;
  d: string;
}

export interface VaultAuthMeta {
  salt: string;
  iterations: number;
  verification: string; // JSON string of EncryptedPayload
}

let activeMasterKey: CryptoKey | null = null;

/** Generate a secure random 16-byte salt for PBKDF2 */
export function generateSalt(): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(16));
}

/** Convert salt Uint8Array to/from hex or base64 */
export function saltToB64(salt: Uint8Array): string {
  return bufToB64(salt.buffer as ArrayBuffer);
}

export function b64ToSalt(b64: string): Uint8Array<ArrayBuffer> {
  return b64ToBytes(b64);
}

/**
 * Derive AES-GCM-256 Master Encryption Key from a Master Password and salt.
 */
export async function deriveMasterKey(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number = PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  if (!hasCrypto) {
    throw new Error("WebCrypto is not supported in this environment");
  }
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    te.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"]
  );

  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false, // non-extractable: kept strictly in RAM, never exported to localStorage
    ["encrypt", "decrypt"]
  );
}

/**
 * Create a verification payload string to store in the DB.
 * Used to verify the password without storing the password or hash directly.
 */
export async function createVerificationPayload(key: CryptoKey): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    te.encode(VERIFICATION_TOKEN)
  );
  const payload: EncryptedPayload = {
    iv: bufToB64(iv.buffer),
    d: bufToB64(ct),
  };
  return JSON.stringify(payload);
}

/**
 * Test whether a candidate Master Key correctly decrypts the verification payload.
 */
export async function verifyMasterKey(
  key: CryptoKey,
  verificationJson: string
): Promise<boolean> {
  try {
    const payload: EncryptedPayload = JSON.parse(verificationJson);
    const pt = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: b64ToBytes(payload.iv) },
      key,
      b64ToBytes(payload.d)
    );
    const text = td.decode(pt);
    return text === VERIFICATION_TOKEN;
  } catch {
    return false;
  }
}

/**
 * Hold the unlocked Master Key strictly in RAM for the active session
 * and purge any legacy localStorage cached key from earlier builds.
 */
export async function cacheMasterKeyOnDevice(key: CryptoKey): Promise<void> {
  activeMasterKey = key;
  if (typeof localStorage !== "undefined") {
    localStorage.removeItem(CACHED_KEY_STORAGE);
    localStorage.setItem(VAULT_LOCKED_STORAGE, "1");
  }
}

/**
 * Retrieve the in-memory unlocked Master Key, if present.
 */
export async function getCachedMasterKey(): Promise<CryptoKey | null> {
  return activeMasterKey;
}

/**
 * Clear in-memory unlocked key (e.g. on manual vault lock).
 */
export function clearCachedMasterKey(): void {
  activeMasterKey = null;
  if (typeof localStorage !== "undefined") {
    localStorage.removeItem(CACHED_KEY_STORAGE);
  }
}

/**
 * Clear the master-password lock marker (used when removing master password or erasing vault).
 */
export function clearVaultLockFlag(): void {
  activeMasterKey = null;
  if (typeof localStorage !== "undefined") {
    localStorage.removeItem(CACHED_KEY_STORAGE);
    localStorage.removeItem(VAULT_LOCKED_STORAGE);
  }
}

/**
 * Check if a Master Password is enabled on this vault via SQLite meta rows or lock marker.
 */
export async function isMasterPasswordEnabled(
  metaRows?: { key: string; value: string }[]
): Promise<boolean> {
  if (metaRows && metaRows.length > 0) {
    const row = metaRows.find((r) => r.key === "has_master_password");
    if (row) {
      const enabled = row.value === "true";
      if (typeof localStorage !== "undefined") {
        if (enabled) {
          localStorage.setItem(VAULT_LOCKED_STORAGE, "1");
        } else {
          localStorage.removeItem(VAULT_LOCKED_STORAGE);
        }
      }
      return enabled;
    }
  }
  if (typeof localStorage !== "undefined") {
    return localStorage.getItem(VAULT_LOCKED_STORAGE) === "1";
  }
  return false;
}

/**
 * Encrypt any JS object or string using AES-GCM-256.
 * Returns JSON string { iv: "...", d: "..." }
 */
export async function encryptData(key: CryptoKey, data: unknown): Promise<string> {
  const json = typeof data === "string" ? data : JSON.stringify(data);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    te.encode(json)
  );
  const payload: EncryptedPayload = {
    iv: bufToB64(iv.buffer),
    d: bufToB64(ct),
  };
  return JSON.stringify(payload);
}

/**
 * Decrypt JSON string { iv: "...", d: "..." } into parsed object or string.
 */
export async function decryptData<T = unknown>(
  key: CryptoKey,
  encryptedJson: string
): Promise<T> {
  const payload: EncryptedPayload = JSON.parse(encryptedJson);
  const pt = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: b64ToBytes(payload.iv) },
    key,
    b64ToBytes(payload.d)
  );
  const text = td.decode(pt);
  try {
    return JSON.parse(text) as T;
  } catch {
    return text as unknown as T;
  }
}

/**
 * Get the active database encryption key.
 * Enforces Master Password lock state before ever touching the device key.
 */
export async function getActiveVaultKey(
  metaRows?: { key: string; value: string }[]
): Promise<CryptoKey> {
  const locked = await isMasterPasswordEnabled(metaRows);
  if (locked) {
    if (!activeMasterKey) {
      throw new VaultLockedError("Vault is locked. Master password required.");
    }
    return activeMasterKey;
  }
  if (activeMasterKey) return activeMasterKey;
  const deviceKey = await getDeviceKey();
  if (deviceKey) return deviceKey;
  throw new Error("Unable to obtain local device encryption key");
}
