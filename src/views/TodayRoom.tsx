import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Calendar,
  Check,
  Clock3,
  Flame,
  Pin,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { LIFE_LOG_PROJECT_ID, type Habit, type SofthourTheme, type ViewId } from "../types";
import { useApp } from "../store";
import { useMinuteTick, useTimerTick } from "../context/TimerTickContext";
import { fmtDateLong, fmtDur, fmtHMS, greetingFor, sessionSeconds, todayIso } from "../utils/core";
import { computeLifeRings } from "../utils/lifeRings";
import { resolveUiEngine } from "../utils/useApplyTheme";
import { playHabitChime, playTimerToggleSound } from "../utils/audio";
import { triggerHaptic } from "../utils/native";
import { ActionButton, EmptyState, Surface } from "../ui/primitives";
import { AnimatedStrikethrough, RollingNumber } from "../ui/MotionPrimitives";
import { CircadianBudgetBar } from "../components/charts/CircadianBudgetBar";
import { AmbientWorldBanner, SOFTHOUR_THEME_META } from "../components/softhour/AmbientWorldBanner";
import { LifeRingsWidget } from "../components/softhour/LifeRingsWidget";
import { BrainDumpBar } from "../components/softhour/BrainDumpBar";
import { LiquidHabitTile } from "../components/softhour/LiquidHabitTile";
import { SundayResetDrawer } from "../components/softhour/SundayResetDrawer";
import { cn } from "../components/ui";

const MOOD_EMOJIS = ["😌", "🙂", "⚡", "💭", "😴"] as const;

function AuraFocusOrbCard({
  onEnterFlow,
}: {
  onEnterFlow: () => void;
}) {
  const { state } = useApp();
  const tick = useTimerTick();
  void tick;
  const running = state.sessions.find((s) => s.status === "running");
  const task = running ? state.tasks.find((t) => t.id === running.taskId) : null;
  const elapsedSec = running ? sessionSeconds(running) : 0;
  const remainingSec = running?.plannedMin
    ? Math.max(0, running.plannedMin * 60 - elapsedSec)
    : null;
  const readout = running
    ? remainingSec !== null
      ? fmtHMS(remainingSec)
      : fmtHMS(elapsedSec)
    : `${String(state.settings.pomodoroMin || 25).padStart(2, "0")}:00`;

  return (
    <Surface
      as="section"
      padding="md"
      className="flex flex-col items-center justify-between gap-3 text-center h-full"
      data-testid="aura-focus-orb"
    >
      <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[var(--mut)]">
        {running ? "Live Flow Session" : "Spatial Focus Orb"}
      </span>

      <div className="ll-aura-orb flex h-32 w-32 flex-col items-center justify-center p-3 text-center">
        <span className="font-mono text-[22px] font-bold tabular-nums text-white drop-shadow-sm">
          {readout}
        </span>
        <span className="mt-0.5 max-w-[96px] truncate text-[10.5px] font-semibold text-white/90">
          {running ? task?.title ?? "Deep Work" : "Ready"}
        </span>
      </div>

      <ActionButton variant="primary" size="sm" onClick={onEnterFlow} className="w-full">
        <Play size={13} /> {running ? "Open Live Timer" : "Enter Flow"}
      </ActionButton>
    </Surface>
  );
}

function SwissChronographCard({
  onEnterFlow,
}: {
  onEnterFlow: () => void;
}) {
  const { state } = useApp();
  const tick = useTimerTick();
  void tick;
  const running = state.sessions.find((s) => s.status === "running");
  const task = running ? state.tasks.find((t) => t.id === running.taskId) : null;
  const elapsedSec = running ? sessionSeconds(running) : 0;
  const remainingSec = running?.plannedMin
    ? Math.max(0, running.plannedMin * 60 - elapsedSec)
    : null;
  const readout = running
    ? remainingSec !== null
      ? fmtHMS(remainingSec)
      : fmtHMS(elapsedSec)
    : `${String(state.settings.pomodoroMin || 25).padStart(2, "0")}:00`;

  return (
    <Surface as="section" padding="md" className="flex flex-col gap-3" data-testid="swiss-chronograph">
      <div className="flex items-center justify-between border-b border-[var(--line)] pb-2">
        <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--mut)]">
          01 // Chronograph
        </span>
        <span className="font-mono text-[10.5px] font-semibold text-[var(--accent)]">
          {running ? "ACTIVE" : "STANDBY"}
        </span>
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-mono text-[32px] font-bold leading-none tabular-nums text-[var(--text)]">
          {readout}
        </span>
        <span className="truncate text-[12px] text-[var(--mut)]">
          {running ? task?.title ?? "Deep Focus" : "Pomodoro Ready"}
        </span>
      </div>
      <ActionButton variant="primary" size="sm" onClick={onEnterFlow} className="w-full">
        <Play size={12} /> {running ? "Open Session" : "Start Focus"}
      </ActionButton>
    </Surface>
  );
}

