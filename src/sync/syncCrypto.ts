import type { EncryptedSyncPacket, SyncMessage } from "./syncTypes";

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function base64UrlToBytes(b64u: string): Uint8Array {
  const padded = b64u.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64u.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 chars (no I, O, 0, 1)

/**
 * Generates cryptographically secure pairing identifiers using CSPRNG only.
 */
export function generateRoomPairing(): {
  roomId: string;
  roomCode: string;
  saltBytes: Uint8Array;
  saltB64: string;
} {
  const idBytes = crypto.getRandomValues(new Uint8Array(16));
  const roomId = Array.from(idBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const codeBytes = crypto.getRandomValues(new Uint8Array(8));
  let roomCode = "";
  for (let i = 0; i < 8; i++) {
    roomCode += ROOM_CODE_ALPHABET[codeBytes[i] % ROOM_CODE_ALPHABET.length];
  }

  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const saltB64 = bytesToBase64Url(saltBytes);
  return { roomId, roomCode, saltBytes, saltB64 };
}

/**
 * Generate an ephemeral ECDH P-256 keypair for zero-knowledge session agreement.
 */
export async function generateEphemeralKeyPair(): Promise<CryptoKeyPair> {
  return crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"]
  );
}

/**
 * Export raw uncompressed P-256 public key (65 bytes) as Base64url.
 */
export async function exportPublicKeyB64(pub: CryptoKey): Promise<string> {
  const raw = await crypto.subtle.exportKey("raw", pub);
  return bytesToBase64Url(new Uint8Array(raw));
}

/**
 * Import a peer's raw Base64url ECDH P-256 public key.
 */
export async function importPublicKeyB64(b64: string): Promise<CryptoKey> {
  const bytes = base64UrlToBytes(b64);
  return crypto.subtle.importKey(
    "raw",
    bytes as unknown as BufferSource,
    { name: "ECDH", namedCurve: "P-256" },
    true,
    []
  );
}

/**
 * Derive a non-exportable 256-bit AES-GCM session key via ECDH + HKDF-SHA256
 * and compute a 6-digit Short Authentication String (SAS) for out-of-band MITM verification.
 */
export async function deriveSessionKey(
  myPrivate: CryptoKey,
  peerPublic: CryptoKey,
  saltBytes: Uint8Array,
  myPublicB64?: string,
  peerPublicB64?: string
): Promise<{ aesKey: CryptoKey; sasCode: string }> {
  const sharedBits = await crypto.subtle.deriveBits(
    { name: "ECDH", public: peerPublic },
    myPrivate,
    256
  );

  const hkdfKey = await crypto.subtle.importKey(
    "raw",
    sharedBits,
    { name: "HKDF" },
    false,
    ["deriveKey"]
  );

  const infoBytes = new TextEncoder().encode("lifelog-sync-v2-e2ee");
  const aesKey = await crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: saltBytes as unknown as BufferSource,
      info: infoBytes,
    },
    hkdfKey,
    { name: "AES-GCM", length: 256 },
    false, // NEVER exportable
    ["encrypt", "decrypt"]
  );

  // Compute deterministic 6-digit SAS code identical on both peers
  let sasInput: Uint8Array;
  if (myPublicB64 && peerPublicB64) {
    const sorted = [myPublicB64, peerPublicB64].sort().join("|");
    const pubBytes = new TextEncoder().encode(sorted);
    sasInput = new Uint8Array(pubBytes.length + saltBytes.length);
    sasInput.set(pubBytes, 0);
    sasInput.set(saltBytes, pubBytes.length);
  } else {
    const sharedArr = new Uint8Array(sharedBits);
    sasInput = new Uint8Array(sharedArr.length + saltBytes.length);
    sasInput.set(sharedArr, 0);
    sasInput.set(saltBytes, sharedArr.length);
  }

  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", sasInput as unknown as BufferSource)
  );
  const num =
    ((digest[0] << 24) | (digest[1] << 16) | (digest[2] << 8) | digest[3]) >>> 0;
  const sasCode = String(num % 1_000_000).padStart(6, "0");

  return { aesKey, sasCode };
}

