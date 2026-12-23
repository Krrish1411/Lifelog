import type { CalendarEvent, Task } from '../db/types';

export interface ParsedIcsEvent {
  title: string;
  description?: string;
  location?: string;
  startAt: number;
  endAt: number;
  allDay: boolean;
  icsUid: string;
}

export interface IcsParseResult {
  events: ParsedIcsEvent[];
  errors: string[];
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function unescapeIcsText(raw: string): string {
  return raw
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\');
}

function foldIcsLine(line: string): string {
  if (line.length <= 75) return line;
  const parts: string[] = [];
  parts.push(line.slice(0, 75));
  let offset = 75;
  while (offset < line.length) {
    parts.push(` ${line.slice(offset, offset + 74)}`);
    offset += 74;
  }
  return parts.join('\r\n');
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatUtcDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}`;
}

function formatUtcDateTime(ms: number): string {
  const d = new Date(ms);
  return `${formatUtcDate(ms)}T${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}${pad2(d.getUTCSeconds())}Z`;
}

function parseIcsDate(raw: string, isValueDate: boolean): { ms: number; allDay: boolean } | null {
  const clean = raw.trim();
  const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(clean);
  if (isValueDate || dateOnly) {
    const m = dateOnly;
    if (!m) return null;
    const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return Number.isFinite(ms) ? { ms, allDay: true } : null;
  }
  const dt = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/.exec(clean);
  if (!dt) return null;
  const [, y, mo, da, h, mi, s, z] = dt;
  const ms = z
    ? Date.UTC(Number(y), Number(mo) - 1, Number(da), Number(h), Number(mi), Number(s))
    : new Date(Number(y), Number(mo) - 1, Number(da), Number(h), Number(mi), Number(s)).getTime();
  return Number.isFinite(ms) ? { ms, allDay: false } : null;
}

/** Exports CalendarEvents and optional scheduled Tasks into RFC 5545 .ics text. */
export function exportEventsToIcs(events: CalendarEvent[], scheduledTasks: Task[] = []): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LifeLog OS//EN',
    'CALSCALE:GREGORIAN',
  ];
  const dtStamp = formatUtcDateTime(Date.now());

  const pushVevent = (ev: {
    uid: string;
    title: string;
    description?: string;
    location?: string;
    startAt: number;
    endAt: number;
    allDay: boolean;
  }) => {
    lines.push('BEGIN:VEVENT');
    lines.push(foldIcsLine(`UID:${escapeIcsText(ev.uid)}`));
    lines.push(`DTSTAMP:${dtStamp}`);
    if (ev.allDay) {
      lines.push(`DTSTART;VALUE=DATE:${formatUtcDate(ev.startAt)}`);
      const endMs = ev.endAt > ev.startAt ? ev.endAt : ev.startAt + 86_400_000;
      lines.push(`DTEND;VALUE=DATE:${formatUtcDate(endMs)}`);
    } else {
      lines.push(`DTSTART:${formatUtcDateTime(ev.startAt)}`);
      lines.push(`DTEND:${formatUtcDateTime(Math.max(ev.startAt + 60_000, ev.endAt))}`);
    }
    lines.push(foldIcsLine(`SUMMARY:${escapeIcsText(ev.title)}`));
    if (ev.description) lines.push(foldIcsLine(`DESCRIPTION:${escapeIcsText(ev.description)}`));
    if (ev.location) lines.push(foldIcsLine(`LOCATION:${escapeIcsText(ev.location)}`));
    lines.push('END:VEVENT');
  };

  for (const event of events) {
    if (event.deletedAt !== null) continue;
    pushVevent({
      uid: event.icsUid ?? `${event.id}@lifelog.local`,
      title: event.title,
      description: event.description,
      location: event.location,
      startAt: event.startAt,
      endAt: event.endAt,
      allDay: event.allDay,
    });
  }

  for (const task of scheduledTasks) {
    if (task.deletedAt !== null || task.scheduledStart === null) continue;
    const endAt = task.scheduledEnd ?? task.scheduledStart + (task.estimatedMinutes ?? 30) * 60_000;
    pushVevent({
      uid: `${task.id}@lifelog.local`,
      title: task.title,
      description: task.descriptionMd || undefined,
      startAt: task.scheduledStart,
      endAt,
      allDay: false,
    });
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

/** Parses RFC 5545 .ics text offline with line unfolding and graceful error handling. */
export function parseIcsToEvents(icsText: string): IcsParseResult {
  const events: ParsedIcsEvent[] = [];
  const errors: string[] = [];
  if (!icsText || typeof icsText !== 'string' || !icsText.includes('BEGIN:VCALENDAR')) {
    return { events: [], errors: ['Invalid iCalendar file: missing BEGIN:VCALENDAR header.'] };
  }

  const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
  const rawLines = unfolded.split(/\r?\n/);

  let inEvent = false;
  let fields: Record<string, { value: string; params: string }> = {};
  let eventIndex = 0;

  for (const line of rawLines) {
    if (!line.trim()) continue;
    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      fields = {};
      eventIndex++;
      continue;
    }
    if (line === 'END:VEVENT') {
      inEvent = false;
      const startField = fields.DTSTART;
      const startParsed = startField
        ? parseIcsDate(startField.value, startField.params.includes('VALUE=DATE'))
        : null;
      if (!startParsed) {
        errors.push(`Event #${eventIndex}: missing or invalid DTSTART.`);
        continue;
      }
      const endField = fields.DTEND;
      const endParsed = endField
        ? parseIcsDate(endField.value, endField.params.includes('VALUE=DATE') || startParsed.allDay)
        : null;
      const defaultDuration = startParsed.allDay ? 86_400_000 : 30 * 60_000;
      const endAt = endParsed && endParsed.ms > startParsed.ms ? endParsed.ms : startParsed.ms + defaultDuration;
      const title = fields.SUMMARY ? unescapeIcsText(fields.SUMMARY.value) : 'Untitled Event';
      const uid = fields.UID?.value ? unescapeIcsText(fields.UID.value) : `ics_${startParsed.ms}_${eventIndex}`;
      events.push({
        title,
        description: fields.DESCRIPTION ? unescapeIcsText(fields.DESCRIPTION.value) : undefined,
        location: fields.LOCATION ? unescapeIcsText(fields.LOCATION.value) : undefined,
        startAt: startParsed.ms,
        endAt,
        allDay: startParsed.allDay,
        icsUid: uid,
      });
      continue;
    }
    if (!inEvent) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const left = line.slice(0, colonIdx);
    const value = line.slice(colonIdx + 1);
    const semiIdx = left.indexOf(';');
    const name = (semiIdx === -1 ? left : left.slice(0, semiIdx)).toUpperCase();
    const params = semiIdx === -1 ? '' : left.slice(semiIdx + 1).toUpperCase();
    fields[name] = { value, params };
  }

  return { events, errors };
}
