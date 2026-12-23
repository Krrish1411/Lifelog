import { Scissors } from 'lucide-react';
import type { FocusSession } from '../../../core/db/types';
import { formatTimerClock } from '../../../core/focus/focusEngine';
import { toLocalDateKey } from '../../../core/utils/dateKeys';
import { useFocusStore } from '../../../stores/useFocusStore';
import { useTaskStore } from '../../../stores/useTaskStore';

interface RecentFocusListProps {
  onTrim: (session: FocusSession) => void;
}

export function RecentFocusList({ onTrim }: RecentFocusListProps) {
  const sessions = useFocusStore((s) => s.sessions);
  const attachTarget = useFocusStore((s) => s.attachTargetToFreeSession);
  const tasks = useTaskStore((s) => s.tasks);

  const todayKey = toLocalDateKey();
  const todaySessions = sessions.filter((s) => s.deletedAt === null && s.dateKey === todayKey);
  const activeTasks = tasks.filter((t) => t.deletedAt === null && t.status !== 'cancelled');

  return (
    <section className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Today&apos;s Focus Sessions</h2>
        <span className="text-xs text-[var(--ink-muted)] tabular-nums">
          {todaySessions.length} session{todaySessions.length === 1 ? '' : 's'}
        </span>
      </div>

      {todaySessions.length === 0 ? (
        <p className="text-xs text-[var(--ink-muted)] py-3">
          No sessions logged today yet. Start a timer or add a manual session.
        </p>
      ) : (
        <div className="space-y-2">
          {todaySessions.map((s) => {
            const label = s.taskSnapshotTitle ?? (s.linkedHabitId ? 'Linked Habit' : 'Free Focus');
            const isFree = !s.linkedTaskId && !s.linkedHabitId && !s.taskSnapshotTitle;
            return (
              <div
                key={s.id}
                className="flex items-center justify-between flex-wrap gap-2 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--canvas)] px-3 py-2.5"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-xs font-medium truncate">{label}</p>
                    <span className="rounded-[var(--radius-pill)] bg-[var(--surface-2)] px-1.5 py-0.5 text-[10px] capitalize text-[var(--ink-muted)]">
                      {s.mode}
                    </span>
                    {s.manualEntry && (
                      <span className="rounded-[var(--radius-pill)] bg-[var(--surface-2)] px-1.5 py-0.5 text-[10px] text-[var(--ink-muted)]">
                        Manual
                      </span>
                    )}
                    {s.aborted && (
                      <span className="rounded-[var(--radius-pill)] bg-[var(--surface-2)] px-1.5 py-0.5 text-[10px] text-[var(--status-warning)]">
                        Attempt
                      </span>
                    )}
                  </div>
                  <div className="flex items-center flex-wrap gap-2 text-[11px] tabular-nums">
                    <span className="text-[var(--accent)] font-medium">Work {formatTimerClock(s.netWorkSec)}</span>
                    <span className="text-[var(--status-warning)]">Pause {formatTimerClock(s.totalPauseSec)}</span>
                    <span className="text-[var(--ink-muted)]">Break {formatTimerClock(s.totalBreakSec)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {isFree && activeTasks.length > 0 && (
                    <select
                      aria-label="Link session to task"
                      defaultValue=""
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val.startsWith('tsk_')) {
                          void attachTarget(s.id, val as `tsk_${string}`);
                        }
                      }}
                      className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2 py-1 text-[11px]"
                    >
                      <option value="">Link task...</option>
                      {activeTasks.slice(0, 30).map((t) => (
                        <option key={t.id} value={t.id}>{t.title}</option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={() => onTrim(s)}
                    aria-label="Trim session"
                    className="inline-flex items-center gap-1 rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-2 py-1 text-[11px] text-[var(--ink-secondary)] hover:bg-[var(--surface-2)]"
                  >
                    <Scissors className="w-3 h-3" />
                    <span>Trim</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
