import { create } from 'zustand';
import type { CalendarEvent, RecurrenceRule, ReminderTrigger } from '../core/db/types';
import { getAllEncrypted, putEncrypted } from '../core/db/vaultDb';
import { eventBus } from '../core/events/eventBus';
import {
  selectRolling14DayWindow,
  syncRollingNotifications,
} from '../core/notifications/rollingNotificationScheduler';
import { createEntityId } from '../core/utils/ids';
import { useVaultStore } from './useVaultStore';

export interface CreateCalendarEventInput {
  title: string;
  description?: string;
  startAt: number;
  endAt: number;
  allDay?: boolean;
  colorHex?: string;
  location?: string;
  recurrence?: RecurrenceRule | null;
  tagIds?: `tag_${string}`[];
  icsUid?: string;
}

export interface CreateReminderInput {
  entityType: ReminderTrigger['entityType'];
  entityId: string;
  triggerAt: number;
  offsetMinutes?: number | null;
  label?: string;
}

interface CalendarState {
  events: CalendarEvent[];
  reminders: ReminderTrigger[];
  scheduledCount: number;
  hydrated: boolean;
  hydrate: (dek: CryptoKey) => Promise<void>;
  resetInMemory: () => void;
  addEvent: (input: CreateCalendarEventInput) => Promise<CalendarEvent>;
  updateEvent: (eventId: `cal_${string}`, patch: Partial<CalendarEvent>) => Promise<void>;
  deleteEvent: (eventId: `cal_${string}`) => Promise<void>;
  upsertImportedEvents: (imported: CreateCalendarEventInput[]) => Promise<{ added: number; updated: number }>;
  addReminder: (input: CreateReminderInput) => Promise<ReminderTrigger>;
  snoozeReminder: (reminderId: `rem_${string}`, minutes?: number) => Promise<void>;
  dismissReminder: (reminderId: `rem_${string}`) => Promise<void>;
  deleteReminder: (reminderId: `rem_${string}`) => Promise<void>;
  resyncNotifications: () => Promise<number>;
}

const getDek = () => useVaultStore.getState().dek;

