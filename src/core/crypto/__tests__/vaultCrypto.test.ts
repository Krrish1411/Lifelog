import { describe, it, expect } from 'vitest';
import {
  decryptRecord,
  deriveKekFromPassword,
  encryptRecord,
  exportDekBase64,
  generateDek,
  generateRecoveryPhrase24,
  importDekBase64,
  normalizeRecoveryPhrase,
  unwrapDek,
  wrapDek,
} from '../vaultCrypto';
import type { BaseEntity } from '../../db/types';

interface SampleTask extends BaseEntity {
  title: string;
}

describe('vaultCrypto', () => {
  it('encrypts and decrypts records with AAD binding', async () => {
    const dek = await generateDek();
    const entity: SampleTask = {
      id: 'tsk_test_1',
      schemaVersion: 1,
      createdAt: 1000,
      updatedAt: 2000,
      deletedAt: null,
      title: 'Prepare CA Final notes',
    };

    const env = await encryptRecord(dek, 'tasks', entity);
    expect(env.ciphertextB64).not.toContain('Prepare CA Final');

    const dec = await decryptRecord<SampleTask>(dek, 'tasks', env);
    expect(dec).toEqual(entity);

    // Tampered storeName AAD must throw
    await expect(decryptRecord(dek, 'notes', env)).rejects.toThrow();

    // Wrong key must throw
    const otherDek = await generateDek();
    await expect(decryptRecord(otherDek, 'tasks', env)).rejects.toThrow();
  });

  it('re-wraps only DEK on password change and os_keyring round-trip', async () => {
    const dek = await generateDek();
    const record: SampleTask = {
      id: 'tsk_wrap_1',
      schemaVersion: 1,
      createdAt: 100,
      updatedAt: 200,
      deletedAt: null,
      title: 'Encrypted across password changes',
    };
    const env = await encryptRecord(dek, 'tasks', record);

    const { kek: kek1, kdf: kdf1 } = await deriveKekFromPassword('pass-one', undefined, 1000);
    const wrapped1 = await wrapDek(dek, kek1);
    const { kek: kek1Again } = await deriveKekFromPassword('pass-one', kdf1.saltB64, 1000);
    const unwrapped1 = await unwrapDek(wrapped1, kek1Again);

    // Simulate password -> os_keyring -> new password
    const exported = await exportDekBase64(unwrapped1);
    const keyringDek = await importDekBase64(exported);
    const { kek: kek2 } = await deriveKekFromPassword('pass-two', undefined, 1000);
    const wrapped2 = await wrapDek(keyringDek, kek2);
    const unwrapped2 = await unwrapDek(wrapped2, kek2);

    const dec = await decryptRecord<SampleTask>(unwrapped2, 'tasks', env);
    expect(dec).toEqual(record);
  });

  it('generates and normalizes 24-word recovery phrases', () => {
    const phrase = generateRecoveryPhrase24();
    expect(phrase.split(' ')).toHaveLength(24);
    expect(normalizeRecoveryPhrase('  ABLE   BALL  ')).toBe('able ball');
  });
});
