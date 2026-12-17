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
import { LiquidHabitTile } from "../components/softhour/LiquidHabitTile";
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
    <div className="flex flex-col gap-5">
      {/* Hero Progress Header */}
      <div className="rounded-[12px] border border-[var(--line)] bg-[var(--panel)] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-sans text-[22px] sm:text-[24px] font-semibold tracking-[-0.02em] text-[var(--text)]">
            Habits
          </h1>
          <p className="text-[13px] mt-0.5" style={{ color: "var(--mut)" }}>
            Schedule days & times · rest days never break your streak
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {todaySummary.scheduledCount > 0 && (
            <div
              className="flex items-center gap-3 rounded-[8px] border px-3.5 py-2"
              style={{ borderColor: "var(--line)", background: "var(--panel2)" }}
            >
              <svg width="42" height="42" viewBox="0 0 44 44" className="shrink-0 -rotate-90">
                <circle
                  cx="22"
                  cy="22"
                  r={ringR}
                  fill="none"
                  stroke="var(--line)"
                  strokeWidth="4.5"
                />
                <circle
                  cx="22"
                  cy="22"
                  r={ringR}
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeDasharray={ringC}
                  strokeDashoffset={ringOffset}
                  style={{ transition: "stroke-dashoffset 0.35s ease" }}
                />
              </svg>
              <div className="leading-tight">
                <div className="font-mono text-[13px] font-semibold tabular-nums text-[var(--text)]">
                  {todaySummary.doneToday}/{todaySummary.scheduledCount} · {ringPct}%
                </div>
                <div className="font-mono text-[11px] tabular-nums" style={{ color: "var(--mut)" }}>
                  {todaySummary.adherence}% 7d adherence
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
              <span>{showArchived ? "Hide archived" : `Archived (${archivedCount})`}</span>
            </Btn>
          )}

          <Btn variant="primary" onClick={() => openDialog(null)}>
            <Plus size={13} /> New habit
          </Btn>
        </div>
      </div>

      {state.settings.uiMode !== "classic" && visibleHabits.filter((h) => !h.archived).length > 0 && (
        <section
          className="rounded-[12px] border border-[var(--line)] bg-[var(--panel)] p-4"
          style={{ contain: "layout paint style" }}
        >
          <div className="mb-3 flex items-center justify-between">
            <span className="text-[13px] font-semibold text-[var(--text)]">
              Today&apos;s Liquid Check-In
            </span>
            <span className="font-mono tabular-nums text-[11px] text-[var(--mut)]">
              Tap tile to log
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {visibleHabits
              .filter((h) => !h.archived)
              .map((h) => (
                <LiquidHabitTile
                  key={h.id}
                  habit={h}
                  dayIso={today}
                  onToggle={(hb) => toggleDay(hb, today)}
                />
              ))}
          </div>
        </section>
      )}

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

      <div className="stagger grid grid-cols-1 lg:grid-cols-2 gap-4">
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
            <div
              key={h.id}
              className={cn(
                "rounded-[12px] border border-[var(--line)] bg-[var(--panel)] overflow-hidden flex flex-col justify-between",
                h.archived && "opacity-70"
              )}
            >
              <div
                className="flex flex-wrap items-start gap-3 px-4 py-3.5"
                style={{ borderBottom: "1px solid var(--line)" }}
              >
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--line)] bg-[var(--panel2)] text-[17px]"
                >
                  {h.emoji}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-sans text-[15px] font-semibold tracking-[-0.02em] text-[var(--text)] truncate">
                      {h.name}
                    </span>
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
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ background: proj.color }}
                        />
                        {proj.name}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums flex flex-wrap items-center gap-2 mt-1" style={{ color: "var(--mut)" }}>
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

                {/* Bold Mono Streak + Actions */}
                <div className="flex items-center gap-2 shrink-0 ml-auto">
                  <div
                    className="rounded-[8px] border px-2.5 py-1 text-right"
                    style={{
                      borderColor: st.current > 0 ? "rgba(16, 185, 129, 0.35)" : "var(--line)",
                      background: st.current > 0 ? "rgba(16, 185, 129, 0.1)" : "var(--panel2)",
                    }}
                  >
                    <div
                      className="font-mono text-[15px] font-bold tabular-nums leading-none"
                      style={{ color: st.current > 0 ? "#10B981" : "var(--mut)" }}
                    >
                      {st.current}d
                    </div>
                    <div className="text-[9px] font-semibold uppercase tracking-[0.06em] text-[var(--mut)] mt-0.5">
                      Streak
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <Btn
                      size="sm"
                      variant={editing ? "primary" : "ghost"}
                      onClick={() => setBackfillId(editing ? null : h.id)}
                      title={editing ? "Done editing past days" : "Edit past days"}
                    >
                      {editing ? <X size={12} /> : <Lock size={12} />}
                    </Btn>
                    <Btn size="sm" variant="ghost" onClick={() => openDialog(h)} title="Edit habit">
                      <Pencil size={12} />
                    </Btn>
                    <Btn size="sm" variant="ghost" onClick={() => remove(h)} title="Delete habit">
                      <Trash2 size={12} />
                    </Btn>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 px-4 py-3.5 min-w-0 overflow-hidden">
                {/* Tactile Today Button / Multi-Count SVG Ring */}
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
                  className="flex items-center gap-2.5 rounded-[8px] border px-3.5 py-2.5 transition-colors shrink-0 min-w-[155px]"
                  style={{
                    borderColor: doneToday ? "#10B981" : "var(--line)",
                    background: doneToday ? "rgba(16, 185, 129, 0.12)" : "var(--panel2)",
                    cursor: "pointer",
                  }}
                >
                  {target > 1 ? (
                    <div className="relative flex h-8 w-8 items-center justify-center shrink-0">
                      <svg width="32" height="32" viewBox="0 0 36 36" className="-rotate-90">
                        <circle cx="18" cy="18" r={multiR} fill="none" stroke="var(--line)" strokeWidth="3.5" />
                        <circle
                          cx="18"
                          cy="18"
                          r={multiR}
                          fill="none"
                          stroke="#10B981"
                          strokeWidth="3.5"
                          strokeLinecap="round"
                          strokeDasharray={multiC}
                          strokeDashoffset={multiC * (1 - multiPct)}
                        />
                      </svg>
                      <span className="absolute font-mono text-[10px] font-bold tabular-nums text-[var(--text)]">
                        {doneToday ? <Check size={12} className="text-[#10B981]" /> : "+1"}
                      </span>
                    </div>
                  ) : (
                    <span
                      className="flex h-7 w-7 items-center justify-center rounded-[6px] border shrink-0 transition-colors"
                      style={{
                        background: doneToday ? "#10B981" : "var(--panel)",
                        borderColor: doneToday ? "#10B981" : "var(--line)",
                      }}
                    >
                      <Check
                        size={14}
                        strokeWidth={2.5}
                        style={{
                          color: doneToday ? "#ffffff" : "var(--mut)",
                          opacity: doneToday ? 1 : 0.45,
                        }}
                      />
                    </span>
                  )}
                  <span className="text-left">
                    <span className="block font-mono text-[12.5px] font-semibold tabular-nums text-[var(--text)]">
                      {target > 1
                        ? `${todayCount}/${target} today`
                        : doneToday
                        ? "Done today"
                        : scheduledToday
                        ? "Complete"
                        : "Rest (+bonus)"}
                    </span>
                    <span className="block font-mono text-[10px] tabular-nums" style={{ color: "var(--mut)" }}>
                      {fmtDayShort(today)}
                    </span>
                  </span>
                </motion.button>

                {/* 12-week Emerald #10B981 stepped heatmap */}
                <div className="flex-1 overflow-x-auto scrollbar-none py-1 min-w-0">
                  <div className="inline-flex gap-[3px]">
                    {weeks.map((week, wi) => (
                      <div key={wi} className="flex flex-col gap-[3px]">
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
                            ? "#10B981"
                            : ratio > 0
                            ? "rgba(16, 185, 129, 0.45)"
                            : "var(--panel2)";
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
                                  ? " · locked — unlock via padlock"
                                  : done
                                  ? " · done"
                                  : ""
                              }`}
                              className="h-[13px] w-[13px] rounded-[3px] transition-transform"
                              style={{
                                background: fillColor,
                                border: done
                                  ? "1px solid rgba(16, 185, 129, 0.85)"
                                  : isToday
                                  ? "1.5px solid #10B981"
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
                  className="flex items-center justify-between gap-2 border-t px-4 py-2 text-[11px] font-mono tabular-nums"
                  style={{
                    borderColor: "var(--line)",
                    color: editing ? "var(--warn)" : "var(--mut)",
                    background: editing ? "rgba(245, 158, 11, 0.08)" : "var(--bg)",
                  }}
                >
                  {editing ? (
                    <span className="flex items-center gap-1.5 font-sans font-medium">
                      <Pencil size={11} /> Backfill mode active: click any past day to toggle.
                    </span>
                  ) : (
                    <span>
                      {fmtNoteName(hoverDay!)}
                      {h.completions.includes(hoverDay!)
                        ? " · completed"
                        : !isHabitScheduledOnDay(h, hoverDay!)
                        ? " · rest day"
                        : " · missed"}
                    </span>
                  )}
                </div>
              ) : null}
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
