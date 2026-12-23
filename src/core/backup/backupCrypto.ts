import type {
  BaseEntity,
  EncryptedBackupEnvelope,
  PlaintextBackupEnvelope,
  UserSettings,
} from '../db/types';
import {
  base64ToBytes,
  bytesToBase64,
  deriveKekFromPassword,
} from '../crypto/vaultCrypto';
import { CURRENT_SCHEMA_VERSION } from '../db/migrations';
import {
  computeStateSig,
  ENCRYPTED_ENTITY_STORES,
  getAllEncrypted,
} from '../db/vaultDb';
import { APP_VERSION } from './retentionConfig';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export async function exportAllCollections(
  dek: CryptoKey,
  includeMedia: boolean,
): Promise<Record<string, BaseEntity[]>> {
  const collections: Record<string, BaseEntity[]> = {};
  for (const storeName of ENCRYPTED_ENTITY_STORES) {
    if (storeName === 'media_blobs' && !includeMedia) {
      collections[storeName] = [];
      continue;
    }
    collections[storeName] = await getAllEncrypted<BaseEntity>(dek, storeName, true);
  }
  return collections;
}

export async function buildPlaintextSnapshot(
  dek: CryptoKey,
  settings: UserSettings,
  includeMedia: boolean,
  now: number = Date.now(),
): Promise<PlaintextBackupEnvelope> {
  const [collections, stateSig] = await Promise.all([
    exportAllCollections(dek, includeMedia),
    computeStateSig(),
  ]);
  return {
    format: 'lifelog_os_backup',
    encrypted: false,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    appVersion: APP_VERSION,
    exportedAt: now,
    includesMedia: includeMedia,
    stateSig,
    collections,
    settings,
  };
}

export async function encryptBackupEnvelope(
  snapshot: PlaintextBackupEnvelope,
  password: string,
): Promise<EncryptedBackupEnvelope> {
  if (!password || password.length < 4) {
    throw new Error('Backup password must be at least 4 characters.');
  }
  const { kek, kdf } = await deriveKekFromPassword(password);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const payload = encoder.encode(
    JSON.stringify({ collections: snapshot.collections, settings: snapshot.settings }),
  );
  const aad = encoder.encode(`lifelog_os_backup:${snapshot.schemaVersion}:${snapshot.stateSig}`);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad },
    kek,
    payload,
  );
  return {
    format: 'lifelog_os_backup',
    encrypted: true,
    schemaVersion: snapshot.schemaVersion,
    appVersion: snapshot.appVersion,
    exportedAt: snapshot.exportedAt,
    includesMedia: snapshot.includesMedia,
    stateSig: snapshot.stateSig,
    kdf,
    ivB64: bytesToBase64(iv),
    ciphertextB64: bytesToBase64(new Uint8Array(ciphertext)),
  };
}

export async function decryptBackupEnvelope(
  envelope: EncryptedBackupEnvelope,
  password: string,
): Promise<PlaintextBackupEnvelope> {
  if (!password) {
    throw new Error('Password is required to decrypt this backup.');
  }
  const { kek } = await deriveKekFromPassword(
    password,
    envelope.kdf.saltB64,
    envelope.kdf.iterations,
  );
  const iv = base64ToBytes(envelope.ivB64);
  const ciphertext = base64ToBytes(envelope.ciphertextB64);
  const aad = encoder.encode(`lifelog_os_backup:${envelope.schemaVersion}:${envelope.stateSig}`);
  let plaintext: ArrayBuffer;
  try {
    plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: aad },
      kek,
      ciphertext,
    );
  } catch {
    throw new Error('Incorrect backup password or corrupted backup file.');
  }
  const parsed = JSON.parse(decoder.decode(plaintext)) as {
    collections: Record<string, BaseEntity[]>;
    settings: UserSettings;
  };
  return {
    format: 'lifelog_os_backup',
    encrypted: false,
    schemaVersion: envelope.schemaVersion,
    appVersion: envelope.appVersion,
    exportedAt: envelope.exportedAt,
    includesMedia: envelope.includesMedia,
    stateSig: envelope.stateSig,
    collections: parsed.collections ?? {},
    settings: parsed.settings,
  };
}
