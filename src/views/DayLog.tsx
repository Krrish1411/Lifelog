import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  FileText,
  Flame,
  Moon,
  Sparkles,
  Zap,
} from "lucide-react";
import { useApp } from "../store";
import { useMinuteTick } from "../context/TimerTickContext";
import { decryptText } from "../utils/crypto";
import { getActiveVaultKey } from "../security/masterKey";
import { SessionTimelineBranch } from "../components/SessionTimelineBranch";
import {
  WEEKDAYS_SHORT,
  addDaysIso,
  fmtClock,
  fmtDayShort,
  fmtDur,
  fmtNoteName,
  fmtTimeRange,
  fmtTimeStr,
  getTaskMinutesForDay,
  isHabitScheduledOnDay,
  isSleepTask,
  isoDate,
  listDates,
  parseIso,
  parseTimeMinutes,
  sessionMinutes,
  streakStats,
  todayIso,
  weekStartIso,
} from "../utils/core";
import { requestDailyNote } from "../utils/nav";
import { Modal, cn } from "../components/ui";
import { ActionButton, EmptyState, PageHeader, Surface } from "../ui/primitives";
import { playHabitChime, playTimerToggleSound } from "../utils/audio";
import { triggerHaptic } from "../utils/native";
import { LIFE_LOG_CATEGORIES, LIFE_LOG_PROJECT_ID, type DayLog, type LifeLogCategory } from "../types";

const MOOD_PRESETS = ["Focused", "Calm", "Energized", "Steady", "Tired", "Stressed"] as const;

