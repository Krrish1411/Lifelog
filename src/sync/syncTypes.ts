import type { State, Task, Note, Habit, Project, Session, DayLog } from "../types";

export type SyncRole = "host" | "client";
export type SyncStatus = "idle" | "connecting" | "verifying" | "connected" | "syncing" | "error";

export interface DeviceStats {
  taskCount: number;
  projectCount: number;
  habitCount: number;
  noteCount: number;
  isFreshSeed: boolean;
}

export interface SyncPeerInfo {
  deviceId: string;
  deviceName: string;
  platform: "android" | "windows" | "linux" | "macos" | "web";
  connectedAt: number;
  stats?: DeviceStats;
  relayServer?: string;
}

export type SyncTransport = "relay" | "webrtc";

export type SyncMessage =
  | { type: "HANDSHAKE"; peer: SyncPeerInfo; lastSyncTs: number; stats?: DeviceStats }
  | { type: "HANDSHAKE_ACK"; peer: SyncPeerInfo; lastSyncTs: number; stats?: DeviceStats }
  | { type: "SDP_OFFER"; sdpOffer: string; peer: SyncPeerInfo }
  | { type: "SDP_ANSWER"; sdpAnswer: string; peer: SyncPeerInfo }
  | { type: "FULL_STATE"; state: State; timestamp: number; filterSeed?: boolean }
  | { type: "FORCE_REPLACE_STATE"; state: State; timestamp: number; masterDeviceName?: string }
  | { type: "MASTER_SETUP_EVENT"; mode: "clone_to_peer" | "two_way"; masterDeviceName: string; timestamp: number }
  | { type: "ROLE_SELECTION"; mode: "clone_to_peer" | "two_way"; masterDeviceName: string; timestamp: number }
  | { type: "DELTA_STATE"; delta: PartialStateDelta; timestamp: number }
  | { type: "SAS_APPROVED"; timestamp: number }
  | { type: "PING"; timestamp: number }
  | { type: "PONG"; timestamp: number }
  | { type: "DISCONNECT"; timestamp: number };

export interface PartialStateDelta {
  tasks?: Task[];
  notes?: Note[];
  habits?: Habit[];
  projects?: Project[];
  sessions?: Session[];
  dayLogs?: Record<string, DayLog>;
  deletedTaskIds?: string[];
  deletedNoteIds?: string[];
  deletedHabitIds?: string[];
  deletedProjectIds?: string[];
}

export interface EncryptedSyncPacket {
  iv: string; // base64 IV
  salt: string; // base64 salt (empty for ECDH+HKDF session key)
  ciphertext: string; // base64 AES-GCM ciphertext
  tagLength: number;
  aad?: string; // optional roomId AAD
  iter?: number; // PBKDF2 iteration count for passphrase-derived keys
}
