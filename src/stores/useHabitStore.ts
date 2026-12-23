import { create } from 'zustand';
import type { Habit, HabitArchetype, HabitFrequency, HabitLogEntry, HabitLogStatus, HabitRoutine } from '../core/db/types';
import { getAllEncrypted, putEncrypted } from '../core/db/vaultDb';
import { eventBus } from '../core/events/eventBus';
import { createEntityId } from '../core/utils/ids';
import { useVaultStore } from './useVaultStore';

export interface CreateHabitInput {
  name: string;
  description?: string;
  archetype: HabitArchetype;
  routine: HabitRoutine;
  colorHex?: string;
  frequency: HabitFrequency;
  targetValue?: number;
  miniTargetValue?: number | null;
  unitLabel?: string;
  calendarStartMinutes?: number | null;
  calendarDurationMinutes?: number | null;
}

interface HabitState {
  habits: Habit[];
  logs: HabitLogEntry[];
  hydrated: boolean;
  hydrate: (dek: CryptoKey) => Promise<void>;
  resetInMemory: () => void;
  createHabit: (input: CreateHabitInput) => Promise<Habit | null>;
  updateHabit: (habitId: `hab_${string}`, patch: Partial<Habit>) => Promise<void>;
  archiveHabit: (habitId: `hab_${string}`, archived: boolean) => Promise<void>;
  deleteHabit: (habitId: `hab_${string}`) => Promise<void>;
  toggleBinaryHabit: (habitId: `hab_${string}`, dateKey: string) => Promise<void>;
  incrementNumericHabit: (habitId: `hab_${string}`, dateKey: string, delta: number) => Promise<void>;
  logDurationHabit: (habitId: `hab_${string}`, dateKey: string, minutes: number, focusSessionId?: `foc_${string}` | null) => Promise<void>;
  logQuitRelapse: (habitId: `hab_${string}`, dateKey: string, triggerNote?: string) => Promise<void>;
  markRestDay: (habitId: `hab_${string}`, dateKey: string) => Promise<void>;
  addMicroNote: (habitId: `hab_${string}`, dateKey: string, note: string) => Promise<void>;
  requestFocusForHabit: (habitId: `hab_${string}`) => void;
}

const getDek = () => useVaultStore.getState().dek;

function statusForProgress(habit: Habit, value: number): HabitLogStatus {
  if (value >= habit.targetValue) return 'completed';
  if (habit.miniTargetValue !== null && habit.miniTargetValue > 0 && value >= habit.miniTargetValue) {
    return 'partial';
  }
  return 'missed';
}

async function persistLog(
  habitId: `hab_${string}`,
  dateKey: string,
  existing: HabitLogEntry | undefined,
  patch: Partial<HabitLogEntry> & { status: HabitLogStatus; value: number },
): Promise<HabitLogEntry> {
  const now = Date.now();
  const entry: HabitLogEntry = existing
    ? { ...existing, ...patch, deletedAt: null, updatedAt: now }
    : {
        id: createEntityId('hlg'),
        schemaVersion: 1,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        habitId,
        dateKey,
        status: patch.status,
        value: patch.value,
        note: patch.note,
        linkedFocusSessionId: patch.linkedFocusSessionId ?? null,
      };
  const dek = getDek();
  if (dek) await putEncrypted(dek, 'habit_logs', entry);
  eventBus.emit('habit:logged', { habitId, dateKey, status: entry.status });
  eventBus.emit('data:mutated', { storeName: 'habit_logs', entityId: entry.id, action: 'upsert' });
  return entry;
}