export function DayLogView() {
  const { state, set, setView, toast } = useApp();
  const minuteTick = useMinuteTick();
  const showLifeLog = state.settings.showLifeLogProject !== false;
  const today = todayIso();
  const [sel, setSel] = useState(today);
  const [weekStart, setWeekStart] = useState(weekStartIso(today));
  const [notePreview, setNotePreview] = useState<string | null>(null);
  const [standupModalOpen, setStandupModalOpen] = useState(false);
  const [copiedStandup, setCopiedStandup] = useState(false);

  const week = useMemo(() => listDates(weekStart, addDaysIso(weekStart, 6)), [weekStart]);

  const tracked = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of state.sessions) {
      if (s.mode === "break") continue;
      const key = isoDate(new Date(s.startedAt));
      map.set(key, (map.get(key) ?? 0) + sessionMinutes(s));
    }
    return map;
  }, [state.sessions, minuteTick]);

  const daySessions = useMemo(
    () => state.sessions.filter((s) => isoDate(new Date(s.startedAt)) === sel),
    [state.sessions, sel, minuteTick]
  );

  const dayDone = useMemo(
    () =>
      state.tasks.filter((t) => {
        if (!showLifeLog && t.projectId === LIFE_LOG_PROJECT_ID) return false;
        if (t.done && t.doneAt && isoDate(new Date(t.doneAt)) === sel) return true;
        return t.completions.some((c) => isoDate(new Date(c.at)) === sel);
      }),
    [state.tasks, sel, showLifeLog]
  );

  const byProject = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of daySessions) {
      if (s.mode === "break") continue;
      const t = s.taskId ? state.tasks.find((x) => x.id === s.taskId) : null;
      if (state.settings.showLifeLogProject === false && t?.projectId === LIFE_LOG_PROJECT_ID) continue;
      const pid = t?.projectId ?? "__unassigned";
      m.set(pid, (m.get(pid) ?? 0) + sessionMinutes(s));
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [daySessions, state.tasks, state.settings.showLifeLogProject, minuteTick]);

  const allCategories: LifeLogCategory[] = useMemo(
    () => [...LIFE_LOG_CATEGORIES, ...(state.settings.customLifeLogCategories ?? [])],
    [state.settings.customLifeLogCategories]
  );

  const dayLifeLogTasks = useMemo(() => {
    if (!showLifeLog) return [];
    return state.tasks.filter((t) => {
      if (t.projectId !== LIFE_LOG_PROJECT_ID) return false;
      if (getTaskMinutesForDay(t, sel) > 0) return true;
      return (
        t.due === sel ||
        (!t.due && isoDate(new Date(t.createdAt)) === sel) ||
        (t.done && t.doneAt && isoDate(new Date(t.doneAt)) === sel)
      );
    });
  }, [state.tasks, sel, showLifeLog]);

  const sleepTasks = useMemo(() => dayLifeLogTasks.filter((t) => isSleepTask(t)), [dayLifeLogTasks]);
  const routineTasks = useMemo(() => dayLifeLogTasks.filter((t) => !isSleepTask(t)), [dayLifeLogTasks]);

  const sleepMin = useMemo(
    () => (!showLifeLog ? 0 : state.tasks.filter((t) => isSleepTask(t)).reduce((a, t) => a + getTaskMinutesForDay(t, sel), 0)),
    [state.tasks, sel, showLifeLog]
  );
  const routineMin = useMemo(
    () =>
      !showLifeLog
        ? 0
        : state.tasks
            .filter((t) => t.projectId === LIFE_LOG_PROJECT_ID && !isSleepTask(t))
            .reduce((a, t) => a + getTaskMinutesForDay(t, sel), 0),
    [state.tasks, sel, showLifeLog]
  );

  const log = state.dayLogs[sel];
  const totalMin = tracked.get(sel) ?? 0;
  const focusSessions = daySessions.filter((s) => s.mode !== "break");
  const dayTotalLoggedMin = sleepMin + routineMin + totalMin;
  const dayPct = Math.min(100, Math.round((dayTotalLoggedMin / 1440) * 100));
  const unloggedMin = Math.max(0, 1440 - dayTotalLoggedMin);

  const patchDayLog = (patch: Partial<DayLog>) => {
    set((s) => {
      const prev = s.dayLogs[sel] ?? { energy: null, moodEmoji: null, mood: "", updatedAt: null };
      return {
        ...s,
        dayLogs: { ...s.dayLogs, [sel]: { ...prev, ...patch, updatedAt: Date.now() } },
      };
    });
  };

  useEffect(() => {
    let alive = true;
    setNotePreview(null);
    const note = state.notes.find((n) => n.daily && n.day === sel);
    if (!note) {
      setNotePreview("");
      return;
    }
    getActiveVaultKey()
      .then((k) => decryptText(k, note.blob))
      .then((text) => alive && setNotePreview(text.trim() || ""))
      .catch(() => alive && setNotePreview(""));
    return () => {
      alive = false;
    };
  }, [sel, state.notes]);

  const pickDay = (iso: string) => {
    setSel(iso);
    const ws = weekStartIso(iso);
    if (ws !== weekStart) setWeekStart(ws);
  };

  const isToday = sel === today;
  const maxProj = byProject.length ? byProject[0][1] : 1;
  const timeFmt = state.settings.timeFormat || "12h";

  const dayHabits = useMemo(
    () => state.habits.filter((h) => !h.archived && (isHabitScheduledOnDay(h, sel) || h.completions.includes(sel))),
    [state.habits, sel]
  );

  const toggleHabitOnDay = (habitId: string) => {
    const h = state.habits.find((x) => x.id === habitId);
    if (!h) return;
    const isDone = h.completions.includes(sel);
    triggerHaptic("light");
    if (!isDone) playHabitChime();
    else playTimerToggleSound(true);
    set((s) => ({
      ...s,
      habits: s.habits.map((item) => {
        if (item.id !== habitId) return item;
        const nextComp = isDone ? item.completions.filter((d) => d !== sel) : [...item.completions, sel];
        const nextCounts = { ...(item.dailyCounts ?? {}) };
        if (isDone) delete nextCounts[sel];
        else nextCounts[sel] = item.targetCount ?? 1;
        return { ...item, completions: nextComp, dailyCounts: nextCounts };
      }),
    }));
    toast(isDone ? `${h.name} unchecked for ${sel}` : `${h.name} completed`, isDone ? "warn" : "ok");
  };

  const unifiedTimeline = useMemo(() => {
    const events: {
      id: string;
      sortMin: number;
      timeLabel: string;
      kind: "session" | "task" | "habit";
      title: string;
      subtitle: string;
      color: string;
      noteQuote?: string;
      habitId?: string;
      habitDone?: boolean;
    }[] = [];

    for (const s of daySessions) {
      if (s.mode === "break") continue;
      const d = new Date(s.startedAt);
      const t = s.taskId ? state.tasks.find((x) => x.id === s.taskId) : null;
      const p = t ? state.projects.find((x) => x.id === t.projectId) : null;
      events.push({
        id: `ses-${s.id}`,
        sortMin: d.getHours() * 60 + d.getMinutes(),
        timeLabel: fmtClock(s.startedAt, timeFmt),
        kind: "session",
        title: t?.title ?? "Focus Session",
        subtitle: `${fmtDur(sessionMinutes(s))} · ${s.mode} · ${s.pauses.length} pause${s.pauses.length === 1 ? "" : "s"}`,
        color: p?.color ?? "var(--accent)",
        noteQuote: s.note,
      });
    }
    for (const t of dayDone) {
      const ts =
        t.done && t.doneAt && isoDate(new Date(t.doneAt)) === sel
          ? t.doneAt
          : t.completions.find((c) => isoDate(new Date(c.at)) === sel)?.at ?? t.createdAt;
      const d = new Date(ts);
      const p = state.projects.find((x) => x.id === t.projectId);
      events.push({
        id: `tsk-${t.id}`,
        sortMin: d.getHours() * 60 + d.getMinutes(),
        timeLabel: fmtClock(ts, timeFmt),
        kind: "task",
        title: t.title,
        subtitle: `Completed${p ? ` · ${p.name}` : ""}`,
        color: "var(--ok)",
      });
    }
    for (const h of dayHabits) {
      const done = h.completions.includes(sel);
      events.push({
        id: `hab-${h.id}`,
        sortMin: h.time ? parseTimeMinutes(h.time) : 8 * 60,
        timeLabel: h.time ? fmtTimeStr(h.time, timeFmt) : "Habit",
        kind: "habit",
        title: h.name,
        subtitle: done ? "Habit completed" : "Scheduled habit — tap to toggle",
        color: h.color,
        habitId: h.id,
        habitDone: done,
      });
    }
    return events.sort((a, b) => a.sortMin - b.sortMin);
  }, [daySessions, dayDone, dayHabits, state.tasks, state.projects, sel, timeFmt]);

  const generateStandupMarkdown = () => {
    const dateHeader = fmtDayShort(sel);
    const sleepSummary =
      sleepMin > 0 ? `${fmtDur(sleepMin)} (${sleepTasks.map((t) => t.title).join(", ") || "Logged sleep"})` : "None logged";
    const focusSummary =
      totalMin > 0 ? `${fmtDur(totalMin)} across ${focusSessions.length} session${focusSessions.length !== 1 ? "s" : ""}` : "No sessions tracked";
    const projectsList = byProject
      .map(([pid, min]) => `  - **${state.projects.find((x) => x.id === pid)?.name ?? "Unassigned"}**: ${fmtDur(min)}`)
      .join("\n");
    const completedTasksList = dayDone.length
      ? dayDone.map((t) => `- [x] **${t.title}** ${state.projects.find((x) => x.id === t.projectId)?.name ? `(#${state.projects.find((x) => x.id === t.projectId)!.name})` : ""}`).join("\n")
      : "- None logged yet";
    const habitsDone = state.habits.filter((h) => h.completions.includes(sel));
    const habitsList = habitsDone.length
      ? habitsDone.map((h) => `- [x] **${h.name}** (Streak: ${streakStats(h.completions).current}d)`).join("\n")
      : "- None completed";
    const routinesList = routineTasks.length
      ? routineTasks.map((r) => `- **${r.title}** (${fmtDur(r.durationMin || 0)})`).join("\n")
      : "- None";

    return `### Daily Standup — ${dateHeader} (${sel})
${showLifeLog ? `\n#### Sleep & Rest\n${sleepSummary}\n` : ""}
#### Deep Focus & Pomodoro
- **Total Tracked**: ${focusSummary}
${projectsList ? `**By Project**:\n${projectsList}\n` : ""}
#### Tasks Completed (${dayDone.length})
${completedTasksList}

${showLifeLog ? `#### Life Routines & Habits\n**Routines**:\n${routinesList}\n\n**Habits**:\n${habitsList}` : `#### Habits Kept\n${habitsList}`}

---
*Generated by LifeLog OS*`;
  };

  return (
    <div className="flex flex-col gap-5 w-full min-w-0">
      <PageHeader
        eyebrow={`${fmtDayShort(sel)}${isToday ? " · today" : ""}`}
        title={
          <span className="inline-flex items-baseline gap-3 flex-wrap">
            <span>Day log</span>
            <span className="font-sans rounded-[8px] border border-[var(--line)] bg-[var(--panel)] px-2.5 py-0.5 font-mono tabular-nums text-[12px] font-semibold text-[var(--accent)]">
              {fmtDur(showLifeLog ? dayTotalLoggedMin : totalMin)} logged
            </span>
          </span>
        }
        subtitle="An honest chronological receipt of focus blocks, finished tasks, habits, and energy."
        actions={
          <>
            <ActionButton variant="secondary" size="sm" onClick={() => setStandupModalOpen(true)}>
              <Sparkles size={13} className="text-[var(--warn)]" />
              <span className="hidden sm:inline">Daily standup</span>
            </ActionButton>
            <div className="flex items-center rounded-[10px] border border-[var(--line)] bg-[var(--panel)] p-0.5">
              <button
                type="button"
                onClick={() => pickDay(addDaysIso(sel, -1))}
                className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--mut)] hover:bg-[var(--panel2)] hover:text-[var(--text)] cursor-pointer"
                aria-label="Previous day"
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                onClick={() => pickDay(today)}
                className={cn(
                  "px-2.5 py-1 rounded-[8px] text-[12px] font-semibold cursor-pointer",
                  isToday ? "bg-[var(--panel2)] text-[var(--text)]" : "text-[var(--mut)] hover:text-[var(--text)]"
                )}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => pickDay(addDaysIso(sel, 1))}
                className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--mut)] hover:bg-[var(--panel2)] hover:text-[var(--text)] cursor-pointer"
                aria-label="Next day"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </>
        }
      />

      <Surface padding="sm" className="grid grid-cols-7 gap-1.5 w-full">
        {week.map((iso, i) => {
          const active = iso === sel;
          const hasWork = (tracked.get(iso) ?? 0) > 0;
          const hasLife =
            showLifeLog &&
            state.tasks.some(
              (t) => t.projectId === LIFE_LOG_PROJECT_ID && (t.due === iso || (t.done && t.doneAt && isoDate(new Date(t.doneAt)) === iso))
            );
          const dayDoneCount = state.tasks.filter(
            (t) =>
              (showLifeLog || t.projectId !== LIFE_LOG_PROJECT_ID) &&
              ((t.done && t.doneAt && isoDate(new Date(t.doneAt)) === iso) ||
                t.completions.some((c) => isoDate(new Date(c.at)) === iso))
          ).length;

          return (
            <button
              key={iso}
              type="button"
              onClick={() => pickDay(iso)}
              className={cn(
                "flex flex-col items-center gap-1 rounded-[10px] border px-1 sm:px-2 py-2 transition-colors min-w-0 cursor-pointer",
                active ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--panel2)]"
              )}
            >
              <span className={cn("text-[10px] font-semibold uppercase tracking-wider truncate", active ? "text-[var(--accent)]" : "text-[var(--mut)]")}>
                {WEEKDAYS_SHORT[i]}
              </span>
              <span
                className={cn(
                  "font-mono tabular-nums flex h-7 w-7 items-center justify-center rounded-[7px] text-[13px] font-semibold shrink-0",
                  iso === today ? "bg-[var(--accent)] text-[var(--on-accent)]" : active ? "text-[var(--accent)]" : "text-[var(--text)]"
                )}
              >
                {parseIso(iso).getDate()}
              </span>
              <span className="flex h-[8px] items-center gap-1">
                {hasWork && <span className="h-1.5 w-1.5 rounded-full bg-[var(--info)]" />}
                {hasLife && <span className="h-1.5 w-1.5 rounded-full bg-[var(--ok)]" />}
                {dayDoneCount > 0 && <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />}
              </span>
            </button>
          );
        })}
      </Surface>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 w-full min-w-0">
        {[
          { icon: Zap, k: "Deep focus", v: fmtDur(totalMin), sub: `${focusSessions.length} session${focusSessions.length !== 1 ? "s" : ""}`, hot: totalMin > 0 },
          ...(showLifeLog
            ? [
                {
                  icon: Moon,
                  k: "Sleep tracked",
                  v: fmtDur(sleepMin),
                  sub: sleepTasks[0]?.dueTime ? fmtTimeRange(sleepTasks[0].dueTime, sleepMin, timeFmt) : `${sleepTasks.length} log${sleepTasks.length !== 1 ? "s" : ""}`,
                  hot: sleepMin > 0,
                },
                { icon: Activity, k: "Life & routines", v: fmtDur(routineMin), sub: `${routineTasks.length} entr${routineTasks.length !== 1 ? "ies" : "y"}`, hot: routineMin > 0 },
              ]
            : [
                {
                  icon: Flame,
                  k: "Habits kept",
                  v: `${state.habits.filter((h) => h.completions.includes(sel)).length}/${dayHabits.length}`,
                  sub: "scheduled today",
                  hot: state.habits.some((h) => h.completions.includes(sel)),
                },
              ]),
          {
            icon: CheckCircle2,
            k: "Tasks done",
            v: String(dayDone.length),
            sub: showLifeLog ? `${dayLifeLogTasks.filter((t) => t.done).length} routines` : "completed",
            hot: dayDone.length > 0,
          },
        ].map((x) => {
          const Icon = x.icon;
          return (
            <Surface key={x.k} padding="sm" className="flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--mut)] truncate">{x.k}</span>
                <Icon size={15} strokeWidth={1.75} style={{ color: x.hot ? "var(--accent)" : "var(--mut)" }} className="shrink-0" />
              </div>
              <div className="font-mono tabular-nums text-[22px] font-semibold leading-none truncate" style={{ color: x.hot ? "var(--text)" : "var(--mut)" }}>
                {x.v}
              </div>
              <div className="font-mono tabular-nums text-[11px] text-[var(--mut)] truncate">{x.sub}</div>
            </Surface>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-12 items-start w-full min-w-0">
        {showLifeLog && (
          <Surface padding="md" className="lg:col-span-7 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[13.5px] font-semibold text-[var(--text)]">24h Day balance ({dayPct}% logged)</span>
              <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-[11.5px]">
                <span className="text-[var(--info)]">Sleep {fmtDur(sleepMin)}</span>
                <span className="text-[var(--accent)]">Focus {fmtDur(totalMin)}</span>
                <span className="text-[var(--ok)]">Routines {fmtDur(routineMin)}</span>
                <span className="text-[var(--mut)]">Free {fmtDur(unloggedMin)}</span>
              </div>
            </div>
            <div className="h-3 w-full rounded-[6px] overflow-hidden flex bg-[var(--panel2)] border border-[var(--line)]">
              {sleepMin > 0 && <div className="h-full bg-[var(--info)]" style={{ width: `${Math.min(100, (sleepMin / 1440) * 100)}%` }} />}
              {totalMin > 0 && <div className="h-full bg-[var(--accent)]" style={{ width: `${Math.min(100, (totalMin / 1440) * 100)}%` }} />}
              {routineMin > 0 && <div className="h-full bg-[var(--ok)]" style={{ width: `${Math.min(100, (routineMin / 1440) * 100)}%` }} />}
            </div>
            <p className="text-[11.5px] text-[var(--mut)]">
              All timestamps stay encrypted locally in SQLite and never leave this device unless you opt in to sync.
            </p>
          </Surface>
        )}

        <Surface padding="md" className={cn("flex flex-col gap-3", showLifeLog ? "lg:col-span-5" : "lg:col-span-12")}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[14.5px] font-semibold text-[var(--text)]">Mood &amp; energy check-in</h2>
              <p className="text-[11.5px] text-[var(--mut)]">{log?.energy ? `Recorded energy ${log.energy}/5` : "Rate how today felt"}</p>
            </div>
            {log?.mood && (
              <span className="rounded-[6px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-0.5 text-[11px] font-medium text-[var(--text)]">
                {log.mood}
              </span>
            )}
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => patchDayLog({ energy: n })}
                className={cn(
                  "h-9 rounded-[8px] border font-mono tabular-nums text-[12.5px] font-semibold transition-colors cursor-pointer",
                  log?.energy === n
                    ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                    : "border-[var(--line)] bg-[var(--bg)] text-[var(--mut)] hover:bg-[var(--panel2)] hover:text-[var(--text)]"
                )}
              >
                {n}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {MOOD_PRESETS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => patchDayLog({ mood: log?.mood === m ? "" : m })}
                className={cn(
                  "rounded-[8px] border px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer",
                  log?.mood === m
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "border-[var(--line)] bg-[var(--bg)] text-[var(--mut)] hover:bg-[var(--panel2)] hover:text-[var(--text)]"
                )}
              >
                {m}
              </button>
            ))}
          </div>
        </Surface>
      </div>

      <div className="grid gap-4 lg:grid-cols-12 w-full min-w-0">
        <Surface padding="md" className="lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
            <div className="flex items-center gap-2">
              <Clock size={15} className="text-[var(--accent)]" />
              <div>
                <h2 className="text-[15px] font-semibold text-[var(--text)]">Chronological daily receipt</h2>
                <p className="text-[11.5px] text-[var(--mut)]">Focus sessions, finished tasks, and habits in time order</p>
              </div>
            </div>
            <span className="rounded-[6px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-0.5 font-mono tabular-nums text-[11px] font-semibold text-[var(--mut)]">
              {unifiedTimeline.length} events
            </span>
          </div>

          {unifiedTimeline.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="Quiet day so far"
              description="Focus sessions, completed tasks, and habits will weave together chronologically here."
            />
          ) : (
            <div className="mt-4 flex max-h-[440px] flex-col gap-2.5 overflow-y-auto pr-1">
              {unifiedTimeline.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-start justify-between gap-3 rounded-[10px] border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5"
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <span className="mt-1.5 h-2 w-2 rounded-full shrink-0" style={{ background: ev.color }} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="font-mono tabular-nums text-[11px] font-semibold text-[var(--mut)] shrink-0">{ev.timeLabel}</span>
                        <span className="truncate text-[13px] font-semibold text-[var(--text)]">{ev.title}</span>
                        <span className="rounded-[6px] border border-[var(--line)] bg-[var(--panel2)] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[var(--mut)] shrink-0">
                          {ev.kind}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11.5px] text-[var(--mut)]">{ev.subtitle}</div>
                      {ev.noteQuote && (
                        <div className="mt-1.5 rounded-[8px] border border-[var(--line)] bg-[var(--panel2)] px-2.5 py-1.5 text-[12px] italic text-[var(--text)]">
                          “{ev.noteQuote}”
                        </div>
                      )}
                    </div>
                  </div>
                  {ev.kind === "habit" && ev.habitId && (
                    <button
                      type="button"
                      onClick={() => toggleHabitOnDay(ev.habitId!)}
                      className={cn(
                        "rounded-[8px] border px-2.5 py-1 text-[11px] font-semibold shrink-0 cursor-pointer transition-colors",
                        ev.habitDone ? "border-[var(--ok)] bg-[var(--panel2)] text-[var(--ok)]" : "border-[var(--line)] bg-[var(--panel)] text-[var(--mut)] hover:text-[var(--text)]"
                      )}
                    >
                      {ev.habitDone ? "Done" : "Mark done"}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Surface>

        <div className="lg:col-span-5 flex flex-col gap-4 min-w-0">
          <Surface padding="md">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
              <div>
                <h2 className="text-[15px] font-semibold text-[var(--text)]">Focus by project</h2>
                <p className="text-[11.5px] text-[var(--mut)]">Share of deep work time</p>
              </div>
              {totalMin > 0 && <span className="font-mono tabular-nums text-[12px] font-semibold text-[var(--accent)]">{fmtDur(totalMin)}</span>}
            </div>
            {byProject.length === 0 ? (
              <EmptyState icon={Zap} title="No focus recorded" description="Start a session from Focus or any task card and it will appear here." />
            ) : (
              <div className="mt-3 flex flex-col gap-2.5">
                {byProject.map(([pid, min]) => {
                  const p = state.projects.find((x) => x.id === pid);
                  const pName = pid === "__unassigned" ? "Quick Focus (No Task)" : p?.name ?? "Archived";
                  const pColor = pid === "__unassigned" ? "var(--accent)" : p?.color ?? "var(--mut)";
                  return (
                    <div key={pid} className="flex flex-col gap-1">
                      <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                        <span className="flex items-center gap-2 font-medium text-[var(--text)] truncate">
                          <span className="h-2 w-2 rounded-full shrink-0" style={{ background: pColor }} />
                          <span className="truncate">{pName}</span>
                        </span>
                        <span className="font-mono tabular-nums text-[12px] font-semibold text-[var(--text)] shrink-0">
                          {fmtDur(min)} <span className="text-[var(--mut)]">({Math.round((min / Math.max(1, totalMin)) * 100)}%)</span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-[6px] bg-[var(--panel2)]">
                        <div className="h-full rounded-[6px]" style={{ width: `${Math.max(4, (min / maxProj) * 100)}%`, background: pColor }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Surface>

          <Surface padding="md">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold text-[var(--text)] truncate">Daily note · {fmtNoteName(sel)}</h2>
                <p className="text-[11px] font-mono text-[var(--ok)]">AES-256 encrypted</p>
              </div>
              <ActionButton
                size="sm"
                variant="secondary"
                onClick={() => {
                  requestDailyNote(sel);
                  setView("notes");
                }}
              >
                <FileText size={13} /> Open note
              </ActionButton>
            </div>
            {notePreview === null ? (
              <div className="mt-3 text-[12.5px] text-[var(--mut)]">Decrypting note…</div>
            ) : notePreview === "" ? (
              <div className="mt-3 text-[12.5px] text-[var(--mut)]">No daily note written for this date yet. Open it in Notes to capture reflections.</div>
            ) : (
              <div className="mt-3 max-h-[190px] overflow-y-auto whitespace-pre-wrap rounded-[10px] border border-[var(--line)] bg-[var(--bg)] p-3 text-[13px] leading-relaxed text-[var(--text)]">
                {notePreview.slice(0, 700)}
                {notePreview.length > 700 ? "…" : ""}
              </div>
            )}
          </Surface>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 w-full min-w-0">
        <Surface padding="md">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
            <h2 className="text-[15px] font-semibold text-[var(--text)]">Session interval branches</h2>
            <ActionButton size="sm" variant="secondary" onClick={() => setView("focus")}>
              <Zap size={12} /> Focus
            </ActionButton>
          </div>
          {daySessions.length === 0 ? (
            <EmptyState icon={Flame} title="No sessions" description="This day has no focus sessions on record." />
          ) : (
            <div className="mt-3 flex max-h-[300px] flex-col gap-2 overflow-y-auto pr-1">
              {daySessions.map((s) => {
                const t = state.tasks.find((x) => x.id === s.taskId);
                const p = t ? state.projects.find((x) => x.id === t.projectId) : null;
                return (
                  <div key={s.id} className="flex flex-col gap-1.5 rounded-[10px] border border-[var(--line)] bg-[var(--bg)] p-3">
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="h-2 w-2 rounded-full shrink-0" style={{ background: s.mode === "break" ? "var(--mut)" : p?.color ?? "var(--accent)" }} />
                        <span className="truncate text-[13px] font-semibold text-[var(--text)]">
                          {s.mode === "break" ? "Break" : t?.title ?? "Quick Focus (No Task)"}
                        </span>
                        {p && (
                          <span className="rounded-[6px] border border-[var(--line)] px-1.5 py-0.5 text-[10px] font-medium shrink-0" style={{ color: p.color }}>
                            {p.name}
                          </span>
                        )}
                      </div>
                      <span className="font-mono tabular-nums text-[12.5px] font-semibold text-[var(--accent)] shrink-0">
                        {fmtDur(sessionMinutes(s))}
                      </span>
                    </div>
                    <div className="pt-1 border-t border-[var(--line)]">
                      <SessionTimelineBranch session={s} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Surface>

        <Surface padding="md">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
            <h2 className="text-[15px] font-semibold text-[var(--text)]">Completed items ({dayDone.length})</h2>
            {showLifeLog && <span className="font-mono tabular-nums text-[11px] text-[var(--mut)]">{dayLifeLogTasks.length} life entries</span>}
          </div>
          {dayDone.length === 0 && (!showLifeLog || dayLifeLogTasks.length === 0) ? (
            <div className="py-8 text-center text-[12.5px] text-[var(--mut)]">Nothing completed or logged on this day.</div>
          ) : (
            <div className="mt-3 flex max-h-[300px] flex-col gap-1.5 overflow-y-auto pr-1">
              {dayDone.map((t) => {
                const at =
                  t.done && t.doneAt && isoDate(new Date(t.doneAt)) === sel
                    ? t.doneAt
                    : t.completions.find((c) => isoDate(new Date(c.at)) === sel)?.at;
                const p = state.projects.find((x) => x.id === t.projectId);
                const cat = t.projectId === LIFE_LOG_PROJECT_ID ? allCategories.find((c) => t.tags.includes(c.tag)) : null;
                return (
                  <div key={t.id} className="flex items-center gap-2.5 rounded-[10px] border border-[var(--line)] bg-[var(--bg)] px-3 py-2 min-w-0">
                    <Check size={14} className="shrink-0 text-[var(--ok)]" />
                    <span className="h-2 w-2 rounded-full shrink-0" style={{ background: p?.color || "var(--accent)" }} />
                    <div className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-[var(--text)]">{t.title}</div>
                    {cat && (
                      <span className="rounded-[6px] border border-[var(--line)] bg-[var(--panel2)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)] shrink-0">
                        {cat.label}
                      </span>
                    )}
                    <span className="font-mono tabular-nums text-[11px] text-[var(--mut)] shrink-0">{at ? fmtClock(at, timeFmt) : ""}</span>
                  </div>
                );
              })}
            </div>
          )}
        </Surface>
      </div>

      <Modal open={standupModalOpen} onClose={() => setStandupModalOpen(false)} title={`Daily Standup · ${fmtDayShort(sel)}`} width={580}>
        <div className="space-y-4">
          <p className="text-[12.5px] text-[var(--mut)]">
            Compiled from your tracked focus sessions, completed tasks, and habits for <span className="font-mono tabular-nums">{sel}</span>.
          </p>
          <pre className="p-4 rounded-[10px] border border-[var(--line)] bg-[var(--bg)] text-[12px] font-mono whitespace-pre-wrap max-h-[340px] overflow-y-auto leading-relaxed text-[var(--text)] select-text">
            {generateStandupMarkdown()}
          </pre>
          <div className="flex items-center justify-between pt-3 border-t border-[var(--line)]">
            <span className="font-mono tabular-nums text-[11.5px] text-[var(--mut)]">
              {dayDone.length} tasks · {focusSessions.length} sessions · {fmtDur(dayTotalLoggedMin)} logged
            </span>
            <div className="flex items-center gap-2">
              <ActionButton variant="secondary" size="sm" onClick={() => setStandupModalOpen(false)}>
                Close
              </ActionButton>
              <ActionButton
                variant="primary"
                size="sm"
                onClick={() => {
                  navigator.clipboard.writeText(generateStandupMarkdown());
                  setCopiedStandup(true);
                  toast("Daily standup copied to clipboard in Markdown!", "ok");
                  setTimeout(() => setCopiedStandup(false), 2500);
                }}
              >
                {copiedStandup ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedStandup ? "Copied" : "Copy Markdown"}</span>
              </ActionButton>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
