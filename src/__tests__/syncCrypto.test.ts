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
import { encryptEnvelope, decryptEnvelope, parseLanQrPayload } from "../sync/lanSyncClient";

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

  it("encrypts passphrase packets with 250k PBKDF2 iterations and decrypts legacy 50k packets", async () => {
    const msg = { type: "PING" as const, timestamp: 424242 };
    const packet = await encryptSyncMessage(msg, "strong-passphrase", "room-250k");
    expect(packet.iter).toBe(250000);

    const decrypted = await decryptSyncMessage(packet, "strong-passphrase", "room-250k");
    expect(decrypted).toEqual(msg);

    // Simulate a legacy packet created with 50,000 iterations and no `iter` field
    const enc = new TextEncoder();
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const keyMat = await crypto.subtle.importKey(
      "raw",
      enc.encode("legacy-passphrase"),
      { name: "PBKDF2" },
      false,
      ["deriveKey"]
    );
    const legacyKey = await crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: 50000, hash: "SHA-256" },
      keyMat,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt"]
    );
    const ctBuf = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, tagLength: 128 },
      legacyKey,
      enc.encode(JSON.stringify(msg))
    );
    const toB64 = (buf: ArrayBuffer | Uint8Array) =>
      btoa(String.fromCharCode(...new Uint8Array(buf)));

    const legacyPacket = {
      iv: toB64(iv),
      salt: toB64(salt),
      ciphertext: toB64(ctBuf),
      tagLength: 128,
    };
    const legacyDecrypted = await decryptSyncMessage(legacyPacket, "legacy-passphrase");
    expect(legacyDecrypted).toEqual(msg);
  });

  it("binds roomId as AAD in LAN sync envelopes and validates QR port ranges", async () => {
    const aesKey = await crypto.subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
    const payload = { ts: Date.now(), data: { hello: "lan" } };
    const env = await encryptEnvelope(aesKey, "room-abc", payload);

    await expect(decryptEnvelope(aesKey, "room-abc", env)).resolves.toEqual(payload);
    await expect(decryptEnvelope(aesKey, "room-tampered", env)).rejects.toThrow();

    expect(parseLanQrPayload("lifelog-lan://192.168.1.50:48123?room=abc&token=123456")).toEqual({
      host: "192.168.1.50",
      port: 48123,
      roomId: "abc",
      token: "123456",
      peerPubKeyB64: undefined,
    });
    expect(parseLanQrPayload("lifelog-lan://192.168.1.50:80?room=abc&token=123456")).toBeNull();
    expect(parseLanQrPayload("lifelog-lan://192.168.1.50:70000?room=abc&token=123456")).toBeNull();
  });
});