const keyCache = new Map<string, CryptoKey>();
const PASSPHRASE_PBKDF2_ITERATIONS = 250000;
const LEGACY_PBKDF2_ITERATIONS = 50000;

async function derivePassphraseSyncKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number = PASSPHRASE_PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  const saltSlice = salt.buffer.slice(salt.byteOffset, salt.byteOffset + salt.byteLength) as ArrayBuffer;
  const saltStr = arrayBufferToBase64(saltSlice);
  const cacheKey = `${passphrase}:${saltStr}:${iterations}`;
  const cached = keyCache.get(cacheKey);
  if (cached) return cached;

  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(passphrase),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );

  const derived = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt as unknown as BufferSource,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );

  if (keyCache.size > 100) keyCache.clear();
  keyCache.set(cacheKey, derived);
  return derived;
}

/**
 * Encrypt a SyncMessage using an ECDH-derived AES-GCM CryptoKey (with optional roomId AAD)
 * or a legacy passphrase string.
 */
export async function encryptSyncMessage(
  msg: SyncMessage,
  keyOrSecret: CryptoKey | string,
  roomId?: string
): Promise<EncryptedSyncPacket> {
  const enc = new TextEncoder();
  const rawData = enc.encode(JSON.stringify(msg));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aadBytes = roomId ? enc.encode(roomId) : undefined;

  if (typeof keyOrSecret !== "string") {
    const ciphertextBuffer = await crypto.subtle.encrypt(
      {
        name: "AES-GCM",
        iv,
        tagLength: 128,
        ...(aadBytes ? { additionalData: aadBytes as unknown as BufferSource } : {}),
      },
      keyOrSecret,
      rawData
    );
    return {
      iv: arrayBufferToBase64(iv.buffer),
      salt: "",
      ciphertext: arrayBufferToBase64(ciphertextBuffer),
      tagLength: 128,
      ...(roomId ? { aad: roomId } : {}),
    };
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await derivePassphraseSyncKey(keyOrSecret, salt, PASSPHRASE_PBKDF2_ITERATIONS);
  const ciphertextBuffer = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      tagLength: 128,
      ...(aadBytes ? { additionalData: aadBytes as unknown as BufferSource } : {}),
    },
    key,
    rawData
  );

  return {
    iv: arrayBufferToBase64(iv.buffer),
    salt: arrayBufferToBase64(salt.buffer),
    ciphertext: arrayBufferToBase64(ciphertextBuffer),
    tagLength: 128,
    iter: PASSPHRASE_PBKDF2_ITERATIONS,
    ...(roomId ? { aad: roomId } : {}),
  };
}

/**
 * Decrypt an EncryptedSyncPacket back into a typed SyncMessage.
 */
export async function decryptSyncMessage(
  packet: EncryptedSyncPacket,
  keyOrSecret: CryptoKey | string,
  roomId?: string
): Promise<SyncMessage> {
  const enc = new TextEncoder();
  const iv = new Uint8Array(base64ToArrayBuffer(packet.iv));
  const ciphertext = base64ToArrayBuffer(packet.ciphertext);
  const effectiveAad = roomId ?? packet.aad;
  const aadBytes = effectiveAad ? enc.encode(effectiveAad) : undefined;

  let key: CryptoKey;
  if (typeof keyOrSecret !== "string") {
    key = keyOrSecret;
  } else {
    const salt = new Uint8Array(base64ToArrayBuffer(packet.salt));
    key = await derivePassphraseSyncKey(
      keyOrSecret,
      salt,
      packet.iter ?? LEGACY_PBKDF2_ITERATIONS
    );
  }

  const decryptedBuffer = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv,
      tagLength: packet.tagLength || 128,
      ...(aadBytes ? { additionalData: aadBytes as unknown as BufferSource } : {}),
    },
    key,
    ciphertext
  );

  const dec = new TextDecoder();
  return JSON.parse(dec.decode(decryptedBuffer)) as SyncMessage;
}
