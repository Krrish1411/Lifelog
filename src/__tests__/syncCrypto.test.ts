import { describe, it, expect } from "vitest";
import {
  generateEphemeralKeyPair,
  exportPublicKeyB64,
  importPublicKeyB64,
  deriveSessionKey,
  encryptSyncMessage,
  decryptSyncMessage,
  generateRoomPairing,
} from "../sync/syncCrypto";

describe("syncCrypto E2EE", () => {
  it("derives identical SAS codes on both peers and encrypts/decrypts roundtrip", async () => {
    const pairing = generateRoomPairing();
    const aliceKeys = await generateEphemeralKeyPair();
    const bobKeys = await generateEphemeralKeyPair();

    const alicePubB64 = await exportPublicKeyB64(aliceKeys.publicKey);
    const bobPubB64 = await exportPublicKeyB64(bobKeys.publicKey);

    const alicePeerPub = await importPublicKeyB64(bobPubB64);
    const bobPeerPub = await importPublicKeyB64(alicePubB64);

    const aliceSession = await deriveSessionKey(
      aliceKeys.privateKey,
      alicePeerPub,
      pairing.saltBytes,
      alicePubB64,
      bobPubB64
    );
    const bobSession = await deriveSessionKey(
      bobKeys.privateKey,
      bobPeerPub,
      pairing.saltBytes,
      bobPubB64,
      alicePubB64
    );

    expect(aliceSession.sasCode).toMatch(/^\d{6}$/);
    expect(aliceSession.sasCode).toBe(bobSession.sasCode);

    const payload = {
      type: "HANDSHAKE" as const,
      peer: {
        deviceId: "dev-alice",
        deviceName: "Alice Linux",
        platform: "linux" as const,
        connectedAt: 1000,
      },
      lastSyncTs: 0,
    };

    const packet = await encryptSyncMessage(payload, aliceSession.aesKey, pairing.roomId);
    const decrypted = await decryptSyncMessage(packet, bobSession.aesKey, pairing.roomId);
    expect(decrypted).toEqual(payload);
  });

  it("rejects tampered ciphertext or mismatched roomId AAD", async () => {
    const pairing = generateRoomPairing();
    const aliceKeys = await generateEphemeralKeyPair();
    const bobKeys = await generateEphemeralKeyPair();

    const alicePubB64 = await exportPublicKeyB64(aliceKeys.publicKey);
    const bobPubB64 = await exportPublicKeyB64(bobKeys.publicKey);

    const aliceSession = await deriveSessionKey(
      aliceKeys.privateKey,
      await importPublicKeyB64(bobPubB64),
      pairing.saltBytes,
      alicePubB64,
      bobPubB64
    );
    const bobSession = await deriveSessionKey(
      bobKeys.privateKey,
      await importPublicKeyB64(alicePubB64),
      pairing.saltBytes,
      bobPubB64,
      alicePubB64
    );

    const packet = await encryptSyncMessage(
      { type: "PING", timestamp: 123456 },
      aliceSession.aesKey,
      pairing.roomId
    );

    // Mismatched AAD fails
    await expect(
      decryptSyncMessage(packet, bobSession.aesKey, "wrong-room-id")
    ).rejects.toThrow();

    // Tampered ciphertext fails
    const flipped = packet.ciphertext.slice(0, -4) + (packet.ciphertext.endsWith("AA==") ? "AB==" : "AA==");
    await expect(
      decryptSyncMessage({ ...packet, ciphertext: flipped }, bobSession.aesKey, pairing.roomId)
    ).rejects.toThrow();
  });
});
