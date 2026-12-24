import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { CalendarEvent, FocusSession, Habit, Task } from '../../../core/db/types';
import { toLocalDateKey } from '../../../core/utils/dateKeys';

const HOUR_PX = 48;
const HOURS = Array.from({ length: 24 }, (_, i) => i);

interface TimeBlockGridProps {
  days: Date[];
  events: CalendarEvent[];
  tasks: Task[];
  focusSessions: FocusSession[];
  habits: Habit[];
  showHabits: boolean;
  plannedVsActual: boolean;
  onMoveTask: (taskId: `tsk_${string}`, startMs: number, endMs: number) => void;
  onMoveEvent: (eventId: `cal_${string}`, startMs: number, endMs: number) => void;
  onEditEvent: (event: CalendarEvent) => void;
  onSelectTask: (taskId: `tsk_${string}`) => void;
  onDropNewSlot: (day: Date, startMinutes: number) => void;
}

interface DragState {
  kind: 'task' | 'event';
  mode: 'move' | 'resize';
  id: string;
  originY: number;
  origStartMs: number;
  origEndMs: number;
}

function snapMinutes(rawMin: number, fine: boolean): number {
  const step = fine ? 5 : 15;
  return Math.max(0, Math.min(23 * 60 + 55, Math.round(rawMin / step) * step));
}

function dayStartMs(day: Date): number {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, 0, 0, 0).getTime();
}

function minutesSinceMidnight(ms: number): number {
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes();
}