export const useHabitStore = create<HabitState>((set, get) => ({
  habits: [],
  logs: [],
  hydrated: false,

  async hydrate(dek) {
    const [habits, logs] = await Promise.all([
      getAllEncrypted<Habit>(dek, 'habits', false),
      getAllEncrypted<HabitLogEntry>(dek, 'habit_logs', false),
    ]);
    set({ habits, logs, hydrated: true });
  },

  resetInMemory() {
    set({ habits: [], logs: [], hydrated: false });
  },

  async createHabit(input) {
    const name = input.name.trim();
    if (!name) return null;
    const now = Date.now();
    const habit: Habit = {
      id: createEntityId('hab'),
      schemaVersion: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      name,
      description: input.description?.trim() || undefined,
      archetype: input.archetype,
      routine: input.routine,
      colorHex: input.colorHex ?? '#10B981',
      frequency: input.frequency,
      targetValue: Math.max(1, input.targetValue ?? (input.archetype === 'duration' ? 30 : 1)),
      miniTargetValue: input.miniTargetValue ?? null,
      unitLabel: input.unitLabel?.trim() || (input.archetype === 'duration' ? 'min' : undefined),
      calendarStartMinutes: input.calendarStartMinutes ?? null,
      calendarDurationMinutes: input.calendarDurationMinutes ?? null,
      tagIds: [],
      archived: false,
      sortOrder: get().habits.length,
    };
    const dek = getDek();
    if (dek) await putEncrypted(dek, 'habits', habit);
    set((s) => ({ habits: [...s.habits, habit] }));
    eventBus.emit('data:mutated', { storeName: 'habits', entityId: habit.id, action: 'upsert' });
    return habit;
  },

  async updateHabit(habitId, patch) {
    const existing = get().habits.find((h) => h.id === habitId);
    if (!existing) return;
    const next: Habit = { ...existing, ...patch, updatedAt: Date.now() };
    const dek = getDek();
    if (dek) await putEncrypted(dek, 'habits', next);
    set((s) => ({ habits: s.habits.map((h) => (h.id === habitId ? next : h)) }));
    eventBus.emit('data:mutated', { storeName: 'habits', entityId: habitId, action: 'upsert' });
  },

  async archiveHabit(habitId, archived) {
    await get().updateHabit(habitId, { archived });
  },

  async deleteHabit(habitId) {
    const existing = get().habits.find((h) => h.id === habitId);
    if (!existing) return;
    const now = Date.now();
    const dek = getDek();
    if (dek) await putEncrypted(dek, 'habits', { ...existing, deletedAt: now, updatedAt: now });
    set((s) => ({ habits: s.habits.filter((h) => h.id !== habitId) }));
    eventBus.emit('data:mutated', { storeName: 'habits', entityId: habitId, action: 'delete' });
  },

  async toggleBinaryHabit(habitId, dateKey) {
    const existing = get().logs.find((l) => l.habitId === habitId && l.dateKey === dateKey);
    const nextDone = existing?.status !== 'completed';
    const entry = await persistLog(habitId, dateKey, existing, {
      status: nextDone ? 'completed' : 'missed',
      value: nextDone ? 1 : 0,
    });
    set((s) => ({ logs: [...s.logs.filter((l) => l.id !== entry.id), entry] }));
  },

  async incrementNumericHabit(habitId, dateKey, delta) {
    const habit = get().habits.find((h) => h.id === habitId);
    if (!habit) return;
    const existing = get().logs.find((l) => l.habitId === habitId && l.dateKey === dateKey);
    const base = existing?.status === 'skipped_rest' || existing?.status === 'vacation_freeze' ? 0 : (existing?.value ?? 0);
    const value = Math.max(0, base + delta);
    const entry = await persistLog(habitId, dateKey, existing, {
      status: statusForProgress(habit, value),
      value,
    });
    set((s) => ({ logs: [...s.logs.filter((l) => l.id !== entry.id), entry] }));
  },

  async logDurationHabit(habitId, dateKey, minutes, focusSessionId = null) {
    const habit = get().habits.find((h) => h.id === habitId);
    if (!habit) return;
    const existing = get().logs.find((l) => l.habitId === habitId && l.dateKey === dateKey);
    const prevVal = existing?.status === 'skipped_rest' || existing?.status === 'vacation_freeze' ? 0 : (existing?.value ?? 0);
    const value = Math.max(0, Math.round((prevVal + minutes) * 10) / 10);
    const entry = await persistLog(habitId, dateKey, existing, {
      status: statusForProgress(habit, value),
      value,
      linkedFocusSessionId: focusSessionId ?? existing?.linkedFocusSessionId ?? null,
    });
    set((s) => ({ logs: [...s.logs.filter((l) => l.id !== entry.id), entry] }));
  },

  async logQuitRelapse(habitId, dateKey, triggerNote) {
    const existing = get().logs.find((l) => l.habitId === habitId && l.dateKey === dateKey);
    const entry = await persistLog(habitId, dateKey, existing, {
      status: 'relapsed',
      value: 0,
      note: triggerNote?.trim() || existing?.note,
    });
    set((s) => ({ logs: [...s.logs.filter((l) => l.id !== entry.id), entry] }));
  },

  async markRestDay(habitId, dateKey) {
    const existing = get().logs.find((l) => l.habitId === habitId && l.dateKey === dateKey);
    const nextStatus: HabitLogStatus = existing?.status === 'skipped_rest' ? 'missed' : 'skipped_rest';
    const entry = await persistLog(habitId, dateKey, existing, {
      status: nextStatus,
      value: 0,
    });
    set((s) => ({ logs: [...s.logs.filter((l) => l.id !== entry.id), entry] }));
  },

  async addMicroNote(habitId, dateKey, note) {
    const existing = get().logs.find((l) => l.habitId === habitId && l.dateKey === dateKey);
    const entry = await persistLog(habitId, dateKey, existing, {
      status: existing?.status ?? 'completed',
      value: existing?.value ?? 1,
      note: note.trim(),
    });
    set((s) => ({ logs: [...s.logs.filter((l) => l.id !== entry.id), entry] }));
  },

  requestFocusForHabit(habitId) {
    const habit = get().habits.find((h) => h.id === habitId);
    if (!habit) return;
    eventBus.emit('habit:start_focus_requested', {
      habitId,
      targetMinutes: habit.targetValue || 30,
    });
  },
}));
