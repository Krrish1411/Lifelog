import { useMemo, useState } from "react";
import { Archive, Check, Clock, Flame, Lock, Pencil, Plus, Trash2, X } from "lucide-react";
import { motion } from "framer-motion";
import type { Habit, LifeRingPillar } from "../types";
import { LIFE_LOG_PROJECT_ID } from "../types";
import { useApp } from "../store";
import { deleteFromDb } from "../db/database";
import {
  addDaysIso,
  fmtDayShort,
  fmtDur,
  fmtNoteName,
  isHabitScheduledOnDay,
  streakStats,
  todayIso,
  uid,
  weekStartIso,
} from "../utils/core";
import { inferHabitPillar } from "../utils/lifeRings";
import { playHabitChime, playTimerToggleSound } from "../utils/audio";
import { HabitHeatmap28 } from "../components/charts/LuminousCharts";
import { HabitDialogModal } from "../components/habits/HabitDialogModal";
import { ActionButton, EmptyState, PageHeader, PillTabs, Surface } from "../ui/primitives";
import { cn } from "../components/ui";

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
type PillarFilter = "all" | LifeRingPillar;

export function HabitsView() {
  const { state, set, toast, confirm } = useApp();
  const today = todayIso();
  const [dialog, setDialog] = useState<{ open: boolean; habit: Habit | null }>({ open: false, habit: null });
  const [pillarFilter, setPillarFilter] = useState<PillarFilter>("all");
  const [showArchived, setShowArchived] = useState(false);
  const [backfillId, setBackfillId] = useState<string | null>(null);
  const [hoverDay, setHoverDay] = useState<string | null>(null);

  const activeProjects = useMemo(
    () => state.projects.filter((p) => p.id !== LIFE_LOG_PROJECT_ID),
    [state.projects]
  );

  const weeks = useMemo(() => {
    const currentWeekStart = weekStartIso(today);
    const firstWeekStart = addDaysIso(currentWeekStart, -11 * 7);
    return Array.from({ length: 12 }, (_, w) =>
      Array.from({ length: 7 }, (_, d) => addDaysIso(firstWeekStart, w * 7 + d))
    );
  }, [today]);

  const baseHabits = useMemo(
    () => state.habits.filter((h) => (showArchived ? true : !h.archived)),
    [state.habits, showArchived]
  );

  const visibleHabits = useMemo(() => {
    if (pillarFilter === "all") return baseHabits;
    return baseHabits.filter((h) => inferHabitPillar(h) === pillarFilter);
  }, [baseHabits, pillarFilter]);

  const archivedCount = useMemo(() => state.habits.filter((h) => !!h.archived).length, [state.habits]);

  const pillarCounts = useMemo(() => {
    const counts = { all: baseHabits.length, body: 0, mind: 0, life: 0 };
    for (const h of baseHabits) counts[inferHabitPillar(h)]++;
    return counts;
  }, [baseHabits]);

  const todaySummary = useMemo(() => {
    const active = state.habits.filter((h) => !h.archived);
    const scheduledToday = active.filter((h) => isHabitScheduledOnDay(h, today));
    const doneTodayCount = scheduledToday.filter((h) => h.completions.includes(today)).length;

    let weekScheduled = 0;
    let weekDone = 0;
    for (let i = 0; i < 7; i++) {
      const iso = addDaysIso(today, -i);
      for (const h of active) {
        if (isHabitScheduledOnDay(h, iso)) {
          weekScheduled++;
          if (h.completions.includes(iso)) weekDone++;
        }
      }
    }
    const adherence = weekScheduled > 0 ? Math.round((weekDone / weekScheduled) * 100) : 100;
    return { doneToday: doneTodayCount, scheduledCount: scheduledToday.length, adherence };
  }, [state.habits, today]);

  const heatmapDays = useMemo(() => {
    const pool = visibleHabits.filter((h) => !h.archived);
    const active = pool.length > 0 ? pool : state.habits.filter((h) => !h.archived);
    return Array.from({ length: 28 }, (_, i) => {
      const iso = addDaysIso(today, i - 27);
      const scheduled = active.filter((h) => isHabitScheduledOnDay(h, iso));
      const max = scheduled.length > 0 ? scheduled.length : active.length;
      const count = active.filter((h) => h.completions.includes(iso)).length;
      return { iso, count, max };
    });
  }, [visibleHabits, state.habits, today]);

  const handleSaveHabit = (patch: Partial<Habit>) => {
    if (!patch.name?.trim()) return toast("Habit needs a name", "err");
    if (dialog.habit) {
      set((s) => ({
        ...s,
        habits: s.habits.map((h) => (h.id === dialog.habit!.id ? { ...h, ...patch } : h)),
      }));
      toast("Habit updated", "ok");
    } else {
      const nextHabit: Habit = {
        id: uid(),
        name: patch.name.trim(),
        emoji: patch.emoji ?? "💪",
        color: patch.color ?? "#6fbf8e",
        createdAt: Date.now(),
        completions: [],
        ...patch,
      };
      set((s) => ({ ...s, habits: [...s.habits, nextHabit] }));
      toast("Habit created — check it off below", "ok");
    }
    setDialog({ open: false, habit: null });
  };

  const remove = async (h: Habit) => {
    const ok = await confirm({
      title: "Delete habit",
      body: `“${h.name}” and its ${h.completions.length} logged day(s) will be removed.`,
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    const now = Date.now();
    set((s) => ({
      ...s,
      habits: s.habits.filter((x) => x.id !== h.id),
      deleted: { ...s.deleted, habits: { ...(s.deleted?.habits ?? {}), [h.id]: now } },
    }));
    deleteFromDb("habits", h.id).catch(() => {});
    toast("Habit deleted", "warn");
  };

  const toggleDay = (h: Habit, iso: string, forceReset?: boolean) => {
    if (iso > today) return;
    const target = Math.max(1, h.targetCount ?? 1);
    const has = h.completions.includes(iso);

    if (target > 1 && iso === today && !forceReset) {
      const currentCount = h.dailyCounts?.[iso] ?? (has ? target : 0);
      const nextCount = currentCount >= target ? 0 : currentCount + 1;
      const nowDone = nextCount >= target;
      if (state.settings.soundFeedback !== false) {
        if (nowDone && !has) playHabitChime();
        else if (nextCount === 0 && has) playTimerToggleSound(true);
        else playTimerToggleSound(false);
      }

      set((s) => ({
        ...s,
        habits: s.habits.map((x) => {
          if (x.id !== h.id) return x;
          const nextCounts = { ...(x.dailyCounts ?? {}), [iso]: nextCount };
          const nextCompletions = nowDone
            ? x.completions.includes(iso)
              ? x.completions
              : [...x.completions, iso]
            : x.completions.filter((d) => d !== iso);
          return { ...x, dailyCounts: nextCounts, completions: nextCompletions };
        }),
      }));
      return { nowDone, nextCount, target };
    }

    if (state.settings.soundFeedback !== false) {
      if (!has) playHabitChime();
      else playTimerToggleSound(true);
    }
    set((s) => ({
      ...s,
      habits: s.habits.map((x) => {
        if (x.id !== h.id) return x;
        const nextCounts = { ...(x.dailyCounts ?? {}) };
        if (has) delete nextCounts[iso];
        else if (target > 1) nextCounts[iso] = target;
        return {
          ...x,
          dailyCounts: nextCounts,
          completions: has ? x.completions.filter((d) => d !== iso) : [...x.completions, iso],
        };
      }),
    }));
    return { nowDone: !has, nextCount: !has ? target : 0, target };
  };

  const ringPct =
    todaySummary.scheduledCount > 0 ? Math.round((todaySummary.doneToday / todaySummary.scheduledCount) * 100) : 0;
  const ringR = 18;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC * (1 - ringPct / 100);

  return (
    <div className="flex flex-col gap-5 w-full min-w-0">
      <PageHeader
        eyebrow="Consistency & streaks"
        title="Habits"
        subtitle="Schedule days and times — rest days never break your streak."
        actions={
          <>
            {todaySummary.scheduledCount > 0 && (
              <div className="flex items-center gap-3 rounded-[10px] border border-[var(--line)] bg-[var(--panel)] px-3 py-1.5">
                <svg width="36" height="36" viewBox="0 0 44 44" className="shrink-0 -rotate-90">
                  <circle cx="22" cy="22" r={ringR} fill="none" stroke="var(--line)" strokeWidth="4.5" />
                  <circle
                    cx="22"
                    cy="22"
                    r={ringR}
                    fill="none"
                    stroke="var(--ok)"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeDasharray={ringC}
                    strokeDashoffset={ringOffset}
                    style={{ transition: "stroke-dashoffset 0.35s ease" }}
                  />
                </svg>
                <div className="leading-tight">
                  <div className="font-mono text-[12.5px] font-semibold tabular-nums text-[var(--text)]">
                    {todaySummary.doneToday}/{todaySummary.scheduledCount} · {ringPct}%
                  </div>
                  <div className="font-mono text-[10.5px] tabular-nums text-[var(--mut)]">
                    {todaySummary.adherence}% 7d adherence
                  </div>
                </div>
              </div>
            )}
            {archivedCount > 0 && (
              <ActionButton
                variant={showArchived ? "primary" : "secondary"}
                size="sm"
                onClick={() => setShowArchived((v) => !v)}
              >
                <Archive size={13} />
                {showArchived ? "Hide archived" : `Archived (${archivedCount})`}
              </ActionButton>
            )}
            <ActionButton variant="primary" size="md" onClick={() => setDialog({ open: true, habit: null })}>
              <Plus size={14} /> New habit
            </ActionButton>
          </>
        }
      />

      <PillTabs
        value={pillarFilter}
        onChange={setPillarFilter}
        ariaLabel="Filter habits by Life Ring"
        tabs={[
          { id: "all", label: "All", count: pillarCounts.all },
          { id: "body", label: "Body", count: pillarCounts.body },
          { id: "mind", label: "Mind", count: pillarCounts.mind },
          { id: "life", label: "Life", count: pillarCounts.life },
        ]}
      />

      {visibleHabits.some((h) => !h.archived) && (
        <Surface padding="md">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="text-[13.5px] font-semibold text-[var(--text)]">
                Habit Consistency Matrix
              </div>
              <p className="text-[12px] text-[var(--mut)]">
                28-day daily completion across active habits · hover any tile for exact totals.
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-3 font-mono text-[11.5px] tabular-nums text-[var(--mut)]">
                <span>
                  Today:{" "}
                  <strong className="text-[var(--text)]">
                    {todaySummary.doneToday}/{todaySummary.scheduledCount}
                  </strong>
                </span>
                <span>
                  7d Adherence:{" "}
                  <strong className="text-[var(--ok)]">{todaySummary.adherence}%</strong>
                </span>
              </div>
            </div>
            <div className="w-full sm:w-[240px] shrink-0">
              <HabitHeatmap28 days={heatmapDays} />
            </div>
          </div>
        </Surface>
      )}

      {visibleHabits.length === 0 ? (
        <Surface padding="lg">
          <EmptyState
            icon={Flame}
            title={state.habits.length === 0 ? "No habits yet" : "No habits in this view"}
            description="Small scheduled actions, tracked honestly. Rest days keep your streak intact."
            ctaLabel="New habit"
            onCta={() => setDialog({ open: true, habit: null })}
          />
        </Surface>
      ) : (
        <div className="stagger grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visibleHabits.map((h) => {
            const st = streakStats(h.completions, h);
            const doneToday = h.completions.includes(today);
            const scheduledToday = isHabitScheduledOnDay(h, today);
            const target = Math.max(1, h.targetCount ?? 1);
            const todayCount = h.dailyCounts?.[today] ?? (doneToday ? target : 0);
            const editing = backfillId === h.id;
            const proj = h.linkedProjectId ? state.projects.find((p) => p.id === h.linkedProjectId) : null;
            const multiR = 14;
            const multiC = 2 * Math.PI * multiR;
            const multiPct = target > 1 ? Math.min(1, todayCount / target) : doneToday ? 1 : 0;
            const freqLabel =
              h.frequency === "weekdays"
                ? "Weekdays"
                : h.frequency === "custom"
                ? (h.daysOfWeek ?? []).map((d) => WEEKDAY_LABELS[d]).join(" · ") || "Custom"
                : "Every day";

            return (
              <Surface
                key={h.id}
                padding="none"
                className={cn("overflow-hidden flex flex-col justify-between", h.archived && "opacity-70")}
              >
                <div className="flex flex-col gap-2.5 px-4 py-3.5 border-b border-[var(--line)]">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--line)] bg-[var(--panel2)] text-[17px]">
                        {h.emoji}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--text)] leading-snug break-words">
                          {h.name}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span className="rounded-[6px] border border-[var(--line)] bg-[var(--panel2)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--mut)]">
                            {freqLabel}
                          </span>
                          {h.archived && (
                            <span className="rounded-[6px] border border-[var(--line)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--mut)]">
                              Archived
                            </span>
                          )}
                          {proj && (
                            <span className="chip !py-0 text-[10px] font-medium">
                              <span className="h-1.5 w-1.5 rounded-full" style={{ background: proj.color }} />
                              {proj.name}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <div
                        className="rounded-[8px] border px-2 py-1 text-right"
                        style={{
                          borderColor: st.current > 0 ? "color-mix(in oklab, var(--ok) 40%, transparent)" : "var(--line)",
                          background: st.current > 0 ? "color-mix(in oklab, var(--ok) 12%, transparent)" : "var(--panel2)",
                        }}
                      >
                        <div
                          className="font-mono text-[14px] font-bold tabular-nums leading-none"
                          style={{ color: st.current > 0 ? "var(--ok)" : "var(--mut)" }}
                        >
                          {st.current}d
                        </div>
                        <div className="text-[8.5px] font-semibold uppercase tracking-[0.06em] text-[var(--mut)] mt-0.5">
                          Streak
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => setBackfillId(editing ? null : h.id)}
                          title={editing ? "Done editing past days" : "Edit past days"}
                          className={cn(
                            "p-1.5 rounded-[8px] border cursor-pointer transition-colors",
                            editing
                              ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                              : "border-transparent text-[var(--mut)] hover:text-[var(--text)] hover:bg-[var(--panel2)]"
                          )}
                        >
                          {editing ? <X size={13} /> : <Lock size={13} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDialog({ open: true, habit: h })}
                          title="Edit habit"
                          className="p-1.5 rounded-[8px] text-[var(--mut)] hover:text-[var(--text)] hover:bg-[var(--panel2)] cursor-pointer"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(h)}
                          title="Delete habit"
                          className="p-1.5 rounded-[8px] text-[var(--mut)] hover:text-[var(--danger)] hover:bg-[var(--panel2)] cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="text-[11px] font-mono tabular-nums flex flex-wrap items-center gap-2 text-[var(--mut)]">
                    {h.time && (
                      <span className="inline-flex items-center gap-1 text-[var(--text)]">
                        <Clock size={10} /> {h.time}
                        {h.durationMin ? ` (${fmtDur(h.durationMin)})` : ""}
                      </span>
                    )}
                    <span>{h.completions.length} total</span>
                    <span>·</span>
                    <span>best {st.longest}d</span>
                    <span>·</span>
                    <span>skip {st.longestGap}d</span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3.5 min-w-0">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => {
                      const res = toggleDay(h, today);
                      if (res && target > 1) {
                        toast(
                          res.nowDone
                            ? `“${h.name}” target reached (${res.nextCount}/${target})`
                            : `“${h.name}” progress: ${res.nextCount}/${target}`,
                          res.nowDone ? "ok" : "warn"
                        );
                      } else {
                        const nextSt = streakStats(
                          doneToday ? h.completions.filter((d) => d !== today) : [...h.completions, today],
                          h
                        ).current;
                        toast(
                          doneToday
                            ? `“${h.name}” unchecked for today`
                            : `“${h.name}” done today — streak ${nextSt}d`,
                          doneToday ? "warn" : "ok"
                        );
                      }
                    }}
                    className="relative overflow-hidden flex items-center gap-2.5 rounded-[10px] border px-3.5 py-2.5 transition-colors shrink-0 min-w-[155px] cursor-pointer"
                    style={{
                      borderColor: doneToday ? "var(--ok)" : "var(--line)",
                      background: "var(--panel2)",
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 transition-[width] duration-300 ease-out"
                      style={{
                        width: `${Math.round(multiPct * 100)}%`,
                        background: "color-mix(in oklab, var(--ok) 18%, transparent)",
                      }}
                    />
                    {target > 1 ? (
                      <div className="relative z-10 flex h-8 w-8 items-center justify-center shrink-0">
                        <svg width="32" height="32" viewBox="0 0 36 36" className="-rotate-90">
                          <circle cx="18" cy="18" r={multiR} fill="none" stroke="var(--line)" strokeWidth="3.5" />
                          <circle
                            cx="18"
                            cy="18"
                            r={multiR}
                            fill="none"
                            stroke="var(--ok)"
                            strokeWidth="3.5"
                            strokeLinecap="round"
                            strokeDasharray={multiC}
                            strokeDashoffset={multiC * (1 - multiPct)}
                          />
                        </svg>
                        <span className="absolute font-mono text-[10px] font-bold tabular-nums text-[var(--text)]">
                          {doneToday ? <Check size={12} className="text-[var(--ok)]" /> : "+1"}
                        </span>
                      </div>
                    ) : (
                      <span
                        className="relative z-10 flex h-7 w-7 items-center justify-center rounded-[7px] border shrink-0 transition-colors"
                        style={{
                          background: doneToday ? "var(--ok)" : "var(--panel)",
                          borderColor: doneToday ? "var(--ok)" : "var(--line)",
                        }}
                      >
                        <Check
                          size={14}
                          strokeWidth={2.5}
                          style={{ color: doneToday ? "var(--on-accent)" : "var(--mut)", opacity: doneToday ? 1 : 0.45 }}
                        />
                      </span>
                    )}
                    <span className="relative z-10 text-left">
                      <span className="block font-mono text-[12.5px] font-semibold tabular-nums text-[var(--text)]">
                        {target > 1 ? `${todayCount}/${target} today` : doneToday ? "Done today" : scheduledToday ? "Complete" : "Rest (+bonus)"}
                      </span>
                      <span className="block font-mono text-[10px] tabular-nums text-[var(--mut)]">
                        {fmtDayShort(today)}
                      </span>
                    </span>
                  </motion.button>

                  <div className="overflow-x-auto scrollbar-none py-1 min-w-0 flex sm:justify-end">
                    <div className="inline-flex gap-[2px] shrink-0">
                      {weeks.map((week, wi) => (
                        <div key={wi} className="flex flex-col gap-[2px]">
                          {week.map((iso) => {
                            const done = h.completions.includes(iso);
                            const scheduled = isHabitScheduledOnDay(h, iso);
                            const future = iso > today;
                            const locked = future || (!editing && iso !== today);
                            const isToday = iso === today;
                            const canClick = !future && (editing || isToday);
                            const countVal = h.dailyCounts?.[iso] ?? (done ? target : 0);
                            const ratio = target > 1 ? Math.min(1, countVal / target) : done ? 1 : 0;
                            const fillColor = done
                              ? "var(--ok)"
                              : ratio > 0
                              ? "color-mix(in oklab, var(--ok) 45%, transparent)"
                              : "var(--panel2)";
                            return (
                              <button
                                key={iso}
                                type="button"
                                onClick={() => canClick && toggleDay(h, iso)}
                                onMouseEnter={() => setHoverDay(iso)}
                                onMouseLeave={() => setHoverDay(null)}
                                disabled={locked}
                                title={`${fmtDayShort(iso)}${!scheduled && !done ? " · rest day" : ""}${future ? " · future (locked)" : locked ? " · locked — unlock via padlock" : done ? " · done" : ""}`}
                                className="h-[13px] w-[13px] rounded-[3px] transition-transform"
                                style={{
                                  background: fillColor,
                                  border: done
                                    ? "1px solid var(--ok)"
                                    : isToday
                                    ? "1.5px solid var(--ok)"
                                    : scheduled
                                    ? "1px solid var(--line)"
                                    : "1px dashed color-mix(in srgb, var(--line) 60%, transparent)",
                                  opacity: future ? 0.25 : !scheduled && !done ? 0.4 : 1,
                                  cursor: canClick ? "pointer" : future ? "not-allowed" : "default",
                                  transform: hoverDay === iso && canClick ? "scale(1.28)" : "scale(1)",
                                }}
                                aria-label={iso}
                              />
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {(hoverDay && hoverDay <= today) || editing ? (
                  <div
                    className="flex items-center justify-between gap-2 border-t border-[var(--line)] px-4 py-2 text-[11px] font-mono tabular-nums"
                    style={{
                      color: editing ? "var(--warn)" : "var(--mut)",
                      background: editing ? "color-mix(in oklab, var(--warn) 10%, transparent)" : "var(--bg)",
                    }}
                  >
                    {editing ? (
                      <span className="flex items-center gap-1.5 font-sans font-medium">
                        <Pencil size={11} /> Backfill mode active: click any past day to toggle.
                      </span>
                    ) : (
                      <span>
                        {fmtNoteName(hoverDay!)}
                        {h.completions.includes(hoverDay!) ? " · completed" : !isHabitScheduledOnDay(h, hoverDay!) ? " · rest day" : " · missed"}
                      </span>
                    )}
                  </div>
                ) : null}
              </Surface>
            );
          })}
        </div>
      )}

      <HabitDialogModal
        open={dialog.open}
        habit={dialog.habit}
        activeProjects={activeProjects}
        onClose={() => setDialog({ open: false, habit: null })}
        onSave={handleSaveHabit}
      />
    </div>
  );
}
