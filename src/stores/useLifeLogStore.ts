import { create } from 'zustand';
import type { LifeLogEntry } from '../core/db/types';
import { getAllEncrypted, putEncrypted } from '../core/db/vaultDb';
import { eventBus } from '../core/events/eventBus';
import { toLocalDateKey } from '../core/utils/dateKeys';
import { createEntityId } from '../core/utils/ids';
import { useVaultStore } from './useVaultStore';

interface LifeLogState {
  hydrated: boolean;
  entries: LifeLogEntry[];
  hydrate: (dek: CryptoKey) => Promise<void>;
  resetInMemory: () => void;
  logSleepWake: (input: {
    dateKey?: string;
    sleepStartAt?: number | null;
    wakeAt?: number | null;
    sleepDurationMin?: number | null;
    text?: string;
  }) => Promise<LifeLogEntry>;
  logMoodEnergy: (input: {
    dateKey?: string;
    moodScore?: 1 | 2 | 3 | 4 | 5 | null;
    energyScore?: 1 | 2 | 3 | 4 | 5 | null;
    text?: string;
  }) => Promise<LifeLogEntry>;
  logQuickEvent: (text: string, dateKey?: string, timestamp?: number) => Promise<LifeLogEntry | null>;
  logContextTag: (contextLabel: string, dateKey?: string) => Promise<LifeLogEntry | null>;
  updateEntry: (id: `log_${string}`, patch: Partial<LifeLogEntry>) => Promise<void>;
  deleteEntry: (id: `log_${string}`) => Promise<void>;
}

const getDek = () => useVaultStore.getState().dek;

async function persistEntry(entry: LifeLogEntry): Promise<void> {
  const dek = getDek();
  if (dek) await putEncrypted(dek, 'lifelogs', entry);
  eventBus.emit('data:mutated', { storeName: 'lifelogs', entityId: entry.id, action: 'upsert' });
}

/**
 * Zero-Fatigue LifeLog OS store. Strictly manual user logs — zero GPS or location tracking.
 */
export const useLifeLogStore = create<LifeLogState>((set, get) => ({
  hydrated: false,
  entries: [],

  hydrate: async (dek) => {
    const entries = await getAllEncrypted<LifeLogEntry>(dek, 'lifelogs');
    entries.sort((a, b) => b.timestamp - a.timestamp);
    set({ hydrated: true, entries });
  },

  resetInMemory: () => {
    set({ hydrated: false, entries: [] });
  },

  logSleepWake: async (input) => {
    const now = Date.now();
    const entry: LifeLogEntry = {
      id: createEntityId('log'),
      schemaVersion: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      dateKey: input.dateKey ?? toLocalDateKey(new Date(now)),
      timestamp: now,
      category: 'sleep',
      sleepStartAt: input.sleepStartAt ?? null,
      wakeAt: input.wakeAt ?? null,
      sleepDurationMin: input.sleepDurationMin ?? null,
      text: input.text?.trim() || undefined,
      tagIds: [],
    };
    await persistEntry(entry);
    set((s) => ({ entries: [entry, ...s.entries] }));
    return entry;
  },

  logMoodEnergy: async (input) => {
    const now = Date.now();
    const entry: LifeLogEntry = {
      id: createEntityId('log'),
      schemaVersion: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      dateKey: input.dateKey ?? toLocalDateKey(new Date(now)),
      timestamp: now,
      category: 'mood_energy',
      moodScore: input.moodScore ?? null,
      energyScore: input.energyScore ?? null,
      text: input.text?.trim() || undefined,
      tagIds: [],
    };
    await persistEntry(entry);
    set((s) => ({ entries: [entry, ...s.entries] }));
    return entry;
  },

  logQuickEvent: async (text, dateKey, timestamp) => {
    const trimmed = text.trim();
    if (!trimmed) return null;
    const now = Date.now();
    const ts = timestamp ?? now;
    const entry: LifeLogEntry = {
      id: createEntityId('log'),
      schemaVersion: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      dateKey: dateKey ?? toLocalDateKey(new Date(ts)),
      timestamp: ts,
      category: 'quick_event',
      text: trimmed,
      tagIds: [],
    };
    await persistEntry(entry);
    set((s) => ({ entries: [entry, ...s.entries].sort((a, b) => b.timestamp - a.timestamp) }));
    return entry;
  },

  logContextTag: async (contextLabel, dateKey) => {
    const trimmed = contextLabel.trim();
    if (!trimmed) return null;
    const now = Date.now();
    const entry: LifeLogEntry = {
      id: createEntityId('log'),
      schemaVersion: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      dateKey: dateKey ?? toLocalDateKey(new Date(now)),
      timestamp: now,
      category: 'context_tag',
      contextLabel: trimmed,
      tagIds: [],
    };
    await persistEntry(entry);
    set((s) => ({ entries: [entry, ...s.entries] }));
    return entry;
  },

  updateEntry: async (id, patch) => {
    const existing = get().entries.find((e) => e.id === id);
    if (!existing) return;
    const next: LifeLogEntry = { ...existing, ...patch, updatedAt: Date.now() };
    await persistEntry(next);
    set((s) => ({
      entries: s.entries.map((e) => (e.id === id ? next : e)).sort((a, b) => b.timestamp - a.timestamp),
    }));
  },

  deleteEntry: async (id) => {
    const existing = get().entries.find((e) => e.id === id);
    if (!existing) return;
    const now = Date.now();
    const deleted: LifeLogEntry = { ...existing, deletedAt: now, updatedAt: now };
    const dek = getDek();
    if (dek) await putEncrypted(dek, 'lifelogs', deleted);
    set((s) => ({ entries: s.entries.filter((e) => e.id !== id) }));
    eventBus.emit('data:mutated', { storeName: 'lifelogs', entityId: id, action: 'delete' });
  },
}));
