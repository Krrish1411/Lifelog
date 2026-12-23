import { describe, expect, it } from 'vitest';
import type { CalendarEvent } from '../../db/types';
import { exportEventsToIcs, parseIcsToEvents } from '../icsCodec';

const NOW = Date.UTC(2026, 11, 23, 9, 0, 0);

function makeEvent(overrides: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    id: 'cal_test_1',
    schemaVersion: 1,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
    title: 'Design Sync, Phase 5; Review',
    description: 'Line 1\nLine 2 with a very long sentence to verify RFC 5545 line folding across 75 characters cleanly.',
    location: 'Room A, Floor 2',
    startAt: NOW,
    endAt: NOW + 60 * 60_000,
    allDay: false,
    colorHex: '#6366F1',
    recurrence: null,
    tagIds: [],
    icsUid: 'uid-sync-1@lifelog.local',
    ...overrides,
  };
}

describe('icsCodec', () => {
  it('round-trips escaped special characters, long folded descriptions, and preserves UID', () => {
    const original = makeEvent();
    const ics = exportEventsToIcs([original]);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('PRODID:-//LifeLog OS//EN');

    const parsed = parseIcsToEvents(ics);
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.events).toHaveLength(1);
    const ev = parsed.events[0];
    expect(ev.icsUid).toBe(original.icsUid);
    expect(ev.title).toBe(original.title);
    expect(ev.description).toBe(original.description);
    expect(ev.location).toBe(original.location);
    expect(ev.startAt).toBe(original.startAt);
    expect(ev.endAt).toBe(original.endAt);
    expect(ev.allDay).toBe(false);
  });

  it('supports all-day VALUE=DATE events', () => {
    const dayStart = Date.UTC(2026, 11, 25);
    const allDay = makeEvent({
      id: 'cal_holiday',
      title: 'Holiday',
      description: undefined,
      location: undefined,
      startAt: dayStart,
      endAt: dayStart + 86_400_000,
      allDay: true,
      icsUid: 'holiday-2026@lifelog.local',
    });
    const parsed = parseIcsToEvents(exportEventsToIcs([allDay]));
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.events[0].allDay).toBe(true);
    expect(parsed.events[0].startAt).toBe(dayStart);
    expect(parsed.events[0].endAt).toBe(dayStart + 86_400_000);
  });

  it('returns graceful errors on malformed .ics text without throwing', () => {
    const badHeader = parseIcsToEvents('not an ics file');
    expect(badHeader.events).toHaveLength(0);
    expect(badHeader.errors.length).toBeGreaterThan(0);

    const badDate = parseIcsToEvents('BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:Broken\r\nDTSTART:INVALID\r\nEND:VEVENT\r\nEND:VCALENDAR');
    expect(badDate.events).toHaveLength(0);
    expect(badDate.errors[0]).toContain('DTSTART');
  });
});
