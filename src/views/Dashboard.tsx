import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ExternalLink,
  Flame,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Timer,
} from "lucide-react";
import { LIFE_LOG_PROJECT_ID, type Task } from "../types";
import { useApp } from "../store";
import { useMinuteTick } from "../context/TimerTickContext";
import {
  addDaysIso,
  fmtClock,
  fmtDateLong,
  fmtDayShort,
  fmtDur,
  fmtNoteName,
  greetingFor,
  isoDate,
  parseIso,
  sessionMinutes,
  streakStats,
  todayIso,
  trackedByDay,
  uid,
} from "../utils/core";
import { decryptText, encryptText } from "../utils/crypto";
import { getActiveVaultKey } from "../security/masterKey";
import { requestDailyNote } from "../utils/nav";
import { Btn, EmptyState, Modal, TextArea, TextInput, Toggle, cn } from "../components/ui";
import { playHabitChime, playTimerToggleSound } from "../utils/audio";
import { triggerHaptic } from "../utils/native";

const ENERGY_OPTIONS = [
  { level: 1, label: "Low" },
  { level: 2, label: "Calm" },
  { level: 3, label: "Steady" },
  { level: 4, label: "High" },
  { level: 5, label: "Peak" },
];

const MOOD_OPTIONS = [
  { value: "tired", label: "Tired" },
  { value: "rough", label: "Rough" },
  { value: "meh", label: "Neutral" },
  { value: "good", label: "Good" },
  { value: "great", label: "Great" },
  { value: "rad", label: "Focused" },
];