export const useCalendarStore = create<CalendarState>((set, get) => ({
  events: [],
  reminders: [],
  scheduledCount: 0,
  hydrated: false,

  async hydrate(dek) {
    const [events, reminders] = await Promise.all([
      getAllEncrypted<CalendarEvent>(dek, 'calendar_events', false),
      getAllEncrypted<ReminderTrigger>(dek, 'reminders', false),
    ]);
    events.sort((a, b) => a.startAt - b.startAt);
    const scheduledCount = selectRolling14DayWindow(reminders, Date.now()).length;
    set({ events, reminders, scheduledCount, hydrated: true });
    void get().resyncNotifications();
  },

  resetInMemory() {
    set({ events: [], reminders: [], scheduledCount: 0, hydrated: false });
  },

  async addEvent(input) {
    const now = Date.now();
    const event: CalendarEvent = {
      id: createEntityId('cal'),
      schemaVersion: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      title: input.title.trim() || 'Untitled Event',
      description: input.description?.trim() || undefined,
      startAt: input.startAt,
      endAt: Math.max(input.startAt + 5 * 60_000, input.endAt),
      allDay: Boolean(input.allDay),
      colorHex: input.colorHex ?? '#6366F1',
      location: input.location?.trim() || undefined,
      recurrence: input.recurrence ?? null,
      tagIds: input.tagIds ?? [],
      icsUid: input.icsUid,
    };
    const dek = getDek();
    if (dek) await putEncrypted(dek, 'calendar_events', event);
    set((s) => ({ events: [...s.events, event].sort((a, b) => a.startAt - b.startAt) }));
    eventBus.emit('data:mutated', { storeName: 'calendar_events', entityId: event.id, action: 'upsert' });
    eventBus.emit('reminders:resync_needed', { reason: 'event_created' });
    return event;
  },

  async updateEvent(eventId, patch) {
    const existing = get().events.find((e) => e.id === eventId);
    if (!existing) return;
    const next: CalendarEvent = { ...existing, ...patch, updatedAt: Date.now() };
    const dek = getDek();
    if (dek) await putEncrypted(dek, 'calendar_events', next);
    set((s) => ({
      events: s.events.map((e) => (e.id === eventId ? next : e)).sort((a, b) => a.startAt - b.startAt),
    }));
    eventBus.emit('data:mutated', { storeName: 'calendar_events', entityId: eventId, action: 'upsert' });
    eventBus.emit('reminders:resync_needed', { reason: 'event_updated' });
  },

  async deleteEvent(eventId) {
    const existing = get().events.find((e) => e.id === eventId);
    if (!existing) return;
    const now = Date.now();
    const dek = getDek();
    if (dek) await putEncrypted(dek, 'calendar_events', { ...existing, deletedAt: now, updatedAt: now });
    set((s) => ({ events: s.events.filter((e) => e.id !== eventId) }));
    eventBus.emit('data:mutated', { storeName: 'calendar_events', entityId: eventId, action: 'delete' });
    eventBus.emit('reminders:resync_needed', { reason: 'event_deleted' });
  },

  async upsertImportedEvents(imported) {
    let added = 0;
    let updated = 0;
    for (const item of imported) {
      const existing = item.icsUid ? get().events.find((e) => e.icsUid === item.icsUid) : undefined;
      if (existing) {
        await get().updateEvent(existing.id, {
          title: item.title,
          description: item.description,
          startAt: item.startAt,
          endAt: item.endAt,
          allDay: Boolean(item.allDay),
          location: item.location,
        });
        updated++;
      } else {
        await get().addEvent(item);
        added++;
      }
    }
    return { added, updated };
  },

  async addReminder(input) {
    const now = Date.now();
    const reminder: ReminderTrigger = {
      id: createEntityId('rem'),
      schemaVersion: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      entityType: input.entityType,
      entityId: input.entityId,
      triggerAt: input.triggerAt,
      offsetMinutes: input.offsetMinutes ?? null,
      label: input.label?.trim() || undefined,
      firedAt: null,
      snoozedUntil: null,
      dismissed: false,
    };
    const dek = getDek();
    if (dek) await putEncrypted(dek, 'reminders', reminder);
    set((s) => ({ reminders: [...s.reminders, reminder] }));
    eventBus.emit('data:mutated', { storeName: 'reminders', entityId: reminder.id, action: 'upsert' });
    eventBus.emit('reminders:resync_needed', { reason: 'reminder_added' });
    return reminder;
  },

  async snoozeReminder(reminderId, minutes = 15) {
    const existing = get().reminders.find((r) => r.id === reminderId);
    if (!existing) return;
    const now = Date.now();
    const next: ReminderTrigger = {
      ...existing,
      snoozedUntil: now + minutes * 60_000,
      dismissed: false,
      updatedAt: now,
    };
    const dek = getDek();
    if (dek) await putEncrypted(dek, 'reminders', next);
    set((s) => ({ reminders: s.reminders.map((r) => (r.id === reminderId ? next : r)) }));
    eventBus.emit('reminders:resync_needed', { reason: 'reminder_snoozed' });
  },

  async dismissReminder(reminderId) {
    const existing = get().reminders.find((r) => r.id === reminderId);
    if (!existing) return;
    const next: ReminderTrigger = { ...existing, dismissed: true, updatedAt: Date.now() };
    const dek = getDek();
    if (dek) await putEncrypted(dek, 'reminders', next);
    set((s) => ({ reminders: s.reminders.map((r) => (r.id === reminderId ? next : r)) }));
    eventBus.emit('reminders:resync_needed', { reason: 'reminder_dismissed' });
  },

  async deleteReminder(reminderId) {
    const existing = get().reminders.find((r) => r.id === reminderId);
    if (!existing) return;
    const now = Date.now();
    const dek = getDek();
    if (dek) await putEncrypted(dek, 'reminders', { ...existing, deletedAt: now, updatedAt: now });
    set((s) => ({ reminders: s.reminders.filter((r) => r.id !== reminderId) }));
    eventBus.emit('reminders:resync_needed', { reason: 'reminder_deleted' });
  },

  async resyncNotifications() {
    const count = await syncRollingNotifications(get().reminders, Date.now());
    set({ scheduledCount: count });
    return count;
  },
}));