export function TimeBlockGrid({
  days,
  events,
  tasks,
  focusSessions,
  habits,
  showHabits,
  plannedVsActual,
  onMoveTask,
  onMoveEvent,
  onEditEvent,
  onSelectTask,
  onDropNewSlot,
}: TimeBlockGridProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [drag, setDrag] = useState<DragState | null>(null);
  const didDragRef = useRef(false);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const todayKey = toLocalDateKey(new Date(nowMs));
  const nowMinutes = minutesSinceMidnight(nowMs);
  const hasAllDay = days.some((d) => {
    const key = toLocalDateKey(d);
    return events.some((ev) => ev.deletedAt === null && ev.allDay && toLocalDateKey(new Date(ev.startAt)) === key);
  });

  const beginDrag = (e: ReactPointerEvent, state: DragState) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    didDragRef.current = false;
    setDrag(state);
  };

  const finishDrag = (e: ReactPointerEvent) => {
    if (!drag) return;
    if (Math.abs(e.clientY - drag.originY) > 4) didDragRef.current = true;
    const deltaMin = ((e.clientY - drag.originY) / HOUR_PX) * 60;
    const snappedDelta = snapMinutes(Math.abs(deltaMin), e.altKey || e.shiftKey) * Math.sign(deltaMin);
    const deltaMs = snappedDelta * 60_000;
    if (deltaMs !== 0) {
      const dayStart = dayStartMs(new Date(drag.origStartMs));
      const dayEnd = dayStart + 24 * 60 * 60_000;
      const dur = drag.origEndMs - drag.origStartMs;
      const nextStart =
        drag.mode === 'move'
          ? Math.max(dayStart, Math.min(dayEnd - dur, drag.origStartMs + deltaMs))
          : drag.origStartMs;
      const nextEnd =
        drag.mode === 'move'
          ? nextStart + dur
          : Math.min(dayEnd, Math.max(drag.origStartMs + 5 * 60_000, drag.origEndMs + deltaMs));
      if (drag.kind === 'task') {
        onMoveTask(drag.id as `tsk_${string}`, nextStart, nextEnd);
      } else {
        onMoveEvent(drag.id as `cal_${string}`, nextStart, nextEnd);
      }
    }
    setDrag(null);
  };

  return (
    <div className="flex-1 min-w-0 surface-card overflow-hidden">
      <div className="overflow-x-auto">
        <div style={{ minWidth: days.length >= 7 ? 760 : days.length === 3 ? 340 : 280 }}>
          <div className="grid border-b border-[var(--border-subtle)] bg-[var(--surface-2)]" style={{ gridTemplateColumns: `52px repeat(${days.length}, minmax(0, 1fr))` }}>
            <div />
            {days.map((day) => {
              const key = toLocalDateKey(day);
              const isToday = key === todayKey;
              return (
                <div key={key} className="px-2 py-2 text-center border-l border-[var(--border-subtle)]">
                  <p className="text-[10px] uppercase text-[var(--ink-muted)]">
                    {day.toLocaleDateString([], { weekday: 'short' })}
                  </p>
                  <p className={`text-xs font-semibold tabular-nums ${isToday ? 'text-[var(--accent)]' : ''}`}>
                    {day.getDate()}
                  </p>
                </div>
              );
            })}
          </div>

          {hasAllDay && (
            <div className="grid border-b border-[var(--border-subtle)] bg-[var(--surface-1)]" style={{ gridTemplateColumns: `52px repeat(${days.length}, minmax(0, 1fr))` }}>
              <div className="px-1 py-1.5 text-right text-[10px] text-[var(--ink-muted)] self-center">All day</div>
              {days.map((day) => {
                const key = toLocalDateKey(day);
                const allDayEvents = events.filter((ev) => ev.deletedAt === null && ev.allDay && toLocalDateKey(new Date(ev.startAt)) === key);
                return (
                  <div key={key} className="border-l border-[var(--border-subtle)] p-1 flex flex-col gap-1 min-w-0">
                    {allDayEvents.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => onEditEvent(ev)}
                        style={{
                          backgroundColor: `color-mix(in srgb, ${ev.colorHex} 14%, var(--surface-1))`,
                          borderColor: `color-mix(in srgb, ${ev.colorHex} 38%, var(--border-subtle))`,
                        }}
                        className="w-full text-left flex items-center gap-1.5 truncate rounded-[var(--radius-input)] border px-1.5 py-0.5 text-[10px] font-medium hover:opacity-90"
                      >
                        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: ev.colorHex }} />
                        <span className="truncate">{ev.title}</span>
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          )}

          <div className="max-h-[560px] overflow-y-auto relative">
            <div className="grid" style={{ gridTemplateColumns: `52px repeat(${days.length}, minmax(0, 1fr))`, height: HOUR_PX * 24 }}>
              <div className="relative bg-[var(--surface-1)]">
                {HOURS.map((h) => (
                  <div
                    key={h}
                    style={{ top: h * HOUR_PX, height: HOUR_PX }}
                    className="absolute inset-x-0 pr-1.5 text-right text-[10px] text-[var(--ink-muted)] tabular-nums"
                  >
                    {String(h).padStart(2, '0')}:00
                  </div>
                ))}
              </div>

              {days.map((day) => {
                const key = toLocalDateKey(day);
                const startOfDay = dayStartMs(day);
                const dayTasks = tasks.filter(
                  (t) => t.deletedAt === null && t.scheduledStart !== null && toLocalDateKey(new Date(t.scheduledStart)) === key,
                );
                const dayEvents = events.filter(
                  (ev) => ev.deletedAt === null && !ev.allDay && toLocalDateKey(new Date(ev.startAt)) === key,
                );
                const dayFocus = plannedVsActual
                  ? focusSessions.filter((s) => s.deletedAt === null && s.dateKey === key)
                  : [];
                const dayHabits = showHabits
                  ? habits.filter((h) => h.deletedAt === null && !h.archived && h.calendarStartMinutes != null)
                  : [];

                return (
                  <div
                    key={key}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const taskId = e.dataTransfer.getData('text/lifelog-task-id');
                      if (!taskId) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const rawMin = ((e.clientY - rect.top) / HOUR_PX) * 60;
                      const startMin = snapMinutes(rawMin, e.altKey || e.shiftKey);
                      const task = tasks.find((t) => t.id === taskId);
                      const durMs = (task?.estimatedMinutes ?? 30) * 60_000;
                      onMoveTask(taskId as `tsk_${string}`, startOfDay + startMin * 60_000, startOfDay + startMin * 60_000 + durMs);
                    }}
                    onDoubleClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const rawMin = ((e.clientY - rect.top) / HOUR_PX) * 60;
                      onDropNewSlot(day, snapMinutes(rawMin, e.altKey || e.shiftKey));
                    }}
                    className="relative border-l border-[var(--border-subtle)]"
                  >
                    {HOURS.map((h) => (
                      <div key={h} style={{ top: h * HOUR_PX, height: HOUR_PX }} className="absolute inset-x-0 border-t border-[var(--border-subtle)]/60 pointer-events-none" />
                    ))}

                    {key === todayKey && (
                      <div style={{ top: (nowMinutes / 60) * HOUR_PX }} className="absolute inset-x-0 border-t-2 border-[var(--status-danger)] z-20 pointer-events-none" />
                    )}

                    {dayHabits.map((habit) => {
                      const top = ((habit.calendarStartMinutes ?? 0) / 60) * HOUR_PX;
                      const height = Math.max(20, ((habit.calendarDurationMinutes ?? 20) / 60) * HOUR_PX);
                      return (
                        <div
                          key={habit.id}
                          style={{ top, height }}
                          className="absolute left-1 right-1 rounded border border-dashed border-[var(--status-warning)] bg-[var(--surface-2)]/70 px-1.5 py-0.5 text-[10px] text-[var(--ink-secondary)] truncate pointer-events-none"
                        >
                          {habit.name}
                        </div>
                      );
                    })}

                    {dayEvents.map((ev) => {
                      const startMin = minutesSinceMidnight(ev.startAt);
                      const durMin = Math.max(15, (ev.endAt - ev.startAt) / 60_000);
                      return (
                        <div
                          key={ev.id}
                          onPointerDown={(e) => beginDrag(e, { kind: 'event', mode: 'move', id: ev.id, originY: e.clientY, origStartMs: ev.startAt, origEndMs: ev.endAt })}
                          onPointerUp={finishDrag}
                          onPointerCancel={() => setDrag(null)}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (didDragRef.current) { didDragRef.current = false; return; }
                            onEditEvent(ev);
                          }}
                          style={{
                            top: (startMin / 60) * HOUR_PX,
                            height: Math.max(22, (durMin / 60) * HOUR_PX),
                            backgroundColor: `color-mix(in srgb, ${ev.colorHex} 14%, var(--surface-1))`,
                            borderColor: `color-mix(in srgb, ${ev.colorHex} 40%, var(--border-subtle))`,
                            width: plannedVsActual ? '48%' : undefined,
                          }}
                          className={`absolute left-1 ${plannedVsActual ? '' : 'right-1'} rounded-[var(--radius-input)] border px-1.5 py-0.5 text-[10px] cursor-pointer overflow-hidden z-10`}
                        >
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: ev.colorHex }} />
                            <p className="font-semibold truncate">{ev.title}</p>
                          </div>
                          <div
                            onPointerDown={(e) => beginDrag(e, { kind: 'event', mode: 'resize', id: ev.id, originY: e.clientY, origStartMs: ev.startAt, origEndMs: ev.endAt })}
                            onPointerUp={finishDrag}
                            onPointerCancel={() => setDrag(null)}
                            onClick={(e) => e.stopPropagation()}
                            className="absolute inset-x-0 bottom-0 h-1.5 cursor-ns-resize bg-[var(--ink-muted)]/30"
                          />
                        </div>
                      );
                    })}

                    {dayTasks.map((task) => {
                      const startMs = task.scheduledStart!;
                      const endMs = task.scheduledEnd ?? startMs + (task.estimatedMinutes ?? 30) * 60_000;
                      const startMin = minutesSinceMidnight(startMs);
                      const durMin = Math.max(15, (endMs - startMs) / 60_000);
                      return (
                        <div
                          key={task.id}
                          onPointerDown={(e) => beginDrag(e, { kind: 'task', mode: 'move', id: task.id, originY: e.clientY, origStartMs: startMs, origEndMs: endMs })}
                          onPointerUp={finishDrag}
                          onPointerCancel={() => setDrag(null)}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (didDragRef.current) { didDragRef.current = false; return; }
                            onSelectTask(task.id);
                          }}
                          style={{ top: (startMin / 60) * HOUR_PX, height: Math.max(24, (durMin / 60) * HOUR_PX), width: plannedVsActual ? '48%' : undefined }}
                          className={`absolute left-1 ${plannedVsActual ? '' : 'right-1'} rounded bg-[var(--accent-soft)] border border-[var(--accent)] px-1.5 py-0.5 text-[10px] text-[var(--accent)] cursor-grab overflow-hidden z-10`}
                        >
                          <p className="font-semibold truncate">{task.title}</p>
                          <div
                            onPointerDown={(e) => beginDrag(e, { kind: 'task', mode: 'resize', id: task.id, originY: e.clientY, origStartMs: startMs, origEndMs: endMs })}
                            onPointerUp={finishDrag}
                            onPointerCancel={() => setDrag(null)}
                            onClick={(e) => e.stopPropagation()}
                            className="absolute inset-x-0 bottom-0 h-1.5 cursor-ns-resize bg-[var(--accent)]/30"
                          />
                        </div>
                      );
                    })}

                    {dayFocus.map((session) => {
                      const startMin = minutesSinceMidnight(session.startedAt);
                      const durMin = Math.max(15, session.netWorkSec / 60);
                      return (
                        <div
                          key={session.id}
                          title={`${session.taskSnapshotTitle ?? 'Free Focus'} • ${Math.round(session.netWorkSec / 60)}m actual`}
                          style={{ top: (startMin / 60) * HOUR_PX, height: Math.max(20, (durMin / 60) * HOUR_PX), left: '51%', right: '4px' }}
                          className="absolute rounded bg-[var(--accent)]/20 border border-[var(--accent)]/60 px-1.5 py-0.5 text-[10px] text-[var(--ink-primary)] overflow-hidden z-10"
                        >
                          <p className="truncate font-medium">{Math.round(session.netWorkSec / 60)}m</p>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
