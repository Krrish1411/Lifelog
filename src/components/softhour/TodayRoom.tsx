import { useMemo, useState } from "react";
import {
  ArrowRight,
  Calendar,
  Check,
  Clock3,
  FileClock,
  Flame,
  Pin,
  Play,
  Plus,
  RotateCcw,
  Timer,
  X,
} from "lucide-react";
import { LIFE_LOG_PROJECT_ID, type Habit, type SofthourTheme, type ViewId } from "../../types";
import { useApp } from "../../store";
import { useMinuteTick } from "../../context/TimerTickContext";
import { fmtDur, sessionMinutes, todayIso } from "../../utils/core";
import { computeLifeRings } from "../../utils/lifeRings";
import { playHabitChime, playTimerToggleSound } from "../../utils/audio";
import { triggerHaptic } from "../../utils/native";
import { AmbientWorldBanner, SOFTHOUR_THEME_META } from "./AmbientWorldBanner";
import { BrainDumpBar } from "./BrainDumpBar";
import { LiquidHabitTile } from "./LiquidHabitTile";
import { SundayResetDrawer } from "./SundayResetDrawer";
import { cn } from "../ui";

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

  const rings = useMemo(
    () => computeLifeRings(state, today),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, today, minuteTick]
  );

  const todayTasks = useMemo(() => {
    const showLifeLog = state.settings.showLifeLogProject !== false;
    return state.tasks
      .filter(
        (t) =>
          (showLifeLog || t.projectId !== LIFE_LOG_PROJECT_ID) &&
          ((t.due && t.due <= today) ||
            t.timeBlocks?.some((b) => b.date === today))
      )
      .sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        return (a.dueTime ?? "99:99").localeCompare(b.dueTime ?? "99:99");
      });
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
        nowDone
          ? `“${h.name}” target reached (${nextCount}/${target})`
          : `“${h.name}” ${nextCount}/${target}`,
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
          completions: nextDone
            ? [...x.completions, today]
            : x.completions.filter((d) => d !== today),
        };
      }),
    }));
    toast(nextDone ? `“${h.name}” logged today` : `“${h.name}” unchecked`, nextDone ? "ok" : "warn");
  };

  const todayFocusMin = useMemo(
    () =>
      state.sessions
        .filter((s) => s.mode !== "break" && new Date(s.startedAt).toDateString() === new Date().toDateString())
        .reduce((acc, s) => acc + sessionMinutes(s), 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.sessions, minuteTick]
  );

  const pinnedFocus = state.meta.sundayResetFocus;

  return (
    <div
      className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 pb-8"
      data-testid="softhour-today-room"
    >
      <AmbientWorldBanner
        profileName={state.settings.profileName}
        theme={activeTheme}
        ambientScene={state.settings.ambientScene ?? "auto"}
        rings={rings}
        onSelectTheme={handleSelectTheme}
        onSelectPillar={(pillar) => {
          if (pillar === "body") onNavigate("habits");
          else if (pillar === "mind") onNavigate("focus");
          else onNavigate("daylog");
        }}
        sundayHighlight={isSunday}
        onOpenSundayReset={() => setResetOpen(true)}
      />

      {pinnedFocus?.text && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--line)] bg-[var(--panel)] px-4 py-2.5"
          data-testid="pinned-weekly-focus"
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Pin size={13} className="text-[var(--accent)] shrink-0" />
            <span className="text-[12px] font-semibold text-[var(--mut)] shrink-0">Weekly focus:</span>
            <span className="truncate text-[13px] font-medium text-[var(--text)]">
              {pinnedFocus.text}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setResetOpen(true)}
              className="rounded-[6px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-1 text-[11px] font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() =>
                set((s) => ({
                  ...s,
                  meta: { ...s.meta, sundayResetFocus: null },
                }))
              }
              aria-label="Clear weekly focus"
              className="rounded-[6px] p-1 text-[var(--mut)] hover:text-[var(--text)] cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}

      <BrainDumpBar onNavigate={onNavigate} />

      <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-4 items-start">
        {/* Left Column: Today's Timeline + Tasks */}
        <div className="flex flex-col gap-4 min-w-0">
          {/* Today's Scheduled Timeline */}
          <section
            className="rounded-[12px] border border-[var(--line)] bg-[var(--panel)] p-4"
            style={{ contain: "layout paint style", boxShadow: "var(--shadow)" }}
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
              <div className="flex items-center gap-2">
                <Clock3 size={15} className="text-[var(--accent)]" />
                <h2 className="text-[14.5px] font-semibold text-[var(--text)]">
                  Today&apos;s Timeline
                </h2>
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
              <div className="py-5 text-center text-[12.5px] text-[var(--mut)]">
                No time blocks scheduled today — type <span className="font-mono text-[var(--text)]">“Write notes 6pm 45m”</span> above or schedule on Calendar.
              </div>
            ) : (
              <div className="mt-3 flex flex-col gap-2">
                {timelineBlocks.map((b) => (
                  <div
                    key={b.id}
                    className={cn(
                      "flex items-center justify-between gap-3 rounded-[9px] border border-[var(--line)] bg-[var(--panel2)] px-3 py-2",
                      b.done && "opacity-60"
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span
                        className="h-6 w-1 rounded-full shrink-0"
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
                        <button
                          type="button"
                          onClick={() => requestFocus(b.taskId)}
                          title="Start Focus session"
                          className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--line)] bg-[var(--panel)] px-2 py-1 text-[11px] font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer min-h-[32px]"
                        >
                          <Play size={10} /> Focus
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Today's Tasks */}
          <section
            className="rounded-[12px] border border-[var(--line)] bg-[var(--panel)] p-4"
            style={{ contain: "layout paint style", boxShadow: "var(--shadow)" }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
              <div className="flex items-center gap-2">
                <h2 className="text-[14.5px] font-semibold text-[var(--text)]">
                  Today&apos;s Tasks
                </h2>
                <span className="font-mono tabular-nums text-[11px] text-[var(--mut)]">
                  {todayTasks.filter((t) => !t.done).length} open
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openTaskDialog({ presetDate: today })}
                  className="inline-flex items-center gap-1 rounded-[7px] border border-[var(--line)] bg-[var(--panel2)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer min-h-[34px]"
                >
                  <Plus size={12} /> Add Task
                </button>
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
              <div className="py-6 text-center text-[12.5px] text-[var(--mut)]">
                Zero tasks due today. Use the brain dump above whenever something comes to mind.
              </div>
            ) : (
              <div className="mt-3 flex flex-col gap-1.5">
                {todayTasks.slice(0, 8).map((t) => {
                  const proj = state.projects.find((p) => p.id === t.projectId);
                  return (
                    <div
                      key={t.id}
                      className={cn(
                        "flex items-center justify-between gap-2.5 rounded-[9px] border border-[var(--line)] bg-[var(--panel2)] px-3 py-2 transition-colors",
                        t.done && "opacity-65"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => toggleDone(t.id)}
                        aria-label={`Mark ${t.title} ${t.done ? "incomplete" : "complete"}`}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] border cursor-pointer"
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
                        <div className={cn("truncate text-[13px] font-medium text-[var(--text)]", t.done && "line-through")}>
                          {t.title}
                        </div>
                        <div className="flex items-center gap-2 text-[10.5px] text-[var(--mut)]">
                          {proj && <span>{proj.emoji} {proj.name}</span>}
                          {t.dueTime && <span className="font-mono tabular-nums">{t.dueTime}</span>}
                        </div>
                      </button>

                      {!t.done && (
                        <button
                          type="button"
                          onClick={() => requestFocus(t.id)}
                          aria-label={`Focus on ${t.title}`}
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] border border-[var(--line)] bg-[var(--panel)] text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                        >
                          <Play size={12} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Liquid Habits + Calm Quick Actions */}
        <div className="flex flex-col gap-4 min-w-0">
          <section
            className="rounded-[12px] border border-[var(--line)] bg-[var(--panel)] p-4"
            style={{ contain: "layout paint style", boxShadow: "var(--shadow)" }}
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
              <div className="flex items-center gap-2">
                <Flame size={15} className="text-[var(--ring-body)]" />
                <h2 className="text-[14.5px] font-semibold text-[var(--text)]">
                  Habits
                </h2>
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
              <div className="py-6 text-center text-[12.5px] text-[var(--mut)]">
                No habits yet. Type <span className="font-mono text-[var(--text)]">“@habit Drink Water”</span> above to create one.
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                {activeHabits.map((h) => (
                  <LiquidHabitTile
                    key={h.id}
                    habit={h}
                    dayIso={today}
                    onToggle={handleToggleHabit}
                  />
                ))}
              </div>
            )}
          </section>

          <section
            className="rounded-[12px] border border-[var(--line)] bg-[var(--panel)] p-4 flex flex-col gap-2.5"
            style={{ contain: "layout paint style", boxShadow: "var(--shadow)" }}
          >
            <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--mut)]">
              Quick Check-In
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onNavigate("focus")}
                className="flex flex-col items-start gap-1 rounded-[9px] border border-[var(--line)] bg-[var(--panel2)] p-2.5 text-left hover:border-[var(--accent)] cursor-pointer min-h-[58px]"
              >
                <Timer size={14} className="text-[var(--ring-mind)]" />
                <span className="text-[12px] font-semibold text-[var(--text)]">Focus</span>
                <span className="font-mono text-[10.5px] text-[var(--mut)]">{todayFocusMin}m</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate("daylog")}
                className="flex flex-col items-start gap-1 rounded-[9px] border border-[var(--line)] bg-[var(--panel2)] p-2.5 text-left hover:border-[var(--accent)] cursor-pointer min-h-[58px]"
              >
                <FileClock size={14} className="text-[var(--ring-life)]" />
                <span className="text-[12px] font-semibold text-[var(--text)]">Day Log</span>
                <span className="font-mono text-[10.5px] text-[var(--mut)]">
                  {state.dayLogs[today]?.energy ? `${state.dayLogs[today].energy}/5` : "Check in"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setResetOpen(true)}
                className="flex flex-col items-start gap-1 rounded-[9px] border border-[var(--line)] bg-[var(--panel2)] p-2.5 text-left hover:border-[var(--accent)] cursor-pointer min-h-[58px]"
              >
                <RotateCcw size={14} className="text-[var(--ring-body)]" />
                <span className="text-[12px] font-semibold text-[var(--text)]">Reset</span>
                <span className="font-mono text-[10.5px] text-[var(--mut)]">10 min</span>
              </button>
            </div>
          </section>
        </div>
      </div>

      <SundayResetDrawer open={resetOpen} onClose={() => setResetOpen(false)} />
    </div>
  );
}