function hmToMin(hm: string): number {
  const [h, m] = hm.split(":").map(Number);
  return h * 60 + m;
}
function minToHm(min: number): string {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
function monthsAgo(iso: string, m: number): string {
  const d = parseIso(iso);
  const nd = new Date(d.getFullYear(), d.getMonth() - m, 1);
  const max = new Date(nd.getFullYear(), nd.getMonth() + 1, 0).getDate();
  nd.setDate(Math.min(d.getDate(), max));
  return isoDate(nd);
}

const DEFAULT_DASHBOARD_WIDGETS: Record<string, boolean> = {
  greeting: true,
  focusMetric: true,
  dayCheckin: true,
  upcomingSchedule: false,
  quickTasks: true,
  dailyNote: true,
  habitsRadar: true,
  flashback: true,
  weeklyProgress: true,
};

export function Dashboard() {
  const app = useApp();
  const { state, set, setView, requestFocus, openTaskDialog, toggleDone, toast } = app;
  const minuteTick = useMinuteTick();
  const today = todayIso();
  const [quick, setQuick] = useState("");
  const [flashTab, setFlashTab] = useState<"1w" | "1m" | "1y">("1w");
  const [showDone, setShowDone] = useState(false);
  const [energy, setEnergy] = useState(3);
  const [moodEmoji, setMoodEmoji] = useState<string | null>(null);
  const [mood, setMood] = useState("");
  const feelingInputRef = useRef<HTMLTextAreaElement | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [expandedSubtasks, setExpandedSubtasks] = useState<Record<string, boolean>>({});

  const widgets: Record<string, boolean> = {
    ...DEFAULT_DASHBOARD_WIDGETS,
    ...(state.settings.dashboardWidgets ?? {}),
  };
  const toggleWidget = (k: string) => {
    const currentVal = widgets[k] !== false;
    set((s) => ({
      ...s,
      settings: {
        ...s.settings,
        dashboardWidgets: {
          ...DEFAULT_DASHBOARD_WIDGETS,
          ...s.settings.dashboardWidgets,
          [k]: !currentVal,
        },
      },
    }));
  };

  const log = state.dayLogs[today];
  useEffect(() => {
    const l = state.dayLogs[today];
    setEnergy(l?.energy ?? 3);
    setMoodEmoji(l?.moodEmoji ?? null);
    if (document.activeElement !== feelingInputRef.current) {
      setMood(l?.mood ?? "");
    }
  }, [today, state.dayLogs]);

  /* ---------- daily note (inline, encrypted) ---------- */
  const [noteText, setNoteText] = useState("");
  const [noteStatus, setNoteStatus] = useState<"loading" | "dirty" | "saving" | "saved">("loading");
  const noteLoadedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!state.notes.some((n) => n.daily && n.day === today)) {
      const note = {
        id: uid(),
        title: fmtNoteName(today),
        folderId: "f-daily",
        createdAt: Date.now(),
        updatedAt: Date.now(),
        blob: { plain: "" },
        daily: true,
        day: today,
      };
      set((s) => (s.notes.some((n) => n.daily && n.day === today) ? s : { ...s, notes: [note, ...s.notes] }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today]);

  useEffect(() => {
    if (noteLoadedFor.current === today) return;
    const note = state.notes.find((n) => n.daily && n.day === today);
    if (!note) return;
    noteLoadedFor.current = today;
    setNoteStatus("loading");
    getActiveVaultKey()
      .then((k) => decryptText(k, note.blob))
      .then((text) => {
        if (noteLoadedFor.current === today) {
          setNoteText(text);
          setNoteStatus("saved");
        }
      });
  }, [state.notes, today]);

  useEffect(() => {
    if (noteLoadedFor.current !== today || noteStatus !== "dirty") return;
    const t = setTimeout(async () => {
      setNoteStatus("saving");
      const key = await getActiveVaultKey();
      const blob = await encryptText(key, noteText);
      set((s) => ({
        ...s,
        notes: s.notes.map((n) => (n.daily && n.day === today ? { ...n, blob, updatedAt: Date.now() } : n)),
      }));
      setNoteStatus("saved");
    }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noteText, noteStatus, today]);

  /* ---------- derived metrics ---------- */
  const tracked = useMemo(() => trackedByDay(state.sessions), [state.sessions, minuteTick]);
  const todayMin = tracked.get(today) ?? 0;
  const startOfDay = parseIso(today).getTime();
  const weekMin = useMemo(() => {
    let t = 0;
    for (let i = 0; i < 7; i++) t += tracked.get(addDaysIso(today, -i)) ?? 0;
    return t;
  }, [tracked, today]);
  const sessionsToday = useMemo(
    () => state.sessions.filter((s) => s.startedAt >= startOfDay && s.mode !== "break"),
    [state.sessions, startOfDay, minuteTick],
  );
  const anyRunning = state.sessions.some((s) => s.status === "running");

  const dueTasks = useMemo(
    () =>
      state.tasks
        .filter((t) => {
          if (state.settings.showLifeLogProject === false && t.projectId === LIFE_LOG_PROJECT_ID) return false;
          return !t.done && t.due && t.due <= today && (!t.snoozedUntil || t.snoozedUntil <= Date.now());
        })
        .sort((a, b) => {
          if (a.due !== b.due) return (a.due ?? "").localeCompare(b.due ?? "");
          const aw = a.dueTime ? 0 : 1;
          const bw = b.dueTime ? 0 : 1;
          if (aw !== bw) return aw - bw;
          const pw = { urgent: 0, high: 1, medium: 2, low: 3 };
          return pw[a.priority] - pw[b.priority];
        }),
    [state.tasks, today, state.settings.showLifeLogProject],
  );
  const doneToday = useMemo(
    () =>
      state.tasks.filter((t) => {
        if (state.settings.showLifeLogProject === false && t.projectId === LIFE_LOG_PROJECT_ID) return false;
        return t.done && t.doneAt && isoDate(new Date(t.doneAt)) === today;
      }),
    [state.tasks, today, state.settings.showLifeLogProject],
  );

  const schedule = useMemo(
    () =>
      state.tasks
        .filter((t) => {
          if (state.settings.showLifeLogProject === false && t.projectId === LIFE_LOG_PROJECT_ID) return false;
          return !t.done && t.due === today && t.dueTime;
        })
        .sort((a, b) => (a.dueTime ?? "").localeCompare(b.dueTime ?? "")),
    [state.tasks, today, state.settings.showLifeLogProject],
  );

  const [nowMin, setNowMin] = useState(() => new Date().getHours() * 60 + new Date().getMinutes());
  useEffect(() => {
    const t = setInterval(() => setNowMin(new Date().getHours() * 60 + new Date().getMinutes()), 30000);
    return () => clearInterval(t);
  }, []);
  const busyNow = schedule.find((t) => nowMin >= hmToMin(t.dueTime ?? "") && nowMin < hmToMin(t.dueTime ?? "") + t.durationMin);

  type NowUpNextItem = {
    task: Task;
    subtaskId?: string | null;
    startMin: number;
    endMin: number;
    timeStr: string;
    label: string;
    isNow: boolean;
  };
  const nowUpNext = useMemo<NowUpNextItem | null>(() => {
    const slots: NowUpNextItem[] = [];
    for (const t of state.tasks) {
      if (state.settings.showLifeLogProject === false && t.projectId === LIFE_LOG_PROJECT_ID) continue;
      if (t.done) continue;
      if (t.timeBlocks && t.timeBlocks.length > 0) {
        for (const b of t.timeBlocks) {
          if (b.done || b.date !== today || !b.time) continue;
          const startMin = hmToMin(b.time);
          const endMin = startMin + Math.max(5, b.durationMin || 30);
          slots.push({
            task: t,
            subtaskId: b.subtaskId ?? null,
            startMin,
            endMin,
            timeStr: b.time,
            label: b.label ? `${t.title} · ${b.label}` : t.title,
            isNow: nowMin >= startMin && nowMin < endMin,
          });
        }
      } else if (t.due === today && t.dueTime) {
        const startMin = hmToMin(t.dueTime);
        const endMin = startMin + Math.max(5, t.durationMin || 30);
        slots.push({
          task: t,
          startMin,
          endMin,
          timeStr: t.dueTime,
          label: t.title,
          isNow: nowMin >= startMin && nowMin < endMin,
        });
      }
    }
    slots.sort((a, b) => a.startMin - b.startMin);
    const active = slots.find((x) => x.isNow);
    if (active) return active;
    return slots.find((x) => x.startMin >= nowMin) ?? null;
  }, [state.tasks, today, nowMin, state.settings.showLifeLogProject]);

  const activeHabits = useMemo(() => state.habits.filter((h) => !h.archived), [state.habits]);
  const habitsDoneCount = useMemo(
    () => activeHabits.filter((h) => h.completions.includes(today)).length,
    [activeHabits, today],
  );

  const toggleSubtaskInline = (taskId: string, subtaskId: string) => {
    const ts = Date.now();
    triggerHaptic("light");
    set((s) => ({
      ...s,
      tasks: s.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: t.subtasks.map((st) =>
                st.id === subtaskId ? { ...st, done: !st.done, doneAt: !st.done ? ts : null } : st,
              ),
            }
          : t,
      ),
    }));
  };

  const toggleDashboardHabit = (habitId: string) => {
    const h = state.habits.find((x) => x.id === habitId);
    if (!h) return;
    const done = h.completions.includes(today);
    triggerHaptic("light");
    if (!done) playHabitChime();
    else playTimerToggleSound(true);
    set((s) => ({
      ...s,
      habits: s.habits.map((item) => {
        if (item.id !== habitId) return item;
        const nextComp = done ? item.completions.filter((d) => d !== today) : [...item.completions, today];
        const nextCounts = { ...(item.dailyCounts ?? {}) };
        if (done) delete nextCounts[today];
        else nextCounts[today] = item.targetCount ?? 1;
        return { ...item, completions: nextComp, dailyCounts: nextCounts };
      }),
    }));
    toast(done ? `${h.name} unmarked` : `${h.name} completed today`, done ? "warn" : "ok");
  };

  const weekBars = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const iso = addDaysIso(today, -(6 - i));
        return { iso, min: tracked.get(iso) ?? 0 };
      }),
    [tracked, today],
  );
  const weekMax = Math.max(1, ...weekBars.map((b) => b.min));

  const taskTracked = (id: string) =>
    state.sessions.filter((s) => s.taskId === id).reduce((a, s) => a + sessionMinutes(s), 0);

  const updateCheckin = (updates: Partial<{ energy: number; moodEmoji: string | null; mood: string }>) => {
    triggerHaptic("light");
    const nextEnergy = updates.energy !== undefined ? updates.energy : energy;
    const nextMoodEmoji = updates.moodEmoji !== undefined ? updates.moodEmoji : moodEmoji;
    const nextMood = updates.mood !== undefined ? updates.mood : mood;

    if (updates.energy !== undefined) setEnergy(updates.energy);
    if (updates.moodEmoji !== undefined) setMoodEmoji(updates.moodEmoji);
    if (updates.mood !== undefined) setMood(updates.mood);

    set((s) => ({
      ...s,
      dayLogs: {
        ...s.dayLogs,
        [today]: {
          energy: nextEnergy,
          moodEmoji: nextMoodEmoji,
          mood: nextMood,
          updatedAt: Date.now(),
        },
      },
    }));
  };

  const quickAdd = () => {
    const v = quick.trim();
    if (!v) return;
    const t: Task = {
      id: uid(),
      projectId: state.projects[0]?.id ?? "p",
      title: v,
      notes: "",
      emoji: null,
      priority: "medium",
      tags: [],
      estimateMin: 0,
      due: today,
      dueTime: null,
      durationMin: 60,
      snoozedUntil: null,
      done: false,
      doneAt: null,
      createdAt: Date.now(),
      subtasks: [],
      recurrence: null,
      completions: [],
      privateNote: null,
    };
    set((s) => ({ ...s, tasks: [t, ...s.tasks] }));
    setQuick("");
    toast("Added to today", "ok");
  };

  const flashDate = flashTab === "1w" ? addDaysIso(today, -7) : flashTab === "1m" ? monthsAgo(today, 1) : monthsAgo(today, 12);
  const flash = useMemo(() => {
    const doneTitles: string[] = [];
    for (const t of state.tasks) {
      if (t.doneAt && isoDate(new Date(t.doneAt)) === flashDate) doneTitles.push(t.title);
      for (const c of t.completions) if (isoDate(new Date(c.at)) === flashDate) doneTitles.push(`${t.title}`);
    }
    return { min: tracked.get(flashDate) ?? 0, doneTitles };
  }, [state.tasks, tracked, flashDate]);

  const totalTasksToday = doneToday.length + dueTasks.length;
  const taskPct = totalTasksToday > 0 ? Math.round((doneToday.length / totalTasksToday) * 100) : 0;

  return (
    <div className="flex flex-col gap-5 w-full max-w-full min-w-0">
      {/* 1. Top Header Row: Greeting left + 3 Mono KPI Pills & Actions right */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3.5 min-w-0 w-full">
        <div className="min-w-0">
          <div className="text-[12.5px] font-mono tabular-nums text-[var(--mut)]">
            {fmtDateLong(new Date())} · {fmtDur(weekMin)} this week
          </div>
          <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-[var(--text)] mt-0.5 break-words">
            {greetingFor(new Date().getHours())}
            {state.settings.profileName.trim() ? `, ${state.settings.profileName.trim()}` : ""}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-2 bg-[var(--panel)] border border-[var(--line)] rounded-[8px] px-3 py-1.5 font-mono tabular-nums text-[12.5px]">
            <span className={cn("h-2 w-2 rounded-full", anyRunning ? "bg-[var(--accent)]" : "bg-[var(--ok)]")} />
            <span className="text-[var(--mut)]">Focus</span>
            <span className="font-medium text-[var(--text)]">{fmtDur(todayMin)}</span>
          </div>
          <div className="bg-[var(--panel)] border border-[var(--line)] rounded-[8px] px-3 py-1.5 font-mono tabular-nums text-[12.5px]">
            <span className="text-[var(--mut)]">Tasks </span>
            <span className="font-medium text-[var(--text)]">{doneToday.length}/{totalTasksToday}</span>
          </div>
          <div className="bg-[var(--panel)] border border-[var(--line)] rounded-[8px] px-3 py-1.5 font-mono tabular-nums text-[12.5px]">
            <span className="text-[var(--mut)]">Habits </span>
            <span className="font-medium text-[var(--ok)]">{habitsDoneCount}/{activeHabits.length}</span>
          </div>
          <Btn variant="outline" size="sm" onClick={() => setCustomizeOpen(true)} title="Customize Dashboard">
            <SlidersHorizontal size={14} strokeWidth={1.75} />
            <span className="hidden sm:inline">Customize</span>
          </Btn>
          <Btn variant="primary" size="sm" onClick={() => openTaskDialog({ presetDate: today })}>
            <Plus size={14} strokeWidth={1.75} /> New task
          </Btn>
        </div>
      </div>

      {/* 2. "Now / Up Next" Hero Strip */}
      {nowUpNext ? (
        <div className="rounded-[16px] bg-[var(--panel)] border border-[var(--line)] shadow-[var(--shadow)] px-4 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <span
              className={cn(
                "rounded-[6px] px-2 py-0.5 font-mono tabular-nums text-[11px] font-semibold shrink-0 border",
                nowUpNext.isNow
                  ? "bg-[var(--accent)] text-[var(--on-accent)] border-[var(--accent)]"
                  : "bg-[var(--panel2)] text-[var(--accent)] border-[var(--line)]",
              )}
            >
              {nowUpNext.isNow ? "NOW" : `IN ${fmtDur(Math.max(1, nowUpNext.startMin - nowMin))}`}
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14px] font-semibold text-[var(--text)]">{nowUpNext.label}</div>
              <div className="font-mono tabular-nums text-[12px] text-[var(--mut)] mt-0.5">
                {nowUpNext.timeStr} – {minToHm(nowUpNext.endMin)} · {fmtDur(nowUpNext.endMin - nowUpNext.startMin)}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => requestFocus(nowUpNext.task.id, nowUpNext.subtaskId ?? null)}
            className="inline-flex items-center gap-2 bg-[var(--accent)] text-[var(--on-accent)] font-semibold text-[13px] rounded-[8px] px-4 py-2 cursor-pointer transition-opacity hover:opacity-90 shrink-0"
          >
            <Play size={14} strokeWidth={2} fill="currentColor" /> Start focus
          </button>
        </div>
      ) : (
        <div className="rounded-[16px] bg-[var(--panel)] border border-[var(--line)] shadow-[var(--shadow)] px-4 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-semibold text-[var(--text)]">
              {dueTasks[0] ? `Up next: ${dueTasks[0].title}` : "Clear schedule right now"}
            </div>
            <div className="font-mono tabular-nums text-[12px] text-[var(--mut)] mt-0.5">
              {dueTasks[0]
                ? `${dueTasks.length} task${dueTasks.length === 1 ? "" : "s"} queued for today`
                : "Schedule a time block or start an open focus session"}
            </div>
          </div>
          <button
            type="button"
            onClick={() => (dueTasks[0] ? requestFocus(dueTasks[0].id) : setView("focus"))}
            className="inline-flex items-center gap-2 bg-[var(--accent)] text-[var(--on-accent)] font-semibold text-[13px] rounded-[8px] px-4 py-2 cursor-pointer transition-opacity hover:opacity-90 shrink-0"
          >
            <Play size={14} strokeWidth={2} fill="currentColor" /> Start focus
          </button>
        </div>
      )}

      {/* 3. Focus Sparkline Strip (when enabled) */}
      {widgets.focusMetric !== false && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 w-full min-w-0">
          <div className="lg:col-span-5 rounded-[12px] bg-[var(--panel)] border border-[var(--line)] p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-medium text-[var(--mut)]">Focused today</span>
              <span className="font-mono tabular-nums text-[11px] text-[var(--mut)]">
                {sessionsToday.length} session{sessionsToday.length === 1 ? "" : "s"}
              </span>
            </div>
            <div className="mt-2 font-mono tabular-nums text-[28px] font-semibold leading-none text-[var(--text)]">
              {fmtDur(todayMin)}
            </div>
            <div className="mt-4 flex h-[38px] items-end gap-1.5 w-full" aria-hidden>
              {weekBars.map((b, i) => (
                <div key={b.iso} className="group/bar relative flex-1 min-w-0">
                  <div
                    className="w-full rounded-t-[4px] transition-all"
                    style={{
                      height: Math.max(4, (b.min / weekMax) * 38),
                      background: i === 6 ? "var(--accent)" : b.min > 0 ? "var(--ok)" : "var(--panel2)",
                    }}
                  />
                  <span className="pointer-events-none absolute -top-7 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-[6px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-0.5 font-mono text-[10px] text-[var(--text)] opacity-0 group-hover/bar:opacity-100">
                    {fmtDayShort(b.iso)} · {fmtDur(b.min)}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-1.5 flex justify-between font-mono text-[10px] text-[var(--mut)]">
              <span>7 days ago</span>
              <span>Today</span>
            </div>
          </div>

          {/* Upcoming Schedule Preview (optional bento widget) */}
          {widgets.upcomingSchedule !== false ? (
            <div className="lg:col-span-7 rounded-[12px] bg-[var(--panel)] border border-[var(--line)] p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-2">
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Today's schedule</h2>
                  <span className="font-mono text-[11px] text-[var(--mut)]">
                    {busyNow ? "In block" : "Free"}
                  </span>
                </div>
                <Btn size="sm" variant="ghost" onClick={() => setView("calendar")}>
                  Calendar <ArrowRight size={13} />
                </Btn>
              </div>
              {schedule.length === 0 ? (
                <div className="rounded-[8px] border border-dashed border-[var(--line)] px-3 py-4 text-center text-[12.5px] text-[var(--mut)]">
                  No time blocks scheduled today.
                </div>
              ) : (
                <div className="flex flex-col gap-1.5 max-h-[140px] overflow-y-auto">
                  {schedule.slice(0, 4).map((t) => {
                    const proj = state.projects.find((p) => p.id === t.projectId);
                    const start = hmToMin(t.dueTime ?? "09:00");
                    const isNow = nowMin >= start && nowMin < start + t.durationMin;
                    return (
                      <div
                        key={t.id}
                        onClick={() => openTaskDialog({ taskId: t.id })}
                        className={cn(
                          "flex items-center gap-3 rounded-[8px] border px-3 py-2 cursor-pointer transition-colors",
                          isNow
                            ? "border-[var(--accent)] bg-[var(--panel2)]"
                            : "border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--panel2)]",
                        )}
                      >
                        <span className="font-mono tabular-nums text-[12px] text-[var(--mut)] shrink-0">
                          {t.dueTime}
                        </span>
                        <span className="h-2 w-2 rounded-full shrink-0" style={{ background: proj?.color ?? "var(--accent)" }} />
                        <span className="truncate flex-1 text-[13px] font-medium text-[var(--text)]">{t.title}</span>
                        <span className="font-mono tabular-nums text-[11px] text-[var(--mut)]">{t.durationMin}m</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-[12px] bg-[var(--panel)] border border-[var(--line)] p-4 flex flex-col justify-between">
                <span className="text-[12px] text-[var(--mut)]">Sessions today</span>
                <div className="font-mono tabular-nums text-[28px] font-semibold mt-2">{sessionsToday.length}</div>
                <span className="font-mono text-[11px] text-[var(--mut)] mt-1">
                  {sessionsToday.length === 0 ? "Ready when you are" : `Avg ${fmtDur(Math.round(todayMin / Math.max(1, sessionsToday.length)))}`}
                </span>
              </div>
              <div className="rounded-[12px] bg-[var(--panel)] border border-[var(--line)] p-4 flex flex-col justify-between">
                <span className="text-[12px] text-[var(--mut)]">Tasks completed</span>
                <div className="font-mono tabular-nums text-[28px] font-semibold mt-2">
                  {doneToday.length}
                  <span className="text-[14px] text-[var(--mut)]">/{totalTasksToday}</span>
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full bg-[var(--panel2)] overflow-hidden">
                  <div className="h-full rounded-full transition-all" style={{ width: `${taskPct}%`, background: "var(--ok)" }} />
                </div>
              </div>
              <div className="rounded-[12px] bg-[var(--panel)] border border-[var(--line)] p-4 flex flex-col justify-between">
                <span className="text-[12px] text-[var(--mut)]">Habits kept</span>
                <div className="font-mono tabular-nums text-[28px] font-semibold text-[var(--ok)] mt-2">
                  {habitsDoneCount}
                  <span className="text-[14px] text-[var(--mut)]">/{activeHabits.length}</span>
                </div>
                <span className="font-mono text-[11px] text-[var(--mut)] mt-1">
                  {activeHabits.length > 0 ? `${Math.round((habitsDoneCount / activeHabits.length) * 100)}% daily goal` : "No habits yet"}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. Asymmetric 2-Column Bento (7 cols left / 5 cols right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 w-full min-w-0 items-start">
        {/* Left 7 cols: Today's Tasks */}
        <div className="lg:col-span-7 flex flex-col gap-4 min-w-0">
          {widgets.quickTasks !== false && (
            <div className="rounded-[12px] bg-[var(--panel)] border border-[var(--line)] p-4 w-full min-w-0">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-[var(--text)]">Today's tasks</h2>
                <span className="font-mono tabular-nums text-[12px] text-[var(--mut)]">
                  {doneToday.length} done · {dueTasks.length} open
                </span>
              </div>

              <div className="h-1.5 w-full rounded-full bg-[var(--panel2)] overflow-hidden mb-3">
                <div className="h-full rounded-full transition-all duration-300" style={{ width: `${taskPct}%`, background: "var(--ok)" }} />
              </div>

              <div className="flex gap-2 w-full mb-3">
                <TextInput
                  className="flex-1 min-w-0 text-[13px] rounded-[6px]"
                  value={quick}
                  onChange={(e) => setQuick(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && quickAdd()}
                  placeholder="Add a task for today… (Enter)"
                />
                <Btn variant="primary" onClick={quickAdd} aria-label="Quick add task" className="shrink-0 rounded-[8px]">
                  <Plus size={15} strokeWidth={1.75} />
                </Btn>
              </div>

              <div className="flex flex-col gap-1.5">
                {dueTasks.length === 0 && (
                  <div className="rounded-[8px] border border-dashed border-[var(--line)] px-4 py-6 text-center text-[13px] text-[var(--mut)]">
                    Nothing due today. Add a task above or schedule from Calendar.
                  </div>
                )}

                {dueTasks.map((t) => {
                  const proj = state.projects.find((p) => p.id === t.projectId);
                  const overdue = t.due && t.due < today;
                  const isSubOpen = !!expandedSubtasks[t.id];
                  const doneSubs = t.subtasks.filter((st) => st.done).length;
                  const trackedMins = taskTracked(t.id);
                  const prioColor =
                    t.priority === "urgent"
                      ? "#FF4D3D"
                      : t.priority === "high"
                        ? "#F59E0B"
                        : t.priority === "medium"
                          ? "#3B82F6"
                          : "#64748B";

                  return (
                    <div
                      key={t.id}
                      className="group rounded-[8px] border border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--panel2)] px-3 py-2.5 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => toggleDone(t.id)}
                          className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[6px] border cursor-pointer transition-colors"
                          style={{ borderColor: prioColor }}
                          aria-label={`Complete ${t.title}`}
                        >
                          <Check size={11} className="opacity-0 group-hover:opacity-60" />
                        </button>

                        <div className="min-w-0 flex-1 cursor-pointer" onClick={() => openTaskDialog({ taskId: t.id })}>
                          <div className="flex items-center gap-1.5 text-[13.5px] font-medium text-[var(--text)] truncate">
                            <span className="truncate">{t.title}</span>
                            {t.recurrence && <RotateCcw size={12} className="shrink-0 text-[var(--mut)]" />}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono tabular-nums text-[11px] text-[var(--mut)]">
                            <span className="inline-flex items-center gap-1 font-sans">
                              <span className="h-2 w-2 rounded-full shrink-0" style={{ background: proj?.color ?? "var(--mut)" }} />
                              <span className="truncate max-w-[120px]">{proj?.name}</span>
                            </span>
                            {t.dueTime && <span>{t.dueTime} · {t.durationMin}m</span>}
                            {overdue && <span className="text-[var(--danger)]">Overdue {fmtDayShort(t.due ?? today)}</span>}
                            {t.estimateMin > 0 && <span>Est {fmtDur(t.estimateMin)}</span>}
                            {trackedMins > 0 && <span className="text-[var(--accent)]">{fmtDur(trackedMins)} logged</span>}
                            {t.subtasks.length > 0 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExpandedSubtasks((prev) => ({ ...prev, [t.id]: !prev[t.id] }));
                                }}
                                className="rounded-[6px] border border-[var(--line)] bg-[var(--panel)] px-1.5 py-0.5 text-[10.5px] hover:border-[var(--accent)] cursor-pointer"
                              >
                                {doneSubs}/{t.subtasks.length} steps
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0 opacity-85 group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() => openTaskDialog({ taskId: t.id })}
                            className="flex h-7 w-7 items-center justify-center rounded-[6px] border border-[var(--line)] text-[var(--mut)] hover:text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer"
                            title="Schedule or edit"
                            aria-label={`Schedule ${t.title}`}
                          >
                            <CalendarDays size={13} strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            onClick={() => requestFocus(t.id)}
                            className="flex h-7 w-7 items-center justify-center rounded-[6px] border border-[var(--line)] text-[var(--mut)] hover:text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer"
                            title="Start focus session"
                            aria-label={`Start focus on ${t.title}`}
                          >
                            <Play size={13} strokeWidth={1.75} />
                          </button>
                        </div>
                      </div>

                      {isSubOpen && t.subtasks.length > 0 && (
                        <div className="mt-2 ml-6 flex flex-col gap-1 border-l border-[var(--line)] pl-3">
                          {t.subtasks.map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => toggleSubtaskInline(t.id, st.id)}
                              className="flex items-center gap-2 text-left text-[12px] py-0.5 cursor-pointer hover:opacity-85"
                            >
                              <span
                                className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[4px] border"
                                style={
                                  st.done
                                    ? { background: "var(--ok)", borderColor: "var(--ok)", color: "#090A0E" }
                                    : { borderColor: "var(--line)" }
                                }
                              >
                                {st.done && <Check size={9} strokeWidth={2.5} />}
                              </span>
                              <span className={cn("truncate", st.done && "line-through text-[var(--mut)]")}>{st.title}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}

                {doneToday.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowDone((v) => !v)}
                    className="mt-1 self-start text-[12px] font-medium text-[var(--mut)] hover:text-[var(--text)] cursor-pointer"
                  >
                    {showDone ? "Hide" : "Show"} {doneToday.length} completed today
                  </button>
                )}

                {showDone &&
                  doneToday.map((t) => (
                    <div key={t.id} className="flex items-center gap-2 px-2 py-1 text-[12px] text-[var(--mut)]">
                      <Check size={12} className="shrink-0 text-[var(--ok)]" />
                      <span className="line-through truncate flex-1">{t.title}</span>
                      <span className="font-mono tabular-nums shrink-0">{t.doneAt ? fmtClock(t.doneAt) : ""}</span>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* On This Day / Flashback */}
          {widgets.flashback !== false && (
            <div className="rounded-[12px] bg-[var(--panel)] border border-[var(--line)] p-4 w-full min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text)]">On this day</h2>
                <div className="flex gap-1 bg-[var(--panel2)] p-1 rounded-[8px] border border-[var(--line)]">
                  {([["1w", "1w ago"], ["1m", "1m ago"], ["1y", "1y ago"]] as const).map(([v, l]) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setFlashTab(v)}
                      className={cn(
                        "rounded-[6px] px-2.5 py-1 font-mono text-[11px] font-medium transition-colors cursor-pointer",
                        flashTab === v ? "bg-[var(--accent)] text-[var(--on-accent)]" : "text-[var(--mut)] hover:text-[var(--text)]",
                      )}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>
              <div className="rounded-[8px] border border-[var(--line)] bg-[var(--bg)] p-3">
                <div className="flex items-center justify-between font-mono text-[11.5px] text-[var(--mut)]">
                  <span>{fmtDayShort(flashDate)}</span>
                  <span className="text-[var(--text)] font-medium">{fmtDur(flash.min)} focused</span>
                </div>
                {flash.doneTitles.length > 0 ? (
                  <ul className="mt-2 flex flex-col gap-1">
                    {flash.doneTitles.slice(0, 4).map((t, i) => (
                      <li key={i} className="flex items-center gap-1.5 text-[12px] text-[var(--text)] truncate">
                        <Check size={11} className="shrink-0 text-[var(--ok)]" />
                        <span className="truncate">{t}</span>
                      </li>
                    ))}
                  </ul>
                ) : flash.min === 0 ? (
                  <div className="mt-1.5 text-[12px] text-[var(--mut)]">No activity logged on this date.</div>
                ) : null}
              </div>
            </div>
          )}
        </div>

        {/* Right 5 cols: Habits Radar, Quick Check-In, Daily Note */}
        <div className="lg:col-span-5 flex flex-col gap-4 min-w-0">
          {/* Habits Radar Card with Circular SVG Completion Rings */}
          {widgets.habitsRadar !== false && (
            <div className="rounded-[12px] bg-[var(--panel)] border border-[var(--line)] p-4 w-full min-w-0">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Habits radar</h2>
                <Btn size="sm" variant="ghost" onClick={() => setView("habits")}>
                  All habits <ArrowRight size={13} />
                </Btn>
              </div>
              {activeHabits.length === 0 ? (
                <EmptyState icon={Flame} title="No habits yet" body="Create daily or weekly habits in Habits." />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2">
                  {activeHabits.slice(0, 6).map((h) => {
                    const doneH = h.completions.includes(today);
                    const curStreak = streakStats(h.completions).current;
                    const target = h.targetCount ?? 1;
                    const countToday = doneH ? target : (h.dailyCounts?.[today] ?? 0);
                    const pct = Math.min(1, countToday / Math.max(1, target));
                    const r = 13;
                    const circ = 2 * Math.PI * r;
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => toggleDashboardHabit(h.id)}
                        className={cn(
                          "flex items-center gap-2.5 rounded-[8px] border p-2.5 text-left transition-colors cursor-pointer min-w-0",
                          doneH
                            ? "border-[var(--ok)] bg-[var(--panel2)]"
                            : "border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--panel2)]",
                        )}
                      >
                        <div className="relative h-8 w-8 shrink-0 flex items-center justify-center">
                          <svg width={32} height={32} viewBox="0 0 32 32" className="rotate-[-90deg]">
                            <circle cx="16" cy="16" r={r} fill="none" stroke="var(--line)" strokeWidth="2.5" />
                            <circle
                              cx="16"
                              cy="16"
                              r={r}
                              fill="none"
                              stroke="#10B981"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                              strokeDasharray={circ}
                              strokeDashoffset={circ * (1 - pct)}
                            />
                          </svg>
                          {doneH && <Check size={12} strokeWidth={2.25} className="absolute text-[var(--ok)]" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[12.5px] font-medium text-[var(--text)]">{h.name}</div>
                          <div className="font-mono tabular-nums text-[11px] text-[var(--mut)]">{curStreak}d streak</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Quick Check-In Card */}
          {widgets.dayCheckin !== false && (
            <div className="rounded-[12px] bg-[var(--panel)] border border-[var(--line)] p-4 w-full min-w-0">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Quick check-in</h2>
                  <div className="text-[11.5px] text-[var(--mut)] font-mono tabular-nums mt-0.5">
                    {log?.updatedAt ? `Logged ${fmtClock(log.updatedAt)}` : "How is your energy today?"}
                  </div>
                </div>
                {log?.updatedAt && (
                  <span className="rounded-[6px] border border-[var(--ok)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--ok)]">
                    Saved
                  </span>
                )}
              </div>

              <div className="mb-3">
                <div className="flex items-center justify-between text-[11.5px] mb-1.5">
                  <span className="text-[var(--mut)]">Energy level</span>
                  <span className="font-mono tabular-nums text-[var(--accent)]">
                    {energy}/5 · {ENERGY_OPTIONS.find((o) => o.level === energy)?.label}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {ENERGY_OPTIONS.map((opt) => {
                    const active = energy === opt.level;
                    return (
                      <button
                        key={opt.level}
                        type="button"
                        onClick={() => updateCheckin({ energy: opt.level })}
                        className={cn(
                          "rounded-[8px] border py-2 px-1 flex flex-col items-center justify-center cursor-pointer transition-colors",
                          active
                            ? "border-[var(--accent)] bg-[var(--panel2)] text-[var(--text)]"
                            : "border-[var(--line)] bg-[var(--bg)] text-[var(--mut)] hover:bg-[var(--panel2)]",
                        )}
                      >
                        <span className="font-mono tabular-nums text-[13px] font-semibold">{opt.level}</span>
                        <span className="text-[10px] mt-0.5 truncate max-w-full">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mb-3">
                <div className="text-[11.5px] text-[var(--mut)] mb-1.5">Mood</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {MOOD_OPTIONS.map((opt) => {
                    const active = moodEmoji === opt.value || moodEmoji === opt.label;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => updateCheckin({ moodEmoji: active ? null : opt.label })}
                        className={cn(
                          "rounded-[8px] border py-1.5 px-2 text-[12px] font-medium cursor-pointer transition-colors",
                          active
                            ? "border-[var(--accent)] bg-[var(--panel2)] text-[var(--text)]"
                            : "border-[var(--line)] bg-[var(--bg)] text-[var(--mut)] hover:bg-[var(--panel2)]",
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <TextArea
                ref={feelingInputRef}
                className="min-h-[54px] resize-y w-full text-[12.5px] rounded-[6px]"
                value={mood}
                onChange={(e) => {
                  setMood(e.target.value);
                  updateCheckin({ mood: e.target.value });
                }}
                onBlur={() => {
                  const trimmed = mood.trim();
                  if (trimmed !== mood) {
                    setMood(trimmed);
                    updateCheckin({ mood: trimmed });
                  }
                }}
                placeholder="One sentence reflection on today… (auto-saves)"
              />
            </div>
          )}

          {/* Daily Note Preview Card */}
          {widgets.dailyNote !== false && (
            <div className="rounded-[12px] bg-[var(--panel)] border border-[var(--line)] p-4 w-full min-w-0">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em] truncate">Daily note</h2>
                  <div className="font-mono tabular-nums text-[11px] text-[var(--mut)] truncate">{fmtNoteName(today)}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className="font-mono text-[10.5px]"
                    style={{
                      color:
                        noteStatus === "saved"
                          ? "var(--ok)"
                          : noteStatus === "dirty" || noteStatus === "saving"
                            ? "var(--warn)"
                            : "var(--mut)",
                    }}
                  >
                    {noteStatus === "loading" ? "Decrypting…" : noteStatus === "dirty" ? "Unsaved" : noteStatus === "saving" ? "Encrypting…" : "AES-256"}
                  </span>
                  <Btn
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      requestDailyNote(today);
                      setView("notes");
                    }}
                  >
                    Open note <ExternalLink size={12} />
                  </Btn>
                </div>
              </div>
              <TextArea
                className="h-[110px] resize-y w-full text-[13px] rounded-[6px]"
                value={noteText}
                onChange={(e) => {
                  setNoteText(e.target.value);
                  setNoteStatus("dirty");
                }}
                placeholder="Write quick thoughts for today… encrypts automatically."
              />
            </div>
          )}
        </div>
      </div>

      {/* Customize Bento Modal */}
      <Modal
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        title="Customize Dashboard"
        width={460}
        footer={
          <Btn variant="primary" onClick={() => setCustomizeOpen(false)}>
            Done
          </Btn>
        }
      >
        <div className="flex flex-col gap-2.5">
          <p className="text-[12.5px] text-[var(--mut)]">
            Choose which cards appear on your dashboard.
          </p>
          {[
            { key: "focusMetric", label: "Focused Today & 7-Day Sparkline" },
            { key: "upcomingSchedule", label: "Today's Schedule Card" },
            { key: "quickTasks", label: "Today's Open Tasks" },
            { key: "habitsRadar", label: "Habits Radar" },
            { key: "dayCheckin", label: "Quick Check-in" },
            { key: "dailyNote", label: "Encrypted Daily Note" },
            { key: "flashback", label: "On This Day Flashback" },
          ].map((w) => (
            <div
              key={w.key}
              className="flex items-center justify-between p-2.5 rounded-[8px] border border-[var(--line)] bg-[var(--bg)]"
            >
              <span className="text-[13px] font-medium text-[var(--text)]">{w.label}</span>
              <Toggle checked={widgets[w.key] !== false} onChange={() => toggleWidget(w.key)} />
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