interface TodayRoomProps {
  onNavigate: (view: ViewId) => void;
}

export function TodayRoom({ onNavigate }: TodayRoomProps) {
  const { state, set, toast, toggleDone, requestFocus, openTaskDialog } = useApp();
  const minuteTick = useMinuteTick();
  const [resetOpen, setResetOpen] = useState(false);

  const today = todayIso();
  const isSunday = new Date().getDay() === 0;
  const activeTheme: SofthourTheme = state.settings.softhourTheme ?? "midnight";
  const engine = resolveUiEngine(state.settings.uiEngine);

  const existingDayLog = state.dayLogs[today];
  const [journalDraft, setJournalDraft] = useState(existingDayLog?.mood ?? "");

  useEffect(() => {
    setJournalDraft(state.dayLogs[today]?.mood ?? "");
  }, [today, state.dayLogs[today]?.mood]);

  const rings = useMemo(
    () => computeLifeRings(state, today),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, today, minuteTick]
  );

  const { todayTasks, overdueCount } = useMemo(() => {
    const showLifeLog = state.settings.showLifeLogProject !== false;
    const dueOrBlocked = state.tasks.filter(
      (t) =>
        (showLifeLog || t.projectId !== LIFE_LOG_PROJECT_ID) &&
        ((t.due && t.due <= today) || t.timeBlocks?.some((b) => b.date === today))
    );
    const overdue = dueOrBlocked.filter((t) => !t.done && t.due && t.due < today).length;
    dueOrBlocked.sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      return (a.dueTime ?? "99:99").localeCompare(b.dueTime ?? "99:99");
    });
    return { todayTasks: dueOrBlocked, overdueCount: overdue };
  }, [state.tasks, state.settings.showLifeLogProject, today]);

  const timelineBlocks = useMemo(() => {
    const rows: {
      id: string;
      taskId: string;
      title: string;
      time: string;
      durationMin: number;
      done: boolean;
      color: string;
    }[] = [];

    for (const t of state.tasks) {
      if (state.settings.showLifeLogProject === false && t.projectId === LIFE_LOG_PROJECT_ID) continue;
      const proj = state.projects.find((p) => p.id === t.projectId);
      const color = proj?.color ?? "var(--accent)";

      if (t.timeBlocks && t.timeBlocks.length > 0) {
        for (const b of t.timeBlocks) {
          if (b.date === today && b.time) {
            rows.push({
              id: `${t.id}-${b.id}`,
              taskId: t.id,
              title: b.label && b.label !== "Scheduled" ? `${t.title} · ${b.label}` : t.title,
              time: b.time,
              durationMin: b.durationMin || t.durationMin || 30,
              done: Boolean(t.done || b.done),
              color,
            });
          }
        }
      } else if (t.due === today && t.dueTime) {
        rows.push({
          id: t.id,
          taskId: t.id,
          title: t.title,
          time: t.dueTime,
          durationMin: t.durationMin || t.estimateMin || 30,
          done: Boolean(t.done),
          color,
        });
      }
    }

    return rows.sort((a, b) => a.time.localeCompare(b.time));
  }, [state.tasks, state.projects, state.settings.showLifeLogProject, today]);

  const activeHabits = useMemo(
    () => state.habits.filter((h) => !h.archived),
    [state.habits]
  );

  const openTasksToday = useMemo(
    () => todayTasks.filter((t) => !t.done).length,
    [todayTasks]
  );
  const habitsDoneToday = useMemo(
    () => activeHabits.filter((h) => h.completions.includes(today)).length,
    [activeHabits, today]
  );
  const scheduledMinToday = useMemo(
    () => timelineBlocks.reduce((acc, b) => acc + (b.durationMin || 0), 0),
    [timelineBlocks]
  );

  const handleSelectTheme = (nextTheme: SofthourTheme) => {
    const meta = SOFTHOUR_THEME_META.find((m) => m.id === nextTheme);
    set((s) => ({
      ...s,
      settings: {
        ...s.settings,
        softhourTheme: nextTheme,
        themeMode: meta?.light ? "light" : "dark",
      },
    }));
  };

  const handleToggleHabit = (h: Habit) => {
    const target = Math.max(1, h.targetCount ?? 1);
    const has = h.completions.includes(today);

    if (target > 1) {
      const currentCount = h.dailyCounts?.[today] ?? (has ? target : 0);
      const nextCount = currentCount >= target ? 0 : currentCount + 1;
      const nowDone = nextCount >= target;
      if (state.settings.soundFeedback !== false) {
        if (nowDone && !has) playHabitChime();
        else if (nextCount === 0 && has) playTimerToggleSound(true);
        else playTimerToggleSound(false);
      }
      triggerHaptic("light");
      set((s) => ({
        ...s,
        habits: s.habits.map((x) => {
          if (x.id !== h.id) return x;
          const nextCounts = { ...(x.dailyCounts ?? {}), [today]: nextCount };
          const nextComp = nowDone
            ? x.completions.includes(today)
              ? x.completions
              : [...x.completions, today]
            : x.completions.filter((d) => d !== today);
          return { ...x, dailyCounts: nextCounts, completions: nextComp };
        }),
      }));
      toast(
        nowDone ? `“${h.name}” target reached (${nextCount}/${target})` : `“${h.name}” ${nextCount}/${target}`,
        nowDone ? "ok" : "warn"
      );
      return;
    }

    const nextDone = !has;
    if (state.settings.soundFeedback !== false) {
      if (nextDone) playHabitChime();
      else playTimerToggleSound(true);
    }
    triggerHaptic(nextDone ? "success" : "light");
    set((s) => ({
      ...s,
      habits: s.habits.map((x) => {
        if (x.id !== h.id) return x;
        const nextCounts = { ...(x.dailyCounts ?? {}) };
        if (!nextDone) delete nextCounts[today];
        return {
          ...x,
          dailyCounts: nextCounts,
          completions: nextDone ? [...x.completions, today] : x.completions.filter((d) => d !== today),
        };
      }),
    }));
    toast(nextDone ? `“${h.name}” logged today` : `“${h.name}” unchecked`, nextDone ? "ok" : "warn");
  };

  const patchDayLog = (patch: Partial<{ energy: number | null; moodEmoji: string | null; mood: string }>) => {
    set((s) => {
      const prev = s.dayLogs[today] ?? { energy: null, moodEmoji: null, mood: "", updatedAt: null };
      return {
        ...s,
        dayLogs: {
          ...s.dayLogs,
          [today]: { ...prev, ...patch, updatedAt: Date.now() },
        },
      };
    });
  };

  const handleEnterFlow = () => {
    const nextOpen = todayTasks.find((t) => !t.done);
    if (nextOpen) requestFocus(nextOpen.id);
    else onNavigate("focus");
  };

  const pinnedFocus = state.meta.sundayResetFocus;
  const hour = new Date().getHours();
  const profileName = state.settings.profileName.trim();
  const greetingLine = `${greetingFor(hour)}${profileName ? `, ${profileName}` : ""}`;

  const pinnedFocusCard = pinnedFocus?.text ? (
    <Surface padding="sm" className="flex flex-wrap items-center justify-between gap-2" data-testid="pinned-weekly-focus">
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <Pin size={14} className="text-[var(--accent)] shrink-0" />
        <span className="text-[12px] font-semibold text-[var(--mut)] shrink-0">Weekly focus:</span>
        <span className="truncate text-[13px] font-medium text-[var(--text)]">{pinnedFocus.text}</span>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <ActionButton size="sm" variant="secondary" onClick={() => setResetOpen(true)}>
          Edit
        </ActionButton>
        <button
          type="button"
          onClick={() => set((s) => ({ ...s, meta: { ...s.meta, sundayResetFocus: null } }))}
          aria-label="Clear weekly focus"
          className="flex h-9 w-9 items-center justify-center rounded-[10px] text-[var(--mut)] hover:text-[var(--text)] cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>
    </Surface>
  ) : null;

  const kpiStrip = (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" data-testid="today-kpi-strip">
      <Surface padding="sm" className="flex flex-col gap-1">
        <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-[var(--mut)]">
          Tasks Due Today
        </span>
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-mono text-[26px] font-bold leading-none tracking-tight tabular-nums text-[var(--text)]">
            <RollingNumber value={openTasksToday} />
          </span>
          <span className="font-mono text-[11.5px] tabular-nums text-[var(--mut)]">
            of {todayTasks.length} scheduled
          </span>
        </div>
      </Surface>

      <Surface padding="sm" className="flex flex-col gap-1">
        <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-[var(--mut)]">
          Deep Focus Today
        </span>
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-mono text-[26px] font-bold leading-none tracking-tight tabular-nums text-[var(--accent)]">
            <RollingNumber value={`${rings.focusMinutesToday}m`} />
          </span>
          <span className="font-mono text-[11.5px] tabular-nums text-[var(--mut)]">
            {rings.mind}% daily goal
          </span>
        </div>
      </Surface>

      <Surface padding="sm" className="flex flex-col gap-1">
        <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-[var(--mut)]">
          Habits Completed
        </span>
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-mono text-[26px] font-bold leading-none tracking-tight tabular-nums text-[var(--text)]">
            <RollingNumber value={`${habitsDoneToday}/${activeHabits.length}`} />
          </span>
          <span className="font-mono text-[11.5px] tabular-nums text-[var(--mut)]">
            {rings.body}% cadence
          </span>
        </div>
      </Surface>
    </div>
  );

  const circadianCard = (
    <Surface padding="md" data-testid="circadian-budget-card">
      <CircadianBudgetBar
        focusMin={rings.focusMinutesToday}
        scheduledMin={scheduledMinToday}
        habitsDone={habitsDoneToday}
        habitsTotal={activeHabits.length}
      />
    </Surface>
  );

  const timelineCard = (
    <Surface as="section">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
        <div className="flex items-center gap-2">
          <Clock3 size={15} className="text-[var(--accent)]" />
          <h2 className="text-[15px] font-semibold text-[var(--text)]">Today Time Strip</h2>
          {overdueCount > 0 && (
            <span className="rounded-full bg-[color-mix(in_oklab,var(--warn)_16%,transparent)] px-2 py-0.5 font-mono text-[10.5px] font-bold tabular-nums text-[var(--warn)]">
              {overdueCount} overdue
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => onNavigate("calendar")}
          className="inline-flex items-center gap-1 text-[12px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
        >
          <Calendar size={12} /> Calendar <ArrowRight size={11} />
        </button>
      </div>

      {timelineBlocks.length === 0 ? (
        <EmptyState
          title="Open sky on your timeline"
          description="Block any task directly from Brain Dump or drop items onto the Calendar."
          className="py-6"
        />
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          {timelineBlocks.map((b) => (
            <div
              key={b.id}
              className={cn(
                "ll-subtile flex items-center justify-between gap-3 px-3 py-2.5",
                b.done && "opacity-60"
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ background: b.color }}
                />
                <span className="font-mono tabular-nums text-[12px] font-semibold text-[var(--text)] shrink-0">
                  {b.time}
                </span>
                <span className={cn("truncate text-[13px] font-medium text-[var(--text)]", b.done && "line-through")}>
                  {b.title}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono tabular-nums text-[11px] text-[var(--mut)]">
                  {fmtDur(b.durationMin)}
                </span>
                {!b.done && (
                  <ActionButton
                    size="sm"
                    variant="secondary"
                    onClick={() => requestFocus(b.taskId)}
                    className="min-h-[34px] px-2.5 text-[11.5px]"
                  >
                    <Play size={11} /> Start Focus
                  </ActionButton>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </Surface>
  );

  const tasksCard = (
    <Surface as="section">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
        <div className="flex items-center gap-2">
          <h2 className="text-[15px] font-semibold text-[var(--text)]">Today&apos;s Top Tasks</h2>
          <span className="font-mono tabular-nums text-[11.5px] text-[var(--mut)]">
            {openTasksToday} open
          </span>
        </div>
        <div className="flex items-center gap-2">
          <ActionButton
            size="sm"
            variant="secondary"
            onClick={() => openTaskDialog({ presetDate: today })}
          >
            <Plus size={13} /> Add Task
          </ActionButton>
          <button
            type="button"
            onClick={() => onNavigate("tasks")}
            className="inline-flex items-center gap-1 text-[12px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
          >
            All Tasks <ArrowRight size={11} />
          </button>
        </div>
      </div>

      {todayTasks.length === 0 ? (
        <EmptyState
          title="All clear for today"
          description="Capture a thought in the bar above or add a task whenever something matters."
          ctaLabel="Add Task"
          onCta={() => openTaskDialog({ presetDate: today })}
          className="py-6"
        />
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          {todayTasks.slice(0, 8).map((t, idx) => {
            const proj = state.projects.find((p) => p.id === t.projectId);
            return (
              <div
                key={t.id}
                className={cn(
                  "ll-subtile flex items-center justify-between gap-2.5 px-3 py-2.5 transition-colors",
                  t.done && "opacity-65"
                )}
              >
                {engine === "swiss" && (
                  <span className="font-mono text-[11px] font-bold tabular-nums text-[var(--mut)] w-5 shrink-0">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => toggleDone(t.id)}
                  aria-label={`Mark ${t.title} ${t.done ? "incomplete" : "complete"}`}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] border cursor-pointer active:scale-[0.94] transition-transform"
                  style={
                    t.done
                      ? { background: "var(--ok)", borderColor: "var(--ok)", color: "var(--on-accent)" }
                      : { borderColor: "var(--line)", background: "var(--panel)" }
                  }
                >
                  {t.done && <Check size={12} strokeWidth={2.5} />}
                </button>

                <button
                  type="button"
                  onClick={() => openTaskDialog({ taskId: t.id })}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="truncate text-[13.5px] font-medium text-[var(--text)]">
                    <AnimatedStrikethrough done={t.done} className="max-w-full truncate">
                      {t.title}
                    </AnimatedStrikethrough>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-[var(--mut)]">
                    {proj && <span>{proj.emoji} {proj.name}</span>}
                    {t.dueTime && <span className="font-mono tabular-nums">{t.dueTime}</span>}
                    {t.due && t.due < today && !t.done && (
                      <span className="font-mono text-[var(--warn)]">Overdue</span>
                    )}
                  </div>
                </button>

                {!t.done && (
                  <button
                    type="button"
                    onClick={() => requestFocus(t.id)}
                    aria-label={`Focus on ${t.title}`}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--line)] bg-[var(--panel)] text-[var(--text)] hover:border-[var(--accent)] cursor-pointer active:scale-[0.965]"
                  >
                    <Play size={13} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Surface>
  );

  const habitsCard = (
    <Surface as="section">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
        <div className="flex items-center gap-2">
          <Flame size={15} className="text-[var(--ring-body)]" />
          <h2 className="text-[15px] font-semibold text-[var(--text)]">Habits</h2>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("habits")}
          className="inline-flex items-center gap-1 text-[12px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
        >
          Manage <ArrowRight size={11} />
        </button>
      </div>

      {activeHabits.length === 0 ? (
        <EmptyState
          title="No habits tracked yet"
          description="Type @habit Drink Water in Brain Dump or open Habits to start."
          className="py-6"
        />
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          {activeHabits.slice(0, 6).map((h) => (
            <LiquidHabitTile key={h.id} habit={h} dayIso={today} onToggle={handleToggleHabit} />
          ))}
        </div>
      )}
    </Surface>
  );

  const journalCard = (
    <Surface as="section" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[14.5px] font-semibold text-[var(--text)]">Evening Mood &amp; Journal</h2>
        <button
          type="button"
          onClick={() => onNavigate("daylog")}
          className="inline-flex items-center gap-1 text-[12px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
        >
          DayLog <ArrowRight size={11} />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {MOOD_EMOJIS.map((em) => {
          const selected = existingDayLog?.moodEmoji === em;
          return (
            <button
              key={em}
              type="button"
              onClick={() => patchDayLog({ moodEmoji: selected ? null : em })}
              aria-pressed={selected}
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-[10px] border text-[16px] cursor-pointer transition-transform active:scale-[0.95]",
                selected
                  ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                  : "border-[var(--line)] bg-[var(--panel2)] hover:border-[var(--accent)]"
              )}
            >
              {em}
            </button>
          );
        })}
        <div className="ml-auto flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((lv) => {
            const active = (existingDayLog?.energy ?? 0) >= lv;
            return (
              <button
                key={lv}
                type="button"
                onClick={() => patchDayLog({ energy: existingDayLog?.energy === lv ? null : lv })}
                aria-label={`Energy ${lv} of 5`}
                className={cn(
                  "h-7 w-5 rounded-[6px] border font-mono text-[11px] font-bold cursor-pointer",
                  active
                    ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                    : "border-[var(--line)] bg-[var(--panel2)] text-[var(--mut)]"
                )}
              >
                {lv}
              </button>
            );
          })}
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          patchDayLog({ mood: journalDraft.trim() });
          toast("Saved to DayLog", "ok");
        }}
        className="flex items-center gap-2"
      >
        <input
          type="text"
          value={journalDraft}
          onChange={(e) => setJournalDraft(e.target.value)}
          onBlur={() => {
            if (journalDraft.trim() !== (existingDayLog?.mood ?? "").trim()) {
              patchDayLog({ mood: journalDraft.trim() });
            }
          }}
          placeholder="1-line reflection saved to DayLog..."
          className="inp flex-1 min-h-[38px]"
        />
        <ActionButton type="submit" size="sm" variant="secondary">
          Save
        </ActionButton>
      </form>
    </Surface>
  );

  const sundayCard = isSunday ? (
    <Surface
      as="section"
      className="flex items-center justify-between gap-3 border-[var(--accent)] bg-[var(--accent-soft)]"
    >
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[var(--text)]">
          <Sparkles size={14} className="text-[var(--accent)]" />
          <span>Sunday Reset Ritual</span>
        </div>
        <p className="text-[12px] text-[var(--mut)] mt-0.5">
          Reflect on wins, clear carry-overs, and set one calm intention.
        </p>
      </div>
      <ActionButton size="sm" variant="primary" onClick={() => setResetOpen(true)}>
        <RotateCcw size={13} /> Begin
      </ActionButton>
    </Surface>
  ) : null;

  const themeDotsControl = (
    <div
      className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-1"
      role="group"
      aria-label="Atmosphere theme"
    >
      {SOFTHOUR_THEME_META.map((item) => {
        const active = activeTheme === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => handleSelectTheme(item.id)}
            aria-label={`Switch theme to ${item.label}`}
            aria-pressed={active}
            title={item.label}
            className={cn(
              "h-6 w-6 rounded-full border transition-transform cursor-pointer flex items-center justify-center",
              active ? "scale-110 ring-2 ring-[var(--accent)]" : "opacity-80 hover:opacity-100"
            )}
            style={{
              background: item.bg,
              borderColor: item.accent,
            }}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: item.accent }} />
          </button>
        );
      })}
    </div>
  );

  const selectPillar = (pillar: "body" | "mind" | "life") => {
    if (pillar === "body") onNavigate("habits");
    else if (pillar === "mind") onNavigate("focus");
    else onNavigate("daylog");
  };

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 pb-8" data-testid="softhour-today-room">
      {engine === "glass" ? (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-8 flex flex-col">
              <AmbientWorldBanner
                profileName={state.settings.profileName}
                theme={activeTheme}
                ambientScene="off"
                rings={rings}
                onSelectTheme={handleSelectTheme}
                onSelectPillar={selectPillar}
                sundayHighlight={isSunday}
                onOpenSundayReset={() => setResetOpen(true)}
              />
            </div>
            <div className="lg:col-span-4">
              <AuraFocusOrbCard onEnterFlow={handleEnterFlow} />
            </div>
          </div>

          {pinnedFocusCard}
          <BrainDumpBar onNavigate={onNavigate} />
          {circadianCard}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-7 flex flex-col gap-4 min-w-0">
              {timelineCard}
              {tasksCard}
            </div>
            <div className="lg:col-span-5 flex flex-col gap-4 min-w-0">
              {habitsCard}
              {journalCard}
              {sundayCard}
            </div>
          </div>
        </>
      ) : engine === "swiss" ? (
        <>
          <Surface padding="md" className="flex flex-col gap-3" data-testid="swiss-masthead">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-2 text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--mut)]">
              <span>Vol. II · Daily Dispatch · {fmtDateLong(new Date())}</span>
              <span>{rings.focusMinutesToday}m Focused · {openTasksToday} Open</span>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0 space-y-1">
                <h1 className="ll-page-title text-[34px] sm:text-[44px] [text-wrap:pretty]">
                  {greetingLine}.
                </h1>
                <p className="text-[13px] text-[var(--mut)]">
                  One small honest step a day is enough.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {themeDotsControl}
                <ActionButton size="sm" variant="secondary" onClick={() => setResetOpen(true)}>
                  Sunday Reset
                </ActionButton>
              </div>
            </div>
          </Surface>

          {pinnedFocusCard}
          <BrainDumpBar onNavigate={onNavigate} />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-8 flex flex-col gap-4 min-w-0">
              {tasksCard}
              {timelineCard}
              {circadianCard}
            </div>
            <div className="lg:col-span-4 flex flex-col gap-4 min-w-0" data-testid="swiss-dossier">
              <SwissChronographCard onEnterFlow={handleEnterFlow} />
              <Surface as="section" padding="md" className="flex flex-col gap-2.5">
                <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--mut)] border-b border-[var(--line)] pb-2">
                  02 // Pillar Index
                </span>
                <LifeRingsWidget score={rings} compact onSelectPillar={selectPillar} />
              </Surface>
              {habitsCard}
              {journalCard}
              {sundayCard}
            </div>
          </div>
        </>
      ) : engine === "neopop" ? (
        <>
          <Surface padding="lg" className="flex flex-col gap-4" data-testid="neopop-hero">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="ll-neopop-badge rounded-[8px] px-2.5 py-0.5 font-mono text-[11px] font-extrabold uppercase tracking-wider">
                    Daily Quests · {openTasksToday} Open
                  </span>
                  <span className="font-mono text-[11.5px] font-bold text-[var(--mut)]">
                    {fmtDateLong(new Date())}
                  </span>
                </div>

                <h1 className="ll-page-title text-[22px] sm:text-[34px] lg:text-[40px] leading-[1.08] uppercase break-words [text-wrap:pretty]">
                  {greetingLine}.
                </h1>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <ActionButton variant="primary" size="md" onClick={handleEnterFlow}>
                    <Play size={14} /> Enter Flow
                  </ActionButton>
                  <ActionButton
                    variant="secondary"
                    size="md"
                    onClick={() => openTaskDialog({ presetDate: today })}
                  >
                    <Plus size={14} /> Quick Task
                  </ActionButton>
                  {themeDotsControl}
                  <ActionButton size="sm" variant="secondary" onClick={() => setResetOpen(true)}>
                    Sunday Reset
                  </ActionButton>
                </div>
              </div>

              <div className="shrink-0 w-full lg:w-auto">
                <LifeRingsWidget score={rings} compact onSelectPillar={selectPillar} />
              </div>
            </div>
          </Surface>

          {pinnedFocusCard}
          {kpiStrip}
          <BrainDumpBar onNavigate={onNavigate} />
          {circadianCard}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-7 flex flex-col gap-4 min-w-0">
              {tasksCard}
              {timelineCard}
            </div>
            <div className="lg:col-span-5 flex flex-col gap-4 min-w-0">
              {habitsCard}
              {journalCard}
              {sundayCard}
            </div>
          </div>
        </>
      ) : (
        <>
          <AmbientWorldBanner
            profileName={state.settings.profileName}
            theme={activeTheme}
            ambientScene={state.settings.ambientScene ?? "auto"}
            rings={rings}
            onSelectTheme={handleSelectTheme}
            onSelectPillar={selectPillar}
            sundayHighlight={isSunday}
            onOpenSundayReset={() => setResetOpen(true)}
          />

          {pinnedFocusCard}
          {kpiStrip}
          {circadianCard}
          <BrainDumpBar onNavigate={onNavigate} />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-7 flex flex-col gap-4 min-w-0">
              {timelineCard}
              {tasksCard}
            </div>
            <div className="lg:col-span-5 flex flex-col gap-4 min-w-0">
              {habitsCard}
              {journalCard}
              {sundayCard}
            </div>
          </div>
        </>
      )}

      <SundayResetDrawer open={resetOpen} onClose={() => setResetOpen(false)} />
    </div>
  );
}
