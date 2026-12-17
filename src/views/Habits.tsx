import { useMemo, useState } from "react";
import { Archive, Calendar, Check, Clock, Flame, Lock, Pencil, Plus, Trash2, X } from "lucide-react";
import { motion } from "framer-motion";
import type { Habit } from "../types";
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
import { playHabitChime, playTimerToggleSound } from "../utils/audio";
import { Btn, ColorPicker, EmojiPicker, EmptyState, Labeled, Modal, TextInput, cn } from "../components/ui";

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DURATION_OPTIONS = [15, 30, 45, 60];

export function HabitsView() {
  const { state, set, toast, confirm } = useApp();
  const today = todayIso();
  const [dialog, setDialog] = useState<{ open: boolean; habit: Habit | null }>({ open: false, habit: null });
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("💪");
  const [color, setColor] = useState("#6fbf8e");
  const [frequency, setFrequency] = useState<"daily" | "weekdays" | "custom">("daily");
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([0, 2, 4]);
  const [time, setTime] = useState("");
  const [durationMin, setDurationMin] = useState<number>(30);
  const [targetCount, setTargetCount] = useState<number>(1);
  const [linkedProjectId, setLinkedProjectId] = useState<string>("");
  const [archived, setArchived] = useState(false);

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

  const visibleHabits = useMemo(
    () => state.habits.filter((h) => (showArchived ? true : !h.archived)),
    [state.habits, showArchived]
  );

  const archivedCount = useMemo(
    () => state.habits.filter((h) => !!h.archived).length,
    [state.habits]
  );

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
    return {
      doneToday: doneTodayCount,
      scheduledCount: scheduledToday.length,
      adherence,
    };
  }, [state.habits, today]);

  const openDialog = (h: Habit | null) => {
    setDialog({ open: true, habit: h });
    setName(h?.name ?? "");
    setEmoji(h?.emoji ?? "💪");
    setColor(h?.color ?? "#6fbf8e");
    setFrequency(h?.frequency ?? "daily");
    setDaysOfWeek(h?.daysOfWeek && h.daysOfWeek.length > 0 ? h.daysOfWeek : [0, 2, 4]);
    setTime(h?.time ?? "");
    setDurationMin(h?.durationMin ?? 30);
    setTargetCount(Math.max(1, h?.targetCount ?? 1));
    setLinkedProjectId(h?.linkedProjectId ?? "");
    setArchived(!!h?.archived);
  };

  const toggleCustomDay = (dayIdx: number) => {
    setDaysOfWeek((prev) =>
      prev.includes(dayIdx)
        ? prev.length > 1
          ? prev.filter((d) => d !== dayIdx)
          : prev
        : [...prev, dayIdx].sort((a, b) => a - b)
    );
  };

  const save = () => {
    if (!name.trim()) return toast("Habit needs a name", "err");
    const cleanTarget = Math.max(1, Math.min(20, Math.round(targetCount || 1)));
    const cleanDays =
      frequency === "custom"
        ? daysOfWeek
        : frequency === "weekdays"
        ? [0, 1, 2, 3, 4]
        : undefined;

    const patch: Partial<Habit> = {
      name: name.trim(),
      emoji,
      color,
      frequency,
      daysOfWeek: cleanDays,
      time: time.trim() || undefined,
      durationMin: time.trim() ? durationMin : undefined,
      targetCount: cleanTarget > 1 ? cleanTarget : 1,
      linkedProjectId: linkedProjectId || null,
      archived,
    };

    if (dialog.habit) {
      set((s) => ({
        ...s,
        habits: s.habits.map((h) => (h.id === dialog.habit!.id ? { ...h, ...patch } : h)),
      }));
      toast("Habit updated", "ok");
    } else {
      const nextHabit: Habit = {
        id: uid(),
        name: name.trim(),
        emoji,
        color,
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
      deleted: {
        ...s.deleted,
        habits: { ...(s.deleted?.habits ?? {}), [h.id]: now },
      },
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
      if (nowDone && !has) {
        if (state.settings.soundFeedback !== false) playHabitChime();
      } else if (nextCount === 0 && has) {
        if (state.settings.soundFeedback !== false) playTimerToggleSound(true);
      } else if (state.settings.soundFeedback !== false) {
        playTimerToggleSound(false);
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

    if (!has) {
      if (state.settings.soundFeedback !== false) playHabitChime();
    } else {
      if (state.settings.soundFeedback !== false) playTimerToggleSound(true);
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
    todaySummary.scheduledCount > 0
      ? Math.round((todaySummary.doneToday / todaySummary.scheduledCount) * 100)
      : 0;
  const ringR = 18;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC * (1 - ringPct / 100);

  return (
    <div className="flex flex-col gap-4">
      {/* Header with Today Completion Ring & Weekly Adherence */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[24px] font-bold tracking-tight">Habits</h1>
          <p className="text-[13px] font-semibold" style={{ color: "var(--mut)" }}>
            Schedule days & times · rest days never break your streak
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {todaySummary.scheduledCount > 0 && (
            <div
              className="flex items-center gap-3 rounded-2xl border px-3.5 py-2"
              style={{ borderColor: "var(--line)", background: "var(--panel)" }}
            >
              <svg width="44" height="44" viewBox="0 0 44 44" className="shrink-0 -rotate-90">
                <circle
                  cx="22"
                  cy="22"
                  r={ringR}
                  fill="none"
                  stroke="var(--panel2)"
                  strokeWidth="4.5"
                />
                <circle
                  cx="22"
                  cy="22"
                  r={ringR}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeDasharray={ringC}
                  strokeDashoffset={ringOffset}
                  style={{ transition: "stroke-dashoffset 0.35s ease" }}
                />
              </svg>
              <div className="leading-tight">
                <div className="text-[13px] font-bold tabular-nums">
                  {todaySummary.doneToday}/{todaySummary.scheduledCount} done today
                </div>
                <div className="text-[11px] font-semibold tabular-nums" style={{ color: "var(--mut)" }}>
                  {todaySummary.adherence}% 7-day adherence
                </div>
              </div>
            </div>
          )}

          {archivedCount > 0 && (
            <Btn
              variant={showArchived ? "primary" : "outline"}
              size="sm"
              onClick={() => setShowArchived((v) => !v)}
            >
              <Archive size={13} />
              <span>{showArchived ? "Hide Archived" : `Archived (${archivedCount})`}</span>
            </Btn>
          )}

          <Btn variant="primary" onClick={() => openDialog(null)}>
            <Plus size={13} /> Habit
          </Btn>
        </div>
      </div>

      {visibleHabits.length === 0 && (
        <div className="card">
          <EmptyState
            icon={Flame}
            title={state.habits.length === 0 ? "No habits yet" : "All habits are archived"}
            body="Small scheduled actions, tracked honestly. Rest days keep your streak intact."
          >
            <Btn variant="primary" onClick={() => openDialog(null)}>
              <Plus size={13} /> New habit
            </Btn>
          </EmptyState>
        </div>
      )}

      <div className="stagger flex flex-col gap-4">
        {visibleHabits.map((h) => {
          const st = streakStats(h.completions, h);
          const doneToday = h.completions.includes(today);
          const scheduledToday = isHabitScheduledOnDay(h, today);
          const target = Math.max(1, h.targetCount ?? 1);
          const todayCount = h.dailyCounts?.[today] ?? (doneToday ? target : 0);
          const editing = backfillId === h.id;
          const proj = h.linkedProjectId
            ? state.projects.find((p) => p.id === h.linkedProjectId)
            : null;

          const freqLabel =
            h.frequency === "weekdays"
              ? "Weekdays"
              : h.frequency === "custom"
              ? (h.daysOfWeek ?? []).map((d) => WEEKDAY_LABELS[d]).join(" · ") || "Custom"
              : "Every day";

          return (
            <div
              key={h.id}
              className={cn("card card-hover overflow-hidden", h.archived && "opacity-70")}
            >
              <div
                className="flex flex-wrap items-center gap-3 px-4 py-3"
                style={{ borderBottom: "1px solid var(--line)" }}
              >
                <span
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-[19px]"
                  style={{ background: `color-mix(in srgb, ${h.color} 20%, transparent)` }}
                >
                  {h.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-[15.5px] font-bold tracking-tight">
                      {h.name}
                    </span>
                    <span className="h-[9px] w-[9px] rounded-full" style={{ background: h.color }} />
                    {h.archived && (
                      <span className="chip !py-0 text-[10px] font-bold text-[var(--mut)]">
                        Archived
                      </span>
                    )}
                    {proj && (
                      <span className="chip !py-0 text-[10px] font-semibold">
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ background: proj.color }}
                        />
                        #{proj.name}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-semibold flex flex-wrap items-center gap-1.5 mt-0.5" style={{ color: "var(--mut)" }}>
                    <span>{freqLabel}</span>
                    {h.time && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 tabular-nums text-[var(--text)]">
                          <Clock size={10} /> {h.time}
                          {h.durationMin ? ` (${fmtDur(h.durationMin)})` : ""}
                        </span>
                      </>
                    )}
                    <span>·</span>
                    <span className="tabular-nums">{h.completions.length} day(s)</span>
                    <span>·</span>
                    {st.current > 0 ? (
                      <b className="tabular-nums" style={{ color: "var(--accent)" }}>
                        {st.current}-day streak
                      </b>
                    ) : (
                      <span>no active streak</span>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 w-full sm:w-auto sm:ml-auto">
                  <div className="flex items-center gap-1.5 w-full sm:w-auto">
                    {[
                      { k: "Longest streak", v: `${st.longest}d`, strong: true },
                      { k: "Longest skip", v: `${st.longestGap}d` },
                    ].map((x) => (
                      <div
                        key={x.k}
                        className="rounded-xl border px-2.5 py-1 text-center min-w-0"
                        style={{ borderColor: "var(--line)", background: "var(--bg)" }}
                      >
                        <div
                          className="font-mono text-[13px] font-bold tabular-nums truncate"
                          style={{ color: x.strong ? "var(--accent)" : "var(--text)" }}
                        >
                          {x.v}
                        </div>
                        <div
                          className="text-[8.5px] font-bold uppercase tracking-wider truncate"
                          style={{ color: "var(--mut)" }}
                        >
                          {x.k}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5 w-full sm:w-auto justify-between sm:justify-start mt-1 sm:mt-0">
                    <Btn
                      size="sm"
                      variant={editing ? "primary" : "outline"}
                      onClick={() => setBackfillId(editing ? null : h.id)}
                    >
                      {editing ? (
                        <>
                          <X size={11} /> Done editing
                        </>
                      ) : (
                        <>
                          <Lock size={11} /> Edit past days
                        </>
                      )}
                    </Btn>
                    <div className="flex gap-1">
                      <Btn size="sm" variant="ghost" onClick={() => openDialog(h)} title="Edit habit">
                        <Pencil size={12} />
                      </Btn>
                      <Btn size="sm" variant="ghost" onClick={() => remove(h)} title="Delete habit">
                        <Trash2 size={12} />
                      </Btn>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-3 min-w-0 overflow-hidden">
                {/* Today Toggle / Multi-Count Control */}
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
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
                  className="flex flex-col gap-1.5 rounded-2xl border-2 px-4 py-2.5 transition-colors shrink-0 min-w-[165px]"
                  style={{
                    borderColor: doneToday ? h.color : "var(--line)",
                    background: doneToday
                      ? `color-mix(in srgb, ${h.color} 18%, transparent)`
                      : "var(--bg)",
                    cursor: "pointer",
                  }}
                >
                  <div className="flex items-center gap-2.5">
                    <motion.span
                      key={`${h.id}-${doneToday}-${todayCount}`}
                      initial={{ scale: 0.85 }}
                      animate={{ scale: doneToday ? [0.7, 1.15, 1] : 1 }}
                      transition={{ duration: 0.2 }}
                      className="flex h-7 w-7 items-center justify-center rounded-full shrink-0"
                      style={{ background: doneToday ? h.color : "var(--panel2)" }}
                    >
                      {target > 1 && !doneToday ? (
                        <span className="text-[11px] font-bold tabular-nums" style={{ color: "var(--text)" }}>
                          +1
                        </span>
                      ) : (
                        <Check
                          size={15}
                          style={{
                            color: doneToday ? "var(--on-accent)" : "var(--mut)",
                            opacity: doneToday ? 1 : 0.5,
                          }}
                        />
                      )}
                    </motion.span>
                    <span className="text-left">
                      <span className="block text-[13px] font-bold tabular-nums">
                        {target > 1
                          ? doneToday
                            ? `Done (${todayCount}/${target})`
                            : `${todayCount}/${target} today`
                          : doneToday
                          ? "Done today"
                          : scheduledToday
                          ? "Mark today"
                          : "Rest day (+bonus)"}
                      </span>
                      <span className="block text-[10.5px] font-semibold" style={{ color: "var(--mut)" }}>
                        {fmtDayShort(today)}
                      </span>
                    </span>
                  </div>
                  {target > 1 && (
                    <div className="h-1.5 w-full rounded-full overflow-hidden bg-[var(--panel2)]">
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{
                          width: `${Math.min(100, (todayCount / target) * 100)}%`,
                          background: h.color,
                        }}
                      />
                    </div>
                  )}
                </motion.button>

                {/* 12-week grid */}
                <div className="w-full overflow-x-auto scrollbar-none py-1 min-w-0">
                  <div className="inline-flex gap-1">
                    {weeks.map((week, wi) => (
                      <div key={wi} className="flex flex-col gap-1">
                        {week.map((iso) => {
                          const done = h.completions.includes(iso);
                          const scheduled = isHabitScheduledOnDay(h, iso);
                          const future = iso > today;
                          const locked = future || (!editing && iso !== today);
                          const isToday = iso === today;
                          const canClick = !future && (editing || isToday);
                          return (
                            <button
                              key={iso}
                              type="button"
                              onClick={() => canClick && toggleDay(h, iso)}
                              onMouseEnter={() => setHoverDay(iso)}
                              onMouseLeave={() => setHoverDay(null)}
                              disabled={locked}
                              title={`${fmtDayShort(iso)}${
                                !scheduled && !done ? " · rest day" : ""
                              }${
                                future
                                  ? " · future (locked)"
                                  : locked
                                  ? " · locked — use Edit past days"
                                  : done
                                  ? " · done"
                                  : ""
                              }`}
                              className="h-[14px] w-[14px] rounded-[3.5px] transition-all"
                              style={{
                                background: done
                                  ? h.color
                                  : "color-mix(in srgb, var(--panel2) 80%, var(--bg) 20%)",
                                border: done
                                  ? `1.5px solid color-mix(in srgb, ${h.color} 70%, var(--text) 30%)`
                                  : scheduled
                                  ? "1.5px solid color-mix(in srgb, var(--text) 24%, var(--line) 76%)"
                                  : "1px dashed color-mix(in srgb, var(--mut) 35%, transparent)",
                                outline: isToday ? `2px solid ${done ? "var(--text)" : h.color}` : "none",
                                outlineOffset: 1.5,
                                opacity: future ? 0.25 : !scheduled && !done ? 0.4 : locked && !done ? 0.8 : 1,
                                cursor: canClick ? "pointer" : future ? "not-allowed" : "default",
                                transform: hoverDay === iso && canClick ? "scale(1.35)" : "scale(1)",
                              }}
                              aria-label={iso}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>

                {hoverDay && hoverDay <= today && (
                  <span className="chip text-[10.5px] shrink-0" style={{ color: "var(--mut)" }}>
                    {fmtNoteName(hoverDay)}
                    {h.completions.includes(hoverDay)
                      ? " · done"
                      : !isHabitScheduledOnDay(h, hoverDay)
                      ? " · rest day"
                      : ""}
                  </span>
                )}
              </div>

              {editing && (
                <div
                  className="flex items-center gap-2 border-t px-4 py-2 text-[11.5px] font-semibold"
                  style={{
                    borderColor: "var(--line)",
                    color: "var(--warn)",
                    background: "color-mix(in srgb, var(--warn) 8%, transparent)",
                  }}
                >
                  <Pencil size={12} /> Backfill mode: click any past day to check or uncheck it. Future days stay locked.
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Upgraded Habit Create / Edit Modal */}
      <Modal
        open={dialog.open}
        onClose={() => setDialog({ open: false, habit: null })}
        title={dialog.habit ? "Edit habit" : "New habit"}
        width={520}
        footer={
          <>
            <Btn variant="ghost" onClick={() => setDialog({ open: false, habit: null })}>
              Cancel
            </Btn>
            <Btn variant="primary" onClick={save}>
              {dialog.habit ? "Save" : "Create"}
            </Btn>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Labeled label="Name">
            <TextInput
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Morning workout or Drink water"
            />
          </Labeled>

          {/* Frequency Selector */}
          <Labeled label="Schedule Frequency" hint="Unscheduled rest days never break your streak">
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: "daily", label: "Every day" },
                    { id: "weekdays", label: "Weekdays" },
                    { id: "custom", label: "Custom days" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFrequency(opt.id)}
                    className={cn(
                      "rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer transition-colors",
                      frequency === opt.id
                        ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                        : "border-[var(--line)] bg-[var(--panel2)] text-[var(--mut)] hover:text-[var(--text)]"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {frequency === "custom" && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {WEEKDAY_LABELS.map((lbl, idx) => {
                    const active = daysOfWeek.includes(idx);
                    return (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => toggleCustomDay(idx)}
                        className={cn(
                          "rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors",
                          active
                            ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                            : "border-[var(--line)] bg-[var(--panel2)] text-[var(--mut)]"
                        )}
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </Labeled>

          {/* Optional Calendar Time + Duration */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Labeled label="Calendar Time (Optional)" hint="Shows on Calendar grid">
              <div className="flex items-center gap-1.5">
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="inp flex-1 text-xs font-semibold tabular-nums"
                />
                {time && (
                  <button
                    type="button"
                    onClick={() => setTime("")}
                    className="p-2 rounded-lg border border-[var(--line)] text-[var(--mut)] hover:text-[var(--text)] cursor-pointer"
                    title="Clear scheduled time"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </Labeled>

            <Labeled label="Duration" hint="Used when scheduled">
              <div className="grid grid-cols-4 gap-1">
                {DURATION_OPTIONS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={!time}
                    onClick={() => setDurationMin(m)}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold tabular-nums cursor-pointer disabled:opacity-40 transition-colors",
                      durationMin === m
                        ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                        : "border-[var(--line)] bg-[var(--panel2)] text-[var(--mut)]"
                    )}
                  >
                    {m}m
                  </button>
                ))}
              </div>
            </Labeled>
          </div>

          {/* Daily Target Count & Linked Project */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Labeled label="Daily Target Count" hint="1 = simple checkoff, up to 20">
              <input
                type="number"
                min={1}
                max={20}
                value={targetCount}
                onChange={(e) => setTargetCount(Number(e.target.value))}
                className="inp w-full text-xs font-semibold tabular-nums"
              />
            </Labeled>

            <Labeled label="Linked Project (Optional)">
              <select
                value={linkedProjectId}
                onChange={(e) => setLinkedProjectId(e.target.value)}
                className="inp w-full text-xs font-semibold"
              >
                <option value="">None</option>
                {activeProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.emoji} {p.name}
                  </option>
                ))}
              </select>
            </Labeled>
          </div>

          <Labeled label="Emoji">
            <EmojiPicker value={emoji} onChange={setEmoji} />
          </Labeled>
          <Labeled label="Colour" hint="custom hex always available">
            <ColorPicker value={color} onChange={setColor} />
          </Labeled>

          {dialog.habit && (
            <label className="flex items-center justify-between rounded-xl border px-3 py-2.5 cursor-pointer" style={{ borderColor: "var(--line)", background: "var(--panel2)" }}>
              <div>
                <div className="text-xs font-bold">Archive this habit</div>
                <div className="text-[11px]" style={{ color: "var(--mut)" }}>
                  Hides from daily lists without deleting past streak history
                </div>
              </div>
              <input
                type="checkbox"
                checked={archived}
                onChange={(e) => setArchived(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </label>
          )}
        </div>
      </Modal>
    </div>
  );
}
