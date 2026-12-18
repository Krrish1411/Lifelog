import { describe, it, expect } from "vitest";
import { validateSqliteBackupBytes } from "../db/webSqlite";

describe("validateSqliteBackupBytes", () => {
  it("rejects empty buffers, plain JSON text, and truncated or mismatched headers", () => {
    expect(() => validateSqliteBackupBytes(new Uint8Array(0))).toThrow(
      /not a valid SQLite database/i
    );

    const jsonBytes = new TextEncoder().encode(JSON.stringify({ tasks: [], notes: [] }).repeat(5));
    expect(() => validateSqliteBackupBytes(jsonBytes)).toThrow(
      /not a valid SQLite database/i
    );

    // Valid 16-byte header but total length < 100 bytes
    const shortValidHeader = new Uint8Array(64);
    shortValidHeader.set(new TextEncoder().encode("SQLite format 3\0"), 0);
    expect(() => validateSqliteBackupBytes(shortValidHeader)).toThrow(
      /not a valid SQLite database/i
    );

    // Length >= 100 bytes but wrong magic header
    const badMagic = new Uint8Array(128);
    badMagic.set(new TextEncoder().encode("SQLite format 2\0"), 0);
    expect(() => validateSqliteBackupBytes(badMagic)).toThrow(
      /not a valid SQLite database/i
    );
  });

  it("accepts a valid 16-byte SQLite format 3 header buffer of at least 100 bytes", () => {
    const valid = new Uint8Array(100);
    valid.set(new TextEncoder().encode("SQLite format 3\0"), 0);
    expect(() => validateSqliteBackupBytes(valid)).not.toThrow();

    const larger = new Uint8Array(4096);
    larger.set(new TextEncoder().encode("SQLite format 3\0"), 0);
    expect(() => validateSqliteBackupBytes(larger)).not.toThrow();
  });
});
