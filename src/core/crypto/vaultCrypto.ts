import type {
  BaseEntity,
  EncryptedRecordEnvelope,
  PasswordKdfParams,
  WrappedDekPayload,
} from '../db/types';
import { RECOVERY_WORDLIST } from './wordlist';

export const DEFAULT_PBKDF2_ITERATIONS = 600000;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function generateDek(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, [
    'encrypt',
    'decrypt',
  ]);
}

export async function exportDekBase64(dek: CryptoKey): Promise<string> {
  const raw = await crypto.subtle.exportKey('raw', dek);
  return bytesToBase64(new Uint8Array(raw));
}

export async function importDekBase64(dekB64: string): Promise<CryptoKey> {
  const raw = base64ToBytes(dekB64);
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM', length: 256 }, true, [
    'encrypt',
    'decrypt',
  ]);
}

export async function deriveKekFromPassword(
  password: string,
  saltB64?: string,
  iterations: number = DEFAULT_PBKDF2_ITERATIONS,
): Promise<{ kek: CryptoKey; kdf: PasswordKdfParams }> {
  const saltBytes = saltB64
    ? base64ToBytes(saltB64)
    : crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveKey'],
  );
  const kek = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
  return {
    kek,
    kdf: {
      kdf: 'PBKDF2-SHA256',
      iterations: 600000,
      saltB64: bytesToBase64(saltBytes),
    },
  };
}

export async function wrapDek(dek: CryptoKey, kek: CryptoKey): Promise<WrappedDekPayload> {
  const rawDek = new Uint8Array(await crypto.subtle.exportKey('raw', dek));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    kek,
    rawDek,
  );
  return {
    alg: 'AES-256-GCM',
    ivB64: bytesToBase64(iv),
    ciphertextB64: bytesToBase64(new Uint8Array(ciphertext)),
  };
}

export async function unwrapDek(
  payload: WrappedDekPayload,
  kek: CryptoKey,
): Promise<CryptoKey> {
  const iv = base64ToBytes(payload.ivB64);
  const ciphertext = base64ToBytes(payload.ciphertextB64);
  const rawDek = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    kek,
    ciphertext,
  );
  return crypto.subtle.importKey('raw', rawDek, { name: 'AES-GCM', length: 256 }, true, [
    'encrypt',
    'decrypt',
  ]);
}

export async function encryptRecord<T extends BaseEntity>(
  dek: CryptoKey,
  storeName: string,
  entity: T,
): Promise<EncryptedRecordEnvelope> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const additionalData = encoder.encode(`${storeName}:${entity.id}`);
  const plaintext = encoder.encode(JSON.stringify(entity));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData },
    dek,
    plaintext,
  );
  return {
    id: entity.id,
    updatedAt: entity.updatedAt,
    deletedAt: entity.deletedAt,
    ivB64: bytesToBase64(iv),
    ciphertextB64: bytesToBase64(new Uint8Array(ciphertext)),
  };
}

export async function decryptRecord<T extends BaseEntity>(
  dek: CryptoKey,
  storeName: string,
  envelope: EncryptedRecordEnvelope,
): Promise<T> {
  const iv = base64ToBytes(envelope.ivB64);
  const ciphertext = base64ToBytes(envelope.ciphertextB64);
  const additionalData = encoder.encode(`${storeName}:${envelope.id}`);
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv, additionalData },
    dek,
    ciphertext,
  );
  return JSON.parse(decoder.decode(plaintext)) as T;
}

export function generateRecoveryPhrase24(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (b) => RECOVERY_WORDLIST[b % RECOVERY_WORDLIST.length]).join(' ');
}

export function normalizeRecoveryPhrase(phrase: string): string {
  return phrase.trim().toLowerCase().replace(/\s+/g, ' ');
}
