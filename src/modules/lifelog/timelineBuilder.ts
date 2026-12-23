import type {
  CalendarEvent,
  FocusSession,
  Habit,
  HabitLogEntry,
  LifeLogEntry,
  Note,
  Task,
} from '../../core/db/types';
import { toLocalDateKey } from '../../core/utils/dateKeys';

export type TimelineItemKind =
  | 'task'
  | 'focus'
  | 'habit'
  | 'calendar'
  | 'note'
  | 'sleep'
  | 'mood_energy'
  | 'quick_event'
  | 'context_tag';

export type TimelineOrigin = 'passive' | 'manual';

export interface TimelineItem {
  id: string;
  kind: TimelineItemKind;
  origin: TimelineOrigin;
  timestamp: number;
  title: string;
  subtitle?: string;
  sensitive?: boolean;
  entityId: string;
  targetRoute: 'tasks' | 'focus' | 'habits' | 'calendar' | 'notes' | 'lifelog';
  colorHex?: string;
}

export interface TimelineBuilderInput {
  dateKey: string;
  tasks: Task[];
  focusSessions: FocusSession[];
  habits: Habit[];
  habitLogs: HabitLogEntry[];
  calendarEvents: CalendarEvent[];
  notes: Note[];
  lifeLogs: LifeLogEntry[];
}

function fmtMin(sec: number): string {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
}

function stripMdSnippet(md: string, maxLen = 140): string {
  const clean = md
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/[#>*_`[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen).trim()}…` : clean;
}

/**
 * Pure passive + manual LifeLog timeline aggregator for a single local dateKey.
 * Strictly zero GPS / location coordinates.
 */
export function buildDayTimeline(input: TimelineBuilderInput): TimelineItem[] {
  const { dateKey, tasks, focusSessions, habits, habitLogs, calendarEvents, notes, lifeLogs } = input;
  const items: TimelineItem[] = [];
  const habitById = new Map(habits.map((h) => [h.id, h]));

  for (const t of tasks) {
    if (t.deletedAt !== null || t.status !== 'done' || !t.completedAt) continue;
    if (toLocalDateKey(new Date(t.completedAt)) !== dateKey) continue;
    items.push({
      id: `tl_tsk_${t.id}`,
      kind: 'task',
      origin: 'passive',
      timestamp: t.completedAt,
      title: t.title,
      subtitle: t.actualFocusSeconds >= 60 ? `Completed • ${fmtMin(t.actualFocusSeconds)} focus` : 'Task completed',
      entityId: t.id,
      targetRoute: 'tasks',
      colorHex: '#10B981',
    });
  }

  for (const s of focusSessions) {
    if (s.deletedAt !== null || s.dateKey !== dateKey) continue;
    const label = s.taskSnapshotTitle ?? s.projectSnapshotName ?? 'Focus Session';
    const pauseNote = s.totalPauseSec >= 60 ? ` • ${fmtMin(s.totalPauseSec)} pause` : '';
    items.push({
      id: `tl_foc_${s.id}`,
      kind: 'focus',
      origin: 'passive',
      timestamp: s.startedAt,
      title: label,
      subtitle: `${fmtMin(s.netWorkSec)} net (${s.mode})${pauseNote}`,
      sensitive: Boolean(s.sessionNote),
      entityId: s.id,
      targetRoute: 'focus',
      colorHex: '#6366F1',
    });
  }

  for (const log of habitLogs) {
    if (log.deletedAt !== null || log.dateKey !== dateKey) continue;
    if (log.status !== 'completed' && log.status !== 'partial' && log.status !== 'relapsed') continue;
    const habit = habitById.get(log.habitId);
    const statusLabel =
      log.status === 'partial' ? 'Partial credit' : log.status === 'relapsed' ? 'Relapsed' : 'Completed';
    items.push({
      id: `tl_hlg_${log.id}`,
      kind: 'habit',
      origin: 'passive',
      timestamp: log.updatedAt || log.createdAt,
      title: habit ? habit.name : 'Habit check-in',
      subtitle: log.note ? `${statusLabel} • ${log.note}` : statusLabel,
      sensitive: Boolean(log.note),
      entityId: log.habitId,
      targetRoute: 'habits',
      colorHex: habit?.colorHex ?? '#F59E0B',
    });
  }

  for (const ev of calendarEvents) {
    if (ev.deletedAt !== null) continue;
    if (toLocalDateKey(new Date(ev.startAt)) !== dateKey) continue;
    items.push({
      id: `tl_cal_${ev.id}`,
      kind: 'calendar',
      origin: 'passive',
      timestamp: ev.startAt,
      title: ev.title,
      subtitle: ev.location ? `Event • ${ev.location}` : ev.allDay ? 'All-day event' : 'Calendar event',
      sensitive: Boolean(ev.description),
      entityId: ev.id,
      targetRoute: 'calendar',
      colorHex: ev.colorHex,
    });
  }

  for (const note of notes) {
    if (note.deletedAt !== null || note.dateKey !== dateKey) continue;
    const snippet = stripMdSnippet(note.contentMd);
    items.push({
      id: `tl_not_${note.id}`,
      kind: 'note',
      origin: 'passive',
      timestamp: note.updatedAt,
      title: note.title,
      subtitle: snippet || 'Daily Note entry',
      sensitive: true,
      entityId: note.id,
      targetRoute: 'notes',
      colorHex: '#8B5CF6',
    });
  }

  for (const entry of lifeLogs) {
    if (entry.deletedAt !== null || entry.dateKey !== dateKey) continue;
    if (entry.category === 'sleep') {
      const dur = entry.sleepDurationMin ? `${Math.floor(entry.sleepDurationMin / 60)}h ${entry.sleepDurationMin % 60}m` : '';
      items.push({
        id: `tl_log_${entry.id}`,
        kind: 'sleep',
        origin: 'manual',
        timestamp: entry.timestamp,
        title: entry.text?.trim() || (entry.wakeAt ? 'Woke up' : 'Sleep check-in'),
        subtitle: dur ? `Sleep duration: ${dur}` : undefined,
        sensitive: true,
        entityId: entry.id,
        targetRoute: 'lifelog',
        colorHex: '#0EA5E9',
      });
    } else if (entry.category === 'mood_energy') {
      const parts: string[] = [];
      if (entry.moodScore) parts.push(`Mood ${entry.moodScore}/5`);
      if (entry.energyScore) parts.push(`Energy ${entry.energyScore}/5`);
      items.push({
        id: `tl_log_${entry.id}`,
        kind: 'mood_energy',
        origin: 'manual',
        timestamp: entry.timestamp,
        title: parts.join(' • ') || 'Mood & Energy',
        subtitle: entry.text?.trim() || undefined,
        sensitive: true,
        entityId: entry.id,
        targetRoute: 'lifelog',
        colorHex: '#EC4899',
      });
    } else if (entry.category === 'context_tag') {
      items.push({
        id: `tl_log_${entry.id}`,
        kind: 'context_tag',
        origin: 'manual',
        timestamp: entry.timestamp,
        title: entry.contextLabel || 'Context',
        subtitle: 'Manual context tag',
        sensitive: true,
        entityId: entry.id,
        targetRoute: 'lifelog',
        colorHex: '#14B8A6',
      });
    } else {
      items.push({
        id: `tl_log_${entry.id}`,
        kind: 'quick_event',
        origin: 'manual',
        timestamp: entry.timestamp,
        title: entry.text?.trim() || 'Quick moment',
        sensitive: true,
        entityId: entry.id,
        targetRoute: 'lifelog',
        colorHex: '#64748B',
      });
    }
  }

  return items.sort((a, b) => b.timestamp - a.timestamp);
}
