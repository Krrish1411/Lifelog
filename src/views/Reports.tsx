import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Clock,
  Flame,
  Lightbulb,
  Printer,
  Search,
  Settings2,
  Target,
} from "lucide-react";
import { useApp } from "../store";
import { useMinuteTick } from "../context/TimerTickContext";
import {
  MONTHS,
  WEEKDAYS_SHORT,
  addDaysIso,
  fmtDayShort,
  fmtDur,
  getSessionActiveIntervals,
  isoDate,
  listDates,
  parseIso,
  sessionMinutes,
  streakStats,
  todayIso,
  weekStartIso,
} from "../utils/core";
import { LIFE_LOG_CATEGORIES, LIFE_LOG_PROJECT_ID } from "../types";
import { BarRow, Btn, EmptyState, Modal, Seg, cn } from "../components/ui";
import { SessionTimelineBranch } from "../components/SessionTimelineBranch";

type Preset = "last7" | "last30" | "last90" | "month" | "all" | "custom";

export function ReportsView() {
  const { state, setView, setPendingProjectFilterId, setPendingTagFilter } = useApp();
  const minuteTick = useMinuteTick();
  const today = todayIso();
  const [preset, setPreset] = useState<Preset>("last30");
  const [from, setFrom] = useState(() => addDaysIso(todayIso(), -29));
  const [to, setTo] = useState(() => todayIso());
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [pdfScope, setPdfScope] = useState<"summary" | "top5" | "custom" | "all">("top5");
  const [selectedTaskKeys, setSelectedTaskKeys] = useState<Set<string>>(new Set());
  const [taskSearchQuery, setTaskSearchQuery] = useState("");
  const [isPrinting, setIsPrinting] = useState(false);
  const [activePrintScope, setActivePrintScope] = useState<"summary" | "top5" | "custom" | "all">("top5");

  const applyPreset = (p: Preset) => {
    setPreset(p);
    const d = parseIso(today);
    if (p === "last7") {
      setFrom(addDaysIso(today, -6));
      setTo(today);
    } else if (p === "last30") {
      setFrom(addDaysIso(today, -29));
      setTo(today);
    } else if (p === "last90") {
      setFrom(addDaysIso(today, -89));
      setTo(today);
    } else if (p === "month") {
      setFrom(isoDate(new Date(d.getFullYear(), d.getMonth(), 1)));
      setTo(today);
    } else if (p === "all") {
      setFrom("2000-01-01");
      setTo(today);
    }
  };

  const days = useMemo(() => listDates(from, to), [from, to]);

  const isLifeTask = (taskId?: string | null) => {
    if (!taskId) return false;
    const t = state.tasks.find((x) => x.id === taskId);
    return t?.projectId === LIFE_LOG_PROJECT_ID;
  };

  const sessions = useMemo(
    () =>
      state.sessions.filter((s) => {
        const d = isoDate(new Date(s.startedAt));
        return d >= from && d <= to;
      }),
    [state.sessions, from, to, minuteTick]
  );

  const workSessions = useMemo(
    () => sessions.filter((s) => s.mode !== "break" && (!s.taskId || !isLifeTask(s.taskId))),
    [sessions, state.tasks, minuteTick]
  );
  const totalMin = useMemo(
    () => workSessions.reduce((a, s) => a + sessionMinutes(s), 0),
    [workSessions, minuteTick]
  );

  const lifeSessions = useMemo(
    () => sessions.filter((s) => s.taskId && s.mode !== "break" && isLifeTask(s.taskId)),
    [sessions, state.tasks, minuteTick]
  );

  const w = state.settings.reportWidgets;
  const anyWidget = Object.values(w).some(Boolean);

  /* ---- time of day ---- */
  const hourBuckets = useMemo(() => {
    const b = Array(24).fill(0) as number[];
    for (const s of workSessions) {
      const intervals = getSessionActiveIntervals(s);
      for (const { start, end } of intervals) {
        let curr = start;
        while (curr < end) {
          const d = new Date(curr);
          d.setMinutes(60, 0, 0);
          const nextHourTs = d.getTime();
          const sliceEnd = Math.min(end, nextHourTs);
          const mins = Math.max(0, (sliceEnd - curr) / 60000);
          const h = new Date(curr).getHours();
          b[h] += mins;
          curr = sliceEnd;
        }
      }
    }
    return b.map((v) => Math.round(v));
  }, [workSessions, minuteTick]);
  const peakHour = hourBuckets.indexOf(Math.max(...hourBuckets));

  /* ---- projects / tags ---- */
  const byProject = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of workSessions) {
      if (!s.taskId) {
        m.set("unassigned", (m.get("unassigned") ?? 0) + sessionMinutes(s));
        continue;
      }
      const t = state.tasks.find((x) => x.id === s.taskId);
      if (t) {
        if (t.projectId === LIFE_LOG_PROJECT_ID) continue;
        m.set(t.projectId, (m.get(t.projectId) ?? 0) + sessionMinutes(s));
      } else {
        m.set("unassigned", (m.get("unassigned") ?? 0) + sessionMinutes(s));
      }
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [workSessions, state.tasks, minuteTick]);

  const byTag = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of workSessions) {
      const t = state.tasks.find((x) => x.id === s.taskId);
      if (!t) continue;
      for (const tag of t.tags) m.set(tag, (m.get(tag) ?? 0) + sessionMinutes(s));
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [workSessions, state.tasks, minuteTick]);

  /* ---- completed work tasks + completion rate ---- */
  const completedIn = useMemo(() => {
    const out: { title: string; at: number }[] = [];
    for (const t of state.tasks) {
      if (t.projectId === LIFE_LOG_PROJECT_ID) continue;
      if (t.done && t.doneAt) {
        const d = isoDate(new Date(t.doneAt));
        if (d >= from && d <= to) out.push({ title: t.title, at: t.doneAt });
      }
      for (const c of t.completions) {
        const d = isoDate(new Date(c.at));
        if (d >= from && d <= to) out.push({ title: t.title, at: c.at });
      }
    }
    return out;
  }, [state.tasks, from, to]);

  const completionStats = useMemo(() => {
    let completed = 0;
    let totalScope = 0;
    for (const t of state.tasks) {
      if (t.projectId === LIFE_LOG_PROJECT_ID) continue;
      const doneInRange =
        (t.done && t.doneAt && isoDate(new Date(t.doneAt)) >= from && isoDate(new Date(t.doneAt)) <= to) ||
        t.completions.some((c) => {
          const d = isoDate(new Date(c.at));
          return d >= from && d <= to;
        });
      const dueInRange = t.due && t.due >= from && t.due <= to;
      if (doneInRange || dueInRange || !t.done) {
        totalScope++;
        if (doneInRange || t.done) completed++;
      }
    }
    const pct = totalScope > 0 ? Math.round((completed / totalScope) * 100) : 0;
    return { completed, totalScope, pct };
  }, [state.tasks, from, to]);

  const completedLifeCount = useMemo(() => {
    let count = 0;
    for (const t of state.tasks) {
      if (t.projectId !== LIFE_LOG_PROJECT_ID) continue;
      if (t.done && t.doneAt) {
        const d = isoDate(new Date(t.doneAt));
        if (d >= from && d <= to) count++;
      }
      for (const c of t.completions) {
        const d = isoDate(new Date(c.at));
        if (d >= from && d <= to) count++;
      }
    }
    return count;
  }, [state.tasks, from, to]);

  const estVsActual = useMemo(() => {
    let planned = 0;
    let actual = 0;
    for (const t of state.tasks) {
      if (t.projectId === LIFE_LOG_PROJECT_ID) continue;
      if (!t.done || !t.doneAt || t.estimateMin <= 0) continue;
      const d = isoDate(new Date(t.doneAt));
      if (d < from || d > to) continue;
      planned += t.estimateMin;
      actual += state.sessions
        .filter((s) => s.taskId === t.id && s.mode !== "break")
        .reduce((a, s) => a + sessionMinutes(s), 0);
    }
    return { planned, actual };
  }, [state.tasks, state.sessions, from, to]);

  /* ---- Life Log breakdown ---- */
  const lifeTasks = useMemo(() => {
    if (state.settings.showLifeLogProject === false) return [];
    return state.tasks.filter((t) => {
      if (t.projectId !== LIFE_LOG_PROJECT_ID) return false;
      if (t.due && t.due >= from && t.due <= to) return true;
      if (t.done && t.doneAt) {
        const d = isoDate(new Date(t.doneAt));
        if (d >= from && d <= to) return true;
      }
      if (
        t.completions.some((c) => {
          const cd = isoDate(new Date(c.at));
          return cd >= from && cd <= to;
        })
      )
        return true;
      if (lifeSessions.some((s) => s.taskId === t.id)) return true;
      const cd = isoDate(new Date(t.createdAt));
      return !t.due && !t.doneAt && cd >= from && cd <= to;
    });
  }, [state.tasks, from, to, state.settings.showLifeLogProject, lifeSessions]);

  const lifeMin = useMemo(() => {
    return lifeTasks.reduce((acc, t) => {
      const taskSessionMin = lifeSessions
        .filter((s) => s.taskId === t.id)
        .reduce((a, s) => a + sessionMinutes(s), 0);
      return acc + (taskSessionMin > 0 ? taskSessionMin : t.durationMin || t.estimateMin || 0);
    }, 0);
  }, [lifeTasks, lifeSessions]);

  const totalAllMin = totalMin + lifeMin;
  const workPct = totalAllMin > 0 ? Math.round((totalMin / totalAllMin) * 100) : 50;
  const lifePct = 100 - workPct;

  const lifeCategoryBreakdown = useMemo(() => {
    const map = new Map<string, { label: string; emoji: string; min: number }>();
    for (const cat of LIFE_LOG_CATEGORIES) {
      map.set(cat.tag, { label: cat.label, emoji: cat.emoji, min: 0 });
    }
    for (const t of lifeTasks) {
      const match = LIFE_LOG_CATEGORIES.find((c) => t.tags.includes(c.tag)) || LIFE_LOG_CATEGORIES[0];
      const cur = map.get(match.tag);
      if (cur) {
        const taskSessionMin = lifeSessions
          .filter((s) => s.taskId === t.id)
          .reduce((a, s) => a + sessionMinutes(s), 0);
        cur.min += taskSessionMin > 0 ? taskSessionMin : t.durationMin || t.estimateMin || 0;
      }
    }
    return [...map.values()].filter((x) => x.min > 0).sort((a, b) => b.min - a.min);
  }, [lifeTasks, lifeSessions]);

  /* ---- estimate calibration ---- */
  const [calibDim, setCalibDim] = useState<"task" | "project" | "tag">("task");
  const calibration = useMemo(() => {
    const inRange = new Set<string>();
    for (const s of workSessions) if (s.taskId) inRange.add(s.taskId);
    for (const t of state.tasks) {
      if (t.projectId === LIFE_LOG_PROJECT_ID) continue;
      if (t.done && t.doneAt) {
        const d = isoDate(new Date(t.doneAt));
        if (d >= from && d <= to) inRange.add(t.id);
      }
      for (const c of t.completions) {
        const d = isoDate(new Date(c.at));
        if (d >= from && d <= to) inRange.add(t.id);
      }
    }
    type Row = { key: string; name: string; emoji?: string; color?: string; planned: number; actual: number };
    const rows = new Map<string, Row>();
    const add = (
      key: string,
      name: string,
      emoji: string | undefined,
      color: string | undefined,
      planned: number,
      actual: number
    ) => {
      const r = rows.get(key) ?? { key, name, emoji, color, planned: 0, actual: 0 };
      r.planned += planned;
      r.actual += actual;
      rows.set(key, r);
    };
    const trackedFor = (tid: string) =>
      workSessions.filter((s) => s.taskId === tid).reduce((a, s) => a + sessionMinutes(s), 0);
    for (const t of state.tasks) {
      if (t.projectId === LIFE_LOG_PROJECT_ID) continue;
      if (!inRange.has(t.id) || t.estimateMin <= 0) continue;
      const actual = trackedFor(t.id);
      if (calibDim === "task") add(t.id, t.title, t.emoji ?? undefined, undefined, t.estimateMin, actual);
      else if (calibDim === "project") {
        const p = state.projects.find((x) => x.id === t.projectId);
        add(t.projectId, p?.name ?? "Deleted project", p?.emoji, p?.color, t.estimateMin, actual);
      } else {
        const tags = t.tags.length ? t.tags : ["untagged"];
        for (const tag of tags)
          add(`tag:${tag}`, tag, undefined, state.tagColors[tag] ?? "var(--accent)", t.estimateMin, actual);
      }
    }
    return [...rows.values()]
      .filter((r) => r.planned > 0)
      .map((r) => {
        const delta = r.actual - r.planned;
        const pct = Math.round((delta / Math.max(1, r.planned)) * 100);
        const status: "over" | "under" | "accurate" =
          Math.abs(pct) <= 10 ? "accurate" : delta > 0 ? "over" : "under";
        return { ...r, delta, pct, status };
      })
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  }, [calibDim, state.tasks, state.projects, state.tagColors, workSessions, from, to]);

  const calibSummary = useMemo(
    () => ({
      over: calibration.filter((r) => r.status === "over").length,
      under: calibration.filter((r) => r.status === "under").length,
      accurate: calibration.filter((r) => r.status === "accurate").length,
    }),
    [calibration]
  );

  useEffect(() => {
    if (selectedTaskKeys.size === 0 && calibration.length > 0) {
      setSelectedTaskKeys(new Set(calibration.slice(0, 5).map((c) => c.key)));
    }
  }, [calibration]);

  const displayedCalibration = useMemo(() => {
    if (!isPrinting) return calibration;
    if (activePrintScope === "summary") return [];
    if (activePrintScope === "top5") return calibration.slice(0, 5);
    if (activePrintScope === "custom") return calibration.filter((r) => selectedTaskKeys.has(r.key));
    return calibration;
  }, [calibration, isPrinting, activePrintScope, selectedTaskKeys]);

  /* ---- weekly trend ---- */
  const weeklyTrend = useMemo(() => {
    const ws0 = weekStartIso(today);
    const weeks: { ws: string; min: number; done: number; active: number }[] = [];
    for (let i = 7; i >= 0; i--) {
      const ws = addDaysIso(ws0, -7 * i);
      const we = addDaysIso(ws, 6);
      let min = 0;
      const activeDays = new Set<string>();
      for (const s of state.sessions) {
        if (!s.taskId || s.mode === "break" || isLifeTask(s.taskId)) continue;
        const d = isoDate(new Date(s.startedAt));
        if (d >= ws && d <= we) {
          min += sessionMinutes(s);
          activeDays.add(d);
        }
      }
      let done = 0;
      for (const t of state.tasks) {
        if (t.projectId === LIFE_LOG_PROJECT_ID) continue;
        if (t.done && t.doneAt) {
          const d = isoDate(new Date(t.doneAt));
          if (d >= ws && d <= we) done++;
        }
        for (const c of t.completions) {
          const d = isoDate(new Date(c.at));
          if (d >= ws && d <= we) done++;
        }
      }
      weeks.push({ ws, min, done, active: activeDays.size });
    }
    return weeks;
  }, [state.sessions, state.tasks, today]);

  /* ---- session quality + streaks ---- */
  const quality = useMemo(() => {
    if (workSessions.length === 0) return null;
    const mins = workSessions.map((s) => sessionMinutes(s));
    const avg = Math.round(mins.reduce((a, b) => a + b, 0) / mins.length);
    const deepThreshold = Math.min(25, Math.max(15, state.settings.pomodoroMin || 25));
    const deepMin = mins.filter((m) => m >= deepThreshold).reduce((a, b) => a + b, 0);
    const pauses = workSessions.reduce((a, s) => a + s.pauses.length, 0);
    return { avg, longest: Math.max(...mins), deepMin, pauses };
  }, [workSessions, state.settings.pomodoroMin]);

  const bestFocusStreak = useMemo(() => {
    const workedDays = [
      ...new Set(
        state.sessions
          .filter((s) => s.mode !== "break" && (!s.taskId || !isLifeTask(s.taskId)))
          .map((s) => isoDate(new Date(s.startedAt)))
      ),
    ];
    if (workedDays.length === 0) return 0;
    const nums = workedDays.map((d) => Math.round(parseIso(d).getTime() / 86400000)).sort((a, b) => a - b);
    let run = 1;
    let bestRun = 1;
    for (let i = 1; i < nums.length; i++) {
      if (nums[i] === nums[i - 1] + 1) {
        run++;
        bestRun = Math.max(bestRun, run);
      } else {
        run = 1;
      }
    }
    return bestRun;
  }, [state.sessions, state.tasks]);

  const pauseStats = useMemo(() => {
    let totalPauseMs = 0;
    let totalPausesCount = 0;
    const allPauseLengthsMs: number[] = [];

    workSessions.forEach((s) => {
      totalPausesCount += s.pauses.length;
      s.pauses.forEach((p) => {
        const resume = p.resumeAt ?? (s.endedAt ?? Date.now());
        const dur = Math.max(0, resume - p.at);
        totalPauseMs += dur;
        allPauseLengthsMs.push(dur);
      });
    });

    const avgPauseSec =
      allPauseLengthsMs.length > 0 ? Math.round(totalPauseMs / allPauseLengthsMs.length / 1000) : 0;
    const shortestPauseSec =
      allPauseLengthsMs.length > 0 ? Math.round(Math.min(...allPauseLengthsMs) / 1000) : 0;
    const zeroPauseSessions = workSessions.filter((s) => s.pauses.length === 0).length;
    const totalPauseMin = Math.round(totalPauseMs / 60000);
    const focusIntegrityPct =
      totalMin > 0 ? Math.min(100, Math.round((totalMin / (totalMin + totalPauseMin)) * 100)) : 100;

    return {
      totalPausesCount,
      avgPauseSec,
      shortestPauseSec,
      zeroPauseSessions,
      focusIntegrityPct,
    };
  }, [workSessions, totalMin]);

  const byWeekday = useMemo(() => {
    const b = Array(7).fill(0) as number[];
    for (const s of workSessions) b[(new Date(s.startedAt).getDay() + 6) % 7] += sessionMinutes(s);
    return b;
  }, [workSessions]);

  const energies = days.map((iso) => ({ iso, log: state.dayLogs[iso] })).filter((x) => x.log);

  const insights = useMemo(() => {
    const out: { icon: React.ReactNode; text: string }[] = [];
    if (totalMin > 0) {
      out.push({
        icon: <Target size={14} strokeWidth={1.75} />,
        text: `Peak productive hour: ${String(peakHour).padStart(2, "0")}:00–${String((peakHour + 1) % 24).padStart(2, "0")}:00 (${fmtDur(hourBuckets[peakHour])}).`,
      });
      const best = byWeekday.indexOf(Math.max(...byWeekday));
      if (Math.max(...byWeekday) > 0) {
        out.push({
          icon: <Flame size={14} strokeWidth={1.75} />,
          text: `${["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"][best]} are your strongest focus day (${fmtDur(byWeekday[best])}).`,
        });
      }
      if (quality) {
        out.push({
          icon: <Lightbulb size={14} strokeWidth={1.75} />,
          text: `Average session is ${fmtDur(quality.avg)}; ${Math.round((quality.deepMin / Math.max(1, totalMin)) * 100)}% in continuous deep work.`,
        });
      }
    }
    if (estVsActual.planned > 0) {
      const ratio = Math.round((estVsActual.actual / estVsActual.planned) * 100);
      out.push({
        icon: <Lightbulb size={14} strokeWidth={1.75} />,
        text:
          ratio > 115
            ? `Completed tasks ran ${ratio - 100}% over estimates — consider padding estimates.`
            : ratio < 85
            ? `You finished ${100 - ratio}% faster than planned estimates.`
            : `Estimates are well calibrated (${ratio}% of planned).`,
      });
    }
    if (bestFocusStreak > 1) {
      out.push({
        icon: <Flame size={14} strokeWidth={1.75} />,
        text: `All-time longest focus streak: ${bestFocusStreak} consecutive days.`,
      });
    }
    return out;
  }, [totalMin, hourBuckets, peakHour, byWeekday, quality, estVsActual, bestFocusStreak]);

  const maxHour = Math.max(1, ...hourBuckets);
  const widgetCard = (title: string, sub: string, body: React.ReactNode, span = false) => (
    <div
      className={cn(
        "rounded-[12px] border border-[var(--line)] bg-[var(--panel)] p-4 w-full min-w-0 overflow-hidden",
        span && "lg:col-span-2"
      )}
    >
      <div className="flex items-baseline justify-between min-w-0 gap-2 pb-3 border-b border-[var(--line)]">
        <h2 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--text)] truncate">
          {title}
        </h2>
        <span className="text-[10.5px] font-mono uppercase tracking-wider text-[var(--mut)] shrink-0">
          {sub}
        </span>
      </div>
      <div className="mt-3.5 min-w-0 w-full overflow-hidden">{body}</div>
    </div>
  );

  return (
    <div className="flex flex-col gap-5 w-full max-w-full min-w-0 overflow-x-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 min-w-0 w-full">
        <div className="min-w-0 flex-1">
          <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-[var(--text)] truncate">
            Reports
          </h1>
          <p className="mt-0.5 text-[13px] text-[var(--mut)] truncate">
            Local analytics computed from your encrypted history.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 no-print">
          <Btn variant="primary" size="sm" onClick={() => setExportModalOpen(true)}>
            <Printer size={13} strokeWidth={1.75} />
            <span>Export PDF</span>
          </Btn>
          <Btn variant="outline" size="sm" onClick={() => setView("settings")}>
            <Settings2 size={13} strokeWidth={1.75} /> Widgets
          </Btn>
        </div>
      </div>

      {/* Range Segmented Bar + Custom Dates */}
      <div className="rounded-[12px] border border-[var(--line)] bg-[var(--panel)] flex flex-wrap items-center justify-between gap-3 p-3 w-full min-w-0 no-print">
        <Seg
          options={[
            { value: "last7", label: "7D" },
            { value: "last30", label: "30D" },
            { value: "last90", label: "90D" },
            { value: "month", label: "Month" },
            { value: "all", label: "All" },
          ]}
          value={preset === "custom" ? "last30" : preset}
          onChange={(v) => applyPreset(v as Preset)}
          size="sm"
        />
        <div className="flex items-center gap-2 text-[12px] font-mono tabular-nums text-[var(--mut)] shrink-0">
          <input
            type="date"
            aria-label="Start date"
            className="h-8 rounded-[6px] border border-[var(--line)] bg-[var(--bg)] px-2.5 text-[12px] font-mono text-[var(--text)] outline-none focus:border-[var(--accent)]"
            value={from}
            max={to}
            onChange={(e) => {
              setFrom(e.target.value);
              setPreset("custom");
            }}
          />
          <span>→</span>
          <input
            type="date"
            aria-label="End date"
            className="h-8 rounded-[6px] border border-[var(--line)] bg-[var(--bg)] px-2.5 text-[12px] font-mono text-[var(--text)] outline-none focus:border-[var(--accent)]"
            value={to}
            min={from}
            onChange={(e) => {
              setTo(e.target.value);
              setPreset("custom");
            }}
          />
        </div>
      </div>

      {/* 4 Hero Mono KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 w-full min-w-0">
        {[
          {
            label: "Focus hours",
            value: fmtDur(totalMin),
            sub: `${new Set(workSessions.map((s) => isoDate(new Date(s.startedAt)))).size}/${days.length} active days`,
            accent: "var(--accent)",
          },
          {
            label: "Completion rate",
            value: `${completionStats.pct}%`,
            sub: `${completedIn.length} done · ${completionStats.totalScope} scoped`,
            accent: "var(--ok)",
          },
          {
            label: "Avg session",
            value: quality ? fmtDur(quality.avg) : "0m",
            sub: `${workSessions.length} sessions · ${quality?.pauses ?? 0} pauses`,
            accent: "var(--info)",
          },
          {
            label: "Best streak",
            value: `${bestFocusStreak}d`,
            sub:
              state.habits.length > 0
                ? `Top habit ${Math.max(0, ...state.habits.map((h) => streakStats(h.completions).longest))}d`
                : "consecutive focus days",
            accent: "var(--warn)",
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-[16px] border border-[var(--line)] bg-[var(--panel)] p-4 flex flex-col justify-between gap-1.5 min-w-0"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ background: kpi.accent }} />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--mut)] truncate">
                {kpi.label}
              </span>
            </div>
            <div className="font-mono tabular-nums text-[26px] font-semibold leading-tight text-[var(--text)] truncate">
              {kpi.value}
            </div>
            <span className="font-mono tabular-nums text-[11px] text-[var(--mut)] truncate">
              {kpi.sub}
            </span>
          </div>
        ))}
      </div>

      {/* Life Balance: Work vs Routine Life (clean solid matte) */}
      {state.settings.showLifeLogProject !== false && (
        <div className="rounded-[12px] border border-[var(--line)] bg-[var(--panel)] p-4 w-full min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
            <div>
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text)]">
                Life balance · Work vs Routine
              </h2>
              <p className="text-[12px] text-[var(--mut)]">
                Deep work sessions compared with routine &amp; lifestyle blocks
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap font-mono tabular-nums text-[11.5px]">
              <span className="rounded-[6px] border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-semibold text-[var(--accent)]">
                Work {fmtDur(totalMin)} ({workPct}%)
              </span>
              <span className="rounded-[6px] border border-[var(--line)] bg-[var(--panel2)] px-2.5 py-0.5 font-semibold text-[var(--info)]">
                Life {fmtDur(lifeMin)} ({lifePct}%)
              </span>
            </div>
          </div>

          <div className="mt-3.5 space-y-2">
            <div className="h-2.5 w-full rounded-[6px] overflow-hidden flex bg-[var(--panel2)] border border-[var(--line)]">
              <div
                className="h-full bg-[var(--accent)] transition-all"
                style={{ width: `${workPct}%` }}
                title={`Work: ${workPct}% (${fmtDur(totalMin)})`}
              />
              <div
                className="h-full bg-[var(--info)] transition-all"
                style={{ width: `${lifePct}%` }}
                title={`Life Log: ${lifePct}% (${fmtDur(lifeMin)})`}
              />
            </div>
            {lifeCategoryBreakdown.length > 0 && (
              <div className="pt-2 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                {lifeCategoryBreakdown.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between p-2.5 rounded-[8px] border border-[var(--line)] bg-[var(--bg)]"
                  >
                    <span className="text-[12px] font-medium truncate text-[var(--text)]">
                      {item.label}
                    </span>
                    <span className="font-mono tabular-nums text-[12px] font-semibold text-[var(--text)] shrink-0 pl-2">
                      {fmtDur(item.min)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {!anyWidget && (
        <div className="rounded-[12px] border border-[var(--line)] bg-[var(--panel)] w-full min-w-0">
          <EmptyState
            icon={Settings2}
            title="All report widgets are hidden"
            body="Open Settings → Focus & Shortcuts → Report widgets to switch them back on."
          />
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2 [grid-auto-flow:dense] w-full min-w-0">
        {/* Clickable Breakdown Pair: Projects + Tags */}
        {w.projects &&
          widgetCard(
            "Projects",
            "click row to filter tasks",
            byProject.length === 0 ? (
              <div className="py-6 text-center text-[12.5px] text-[var(--mut)]">No tracked time in range.</div>
            ) : (
              <div className="flex max-h-[300px] flex-col overflow-y-auto pr-1">
                {byProject.map(([pid, min]) => {
                  if (pid === "unassigned") {
                    return (
                      <BarRow
                        key="unassigned"
                        label="Quick Focus (No Task)"
                        value={min}
                        max={byProject[0][1]}
                        color="var(--accent)"
                        right={`${fmtDur(min)} · ${Math.round((min / Math.max(1, totalMin)) * 100)}%`}
                      />
                    );
                  }
                  const p = state.projects.find((x) => x.id === pid);
                  return (
                    <BarRow
                      key={pid}
                      label={p?.name ?? "Deleted project"}
                      value={min}
                      max={byProject[0][1]}
                      color={p?.color ?? "var(--accent)"}
                      right={`${fmtDur(min)} · ${Math.round((min / Math.max(1, totalMin)) * 100)}%`}
                      onClick={
                        p
                          ? () => {
                              setPendingProjectFilterId(p.id);
                              setView("tasks");
                            }
                          : undefined
                      }
                    />
                  );
                })}
              </div>
            )
          )}

        {w.tags &&
          widgetCard(
            "Tags",
            "click row to filter tasks",
            byTag.length === 0 ? (
              <div className="py-6 text-center text-[12.5px] text-[var(--mut)]">
                No tags on tracked tasks in range.
              </div>
            ) : (
              <div className="flex max-h-[300px] flex-col overflow-y-auto pr-1">
                {byTag.map(([tag, min]) => (
                  <BarRow
                    key={tag}
                    label={
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ background: state.tagColors[tag] ?? "var(--accent)" }}
                        />
                        #{tag}
                      </span>
                    }
                    value={min}
                    max={byTag[0][1]}
                    color={state.tagColors[tag] ?? "var(--accent)"}
                    right={fmtDur(min)}
                    onClick={() => {
                      setPendingTagFilter(tag);
                      setView("tasks");
                    }}
                  />
                ))}
              </div>
            )
          )}

        {/* Time-of-Day Rhythm */}
        {w.timeOfDay &&
          widgetCard(
            "Time-of-day rhythm",
            "24-hour focus distribution",
            <TimeOfDayChart hourBuckets={hourBuckets} peakHour={peakHour} maxHour={maxHour} />,
            true
          )}

        {w.insights &&
          widgetCard(
            "Productivity insights",
            "computed locally",
            insights.length === 0 ? (
              <div className="py-4 text-center text-[12.5px] text-[var(--mut)]">
                Log focused sessions to unlock insights.
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-2.5">
                {insights.map((i, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2.5 rounded-[8px] border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5"
                  >
                    <span className="mt-0.5 shrink-0 text-[var(--accent)]">{i.icon}</span>
                    <span className="text-[12.5px] font-medium leading-relaxed text-[var(--text)]">
                      {i.text}
                    </span>
                  </div>
                ))}
              </div>
            ),
            true
          )}

        {w.analytics &&
          widgetCard(
            "Weekly momentum",
            "last 8 weeks",
            <div>
              <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                <DeltaChip label="Focus" value={weeklyTrend[7].min} prev={weeklyTrend[6].min} fmt={fmtDur} />
                <DeltaChip
                  label="Done"
                  value={weeklyTrend[7].done}
                  prev={weeklyTrend[6].done}
                  fmt={(n) => `${n}`}
                />
                <span className="rounded-[6px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-0.5 text-[11px] text-[var(--mut)]">
                  {weeklyTrend[7].active}/7 active days
                </span>
              </div>
              <div className="mt-4 flex h-[92px] w-full items-end gap-1.5 sm:gap-2 border-b border-[var(--line)] pb-0.5">
                {weeklyTrend.map((wk, i) => {
                  const isCur = i === weeklyTrend.length - 1;
                  const max = Math.max(1, ...weeklyTrend.map((x) => x.min));
                  return (
                    <div
                      key={wk.ws}
                      className="flex h-full flex-1 items-end justify-center"
                      title={`${fmtDayShort(wk.ws)} week — ${fmtDur(wk.min)} focused · ${wk.done} done`}
                    >
                      <div
                        className="w-full max-w-[28px] rounded-t-[4px] transition-all duration-200"
                        style={{
                          height: wk.min > 0 ? `${Math.max(8, (wk.min / max) * 100)}%` : "3px",
                          background: isCur
                            ? "var(--accent)"
                            : wk.min > 0
                            ? "var(--info)"
                            : "var(--panel2)",
                          opacity: wk.min > 0 || isCur ? 1 : 0.6,
                        }}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="mt-1.5 flex items-start justify-between gap-1.5 sm:gap-2 w-full select-none font-mono tabular-nums">
                {weeklyTrend.map((wk, i) => {
                  const isCur = i === weeklyTrend.length - 1;
                  const d = parseIso(wk.ws);
                  return (
                    <div key={wk.ws} className="flex flex-1 flex-col items-center text-center">
                      <span
                        className={cn(
                          "text-[9.5px] uppercase",
                          isCur ? "text-[var(--accent)] font-semibold" : "text-[var(--mut)]"
                        )}
                      >
                        {MONTHS[d.getMonth()].slice(0, 3)} {d.getDate()}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>,
            true
          )}

        {w.weekdays &&
          widgetCard(
            "Weekday rhythm",
            "minutes per day",
            <div className="flex flex-col">
              {WEEKDAYS_SHORT.map((d, i) => (
                <BarRow
                  key={d}
                  label={d}
                  value={byWeekday[i]}
                  max={Math.max(1, ...byWeekday)}
                  color="var(--accent)"
                  right={fmtDur(byWeekday[i])}
                />
              ))}
            </div>
          )}

        {w.streaks &&
          widgetCard(
            "Habit streaks",
            "current & longest",
            state.habits.length === 0 ? (
              <div className="py-6 text-center text-[12.5px] text-[var(--mut)]">No habits yet.</div>
            ) : (
              <div className="flex max-h-[300px] flex-col gap-2 overflow-y-auto pr-1">
                {state.habits.map((h) => {
                  const st = streakStats(h.completions);
                  return (
                    <div
                      key={h.id}
                      className="rounded-[8px] border border-[var(--line)] bg-[var(--bg)] px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-[13px] font-semibold">
                        <span className="truncate text-[var(--text)]">{h.name}</span>
                        <span className="font-mono tabular-nums text-[11.5px] text-[var(--ok)] shrink-0">
                          {st.current}d streak
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 font-mono tabular-nums text-[11px] text-[var(--mut)]">
                        <span>longest {st.longest}d</span>
                        <span>skip {st.longestGap}d</span>
                        <span>total {st.total}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          )}

        {w.estimates &&
          widgetCard(
            "Estimate vs actual",
            "completed tasks",
            estVsActual.planned === 0 ? (
              <div className="py-6 text-center text-[12.5px] text-[var(--mut)]">
                No completed tasks with estimates in range.
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                <div className="rounded-[8px] border border-[var(--line)] bg-[var(--bg)] p-3">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--mut)]">
                    Planned estimates
                  </div>
                  <div className="font-mono tabular-nums text-[20px] font-semibold text-[var(--text)]">
                    {fmtDur(estVsActual.planned)}
                  </div>
                </div>
                <div className="rounded-[8px] border border-[var(--accent)] bg-[var(--accent-soft)] p-3">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                    Actual tracked
                  </div>
                  <div className="font-mono tabular-nums text-[20px] font-semibold text-[var(--accent)]">
                    {fmtDur(estVsActual.actual)}
                  </div>
                </div>
              </div>
            )
          )}

        {w.energy &&
          widgetCard(
            "Energy & mood",
            "daily check-ins",
            <div className="flex max-h-[300px] flex-col gap-1.5 overflow-y-auto pr-1">
              {energies.length === 0 ? (
                <div className="py-6 text-center text-[12.5px] text-[var(--mut)]">
                  No check-ins in range.
                </div>
              ) : (
                [...energies].reverse().map(({ iso, log }) => (
                  <div
                    key={iso}
                    className="rounded-[8px] border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-[76px] shrink-0 font-mono tabular-nums text-[11px] text-[var(--mut)]">
                        {fmtDayShort(iso)}
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-[6px] bg-[var(--panel2)]">
                        <div
                          className="h-full rounded-[6px]"
                          style={{
                            width: `${Math.max(4, (log!.energy ?? 0) * 20)}%`,
                            background:
                              (log!.energy ?? 0) >= 4
                                ? "var(--ok)"
                                : (log!.energy ?? 0) >= 3
                                ? "var(--warn)"
                                : "var(--danger)",
                          }}
                        />
                      </div>
                      <span className="w-[32px] shrink-0 text-right font-mono tabular-nums text-[11px] font-semibold text-[var(--text)]">
                        {log!.energy != null ? `${log!.energy}/5` : "—"}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

        {w.estimateTasks &&
          widgetCard(
            "Estimate calibration",
            "planned vs actual by item",
            calibration.length === 0 ? (
              <div className="py-6 text-center text-[12.5px] text-[var(--mut)]">
                No estimated tasks with tracked time in range.
              </div>
            ) : isPrinting && activePrintScope === "summary" ? (
              <div className="p-4 rounded-[8px] border border-[var(--line)] bg-[var(--panel2)] text-[12px] text-[var(--mut)] text-center">
                Executive Summary Mode — Planned: {fmtDur(estVsActual.planned)} · Tracked:{" "}
                {fmtDur(estVsActual.actual)}.
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2 no-print font-mono tabular-nums">
                  <Seg
                    options={[
                      { value: "task", label: "Tasks" },
                      { value: "project", label: "Projects" },
                      { value: "tag", label: "Tags" },
                    ]}
                    value={calibDim}
                    onChange={setCalibDim}
                    size="sm"
                  />
                  <span className="rounded-[6px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-0.5 text-[11px] text-[var(--danger)]">
                    {calibSummary.over} over
                  </span>
                  <span className="rounded-[6px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-0.5 text-[11px] text-[var(--ok)]">
                    {calibSummary.under} under
                  </span>
                  <span className="rounded-[6px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-0.5 text-[11px] text-[var(--mut)]">
                    {calibSummary.accurate} on target
                  </span>
                </div>
                <div className="flex max-h-[340px] flex-col gap-2 overflow-y-auto pr-1">
                  {displayedCalibration.map((r) => {
                    const max = Math.max(r.planned, r.actual, 1);
                    const col =
                      r.status === "over"
                        ? "var(--danger)"
                        : r.status === "under"
                        ? "var(--ok)"
                        : "var(--accent)";
                    return (
                      <div
                        key={r.key}
                        className="rounded-[8px] border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[12.5px] font-semibold">
                          <span className="truncate text-[var(--text)]">{r.name}</span>
                          <span className="font-mono tabular-nums text-[11px] shrink-0" style={{ color: col }}>
                            {r.status === "over"
                              ? `+${r.pct}% over`
                              : r.status === "under"
                              ? `-${Math.abs(r.pct)}% under`
                              : "on target"}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-col gap-1.5 font-mono tabular-nums text-[10.5px]">
                          <div className="flex items-center gap-2">
                            <span className="w-[52px] shrink-0 text-[var(--mut)]">Planned</span>
                            <div className="h-1.5 flex-1 overflow-hidden rounded-[6px] bg-[var(--panel2)]">
                              <div
                                className="h-full rounded-[6px] bg-[var(--mut)]"
                                style={{ width: `${Math.max(2, (r.planned / max) * 100)}%` }}
                              />
                            </div>
                            <span className="w-[52px] shrink-0 text-right text-[var(--mut)]">
                              {fmtDur(r.planned)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="w-[52px] shrink-0 text-[var(--accent)]">Actual</span>
                            <div className="h-1.5 flex-1 overflow-hidden rounded-[6px] bg-[var(--panel2)]">
                              <div
                                className="h-full rounded-[6px]"
                                style={{ width: `${Math.max(2, (r.actual / max) * 100)}%`, background: col }}
                              />
                            </div>
                            <span className="w-[52px] shrink-0 text-right text-[var(--text)]">
                              {fmtDur(r.actual)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ),
            true
          )}

        {widgetCard(
          "Focus session pause analytics & branch audit",
          `${workSessions.length} logged sessions`,
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono tabular-nums">
              <div className="p-3 rounded-[8px] border border-[var(--line)] bg-[var(--bg)] flex flex-col gap-1">
                <span className="text-[10px] font-sans font-semibold uppercase tracking-wider text-[var(--mut)]">
                  Avg pause
                </span>
                <span className="text-[15px] font-semibold text-[var(--accent)]">
                  {pauseStats.avgPauseSec >= 60
                    ? `${Math.floor(pauseStats.avgPauseSec / 60)}m ${pauseStats.avgPauseSec % 60}s`
                    : `${pauseStats.avgPauseSec}s`}
                </span>
              </div>
              <div className="p-3 rounded-[8px] border border-[var(--line)] bg-[var(--bg)] flex flex-col gap-1">
                <span className="text-[10px] font-sans font-semibold uppercase tracking-wider text-[var(--mut)]">
                  Focus integrity
                </span>
                <span className="text-[15px] font-semibold text-[var(--ok)]">
                  {pauseStats.focusIntegrityPct}%
                </span>
              </div>
              <div className="p-3 rounded-[8px] border border-[var(--line)] bg-[var(--bg)] flex flex-col gap-1">
                <span className="text-[10px] font-sans font-semibold uppercase tracking-wider text-[var(--mut)]">
                  Shortest pause
                </span>
                <span className="text-[15px] font-semibold text-[var(--text)]">
                  {pauseStats.shortestPauseSec >= 60
                    ? `${Math.floor(pauseStats.shortestPauseSec / 60)}m ${pauseStats.shortestPauseSec % 60}s`
                    : `${pauseStats.shortestPauseSec}s`}
                </span>
              </div>
              <div className="p-3 rounded-[8px] border border-[var(--line)] bg-[var(--bg)] flex flex-col gap-1">
                <span className="text-[10px] font-sans font-semibold uppercase tracking-wider text-[var(--mut)]">
                  Zero-pause runs
                </span>
                <span className="text-[15px] font-semibold text-[var(--ok)]">
                  {pauseStats.zeroPauseSessions}/{workSessions.length}
                </span>
              </div>
            </div>

            {workSessions.length === 0 ? (
              <div className="py-6 text-center text-[12.5px] text-[var(--mut)]">
                No focus sessions logged in this range.
              </div>
            ) : (
              <div className="flex flex-col gap-2 max-h-[360px] overflow-y-auto pr-1">
                {[...workSessions].reverse().map((s) => {
                  const t = state.tasks.find((x) => x.id === s.taskId);
                  const p = t ? state.projects.find((pr) => pr.id === t.projectId) : null;
                  return (
                    <div
                      key={s.id}
                      className="flex flex-col gap-1.5 rounded-[8px] border border-[var(--line)] bg-[var(--bg)] p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ background: p?.color ?? "var(--accent)" }}
                          />
                          <span className="font-semibold text-[12.5px] truncate text-[var(--text)]">
                            {t?.title ?? "Quick Focus (No Task)"}
                          </span>
                          {p && (
                            <span
                              className="rounded-[6px] border border-[var(--line)] px-1.5 py-0.5 text-[10px] shrink-0"
                              style={{ color: p.color }}
                            >
                              {p.name}
                            </span>
                          )}
                        </div>
                        <span className="font-mono tabular-nums text-[12px] font-semibold text-[var(--accent)] shrink-0">
                          {fmtDur(sessionMinutes(s))}
                        </span>
                      </div>
                      <div className="border-t border-[var(--line)] pt-1.5">
                        <SessionTimelineBranch session={s} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>,
          true
        )}
      </div>

      {/* PDF Export Modal */}
      <Modal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        title="Export PDF / Print Report"
        width={560}
      >
        <div className="flex flex-col gap-4 text-xs">
          <p className="text-[12.5px] text-[var(--mut)] leading-relaxed">
            Choose what to include in your PDF report.
          </p>

          <div className="flex flex-col gap-2">
            {[
              {
                id: "top5",
                title: "Summary + Top 5 Tasks (Recommended)",
                desc: "Overview KPIs, rhythm charts, streaks, top tags, and top 5 estimate calibrations.",
              },
              {
                id: "all",
                title: `Full Detailed (${calibration.length} items)`,
                desc: "Includes all estimated items in this date range.",
              },
              {
                id: "custom",
                title: "Custom Task Selection",
                desc: "Choose specific tasks or projects to include.",
              },
              {
                id: "summary",
                title: "Overview Only",
                desc: "Summary totals, category breakdowns, and tags.",
              },
            ].map((opt) => {
              const selected = pdfScope === opt.id;
              return (
                <button
                  type="button"
                  key={opt.id}
                  onClick={() => setPdfScope(opt.id as "summary" | "top5" | "custom" | "all")}
                  className={cn(
                    "w-full text-left cursor-pointer rounded-[8px] border p-3 transition-colors",
                    selected
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                      : "border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--panel2)]"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "font-semibold text-[13px]",
                        selected ? "text-[var(--accent)]" : "text-[var(--text)]"
                      )}
                    >
                      {opt.title}
                    </span>
                    <span
                      className={cn(
                        "h-4 w-4 rounded-[6px] border flex items-center justify-center shrink-0",
                        selected
                          ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                          : "border-[var(--line)]"
                      )}
                    >
                      {selected && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                    </span>
                  </div>
                  <p className="mt-1 text-[11.5px] text-[var(--mut)]">{opt.desc}</p>
                </button>
              );
            })}
          </div>

          {pdfScope === "custom" && (
            <div className="flex flex-col gap-2 rounded-[8px] border border-[var(--line)] bg-[var(--bg)] p-3">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--mut)]" />
                  <input
                    type="text"
                    value={taskSearchQuery}
                    onChange={(e) => setTaskSearchQuery(e.target.value)}
                    placeholder="Search tasks..."
                    className="w-full rounded-[6px] border border-[var(--line)] bg-[var(--panel)] py-1.5 pl-8 pr-3 text-xs outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <Btn
                  size="sm"
                  variant="outline"
                  onClick={() => setSelectedTaskKeys(new Set(calibration.map((c) => c.key)))}
                >
                  All
                </Btn>
                <Btn size="sm" variant="outline" onClick={() => setSelectedTaskKeys(new Set())}>
                  Clear
                </Btn>
              </div>
              <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
                {calibration
                  .filter(
                    (c) =>
                      !taskSearchQuery ||
                      c.name.toLowerCase().includes(taskSearchQuery.toLowerCase())
                  )
                  .map((c) => {
                    const isChecked = selectedTaskKeys.has(c.key);
                    return (
                      <label
                        key={c.key}
                        className="flex cursor-pointer items-center justify-between rounded-[6px] px-2 py-1.5 hover:bg-[var(--panel2)]"
                      >
                        <div className="flex items-center gap-2 min-w-0 pr-2">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {
                              const next = new Set(selectedTaskKeys);
                              if (isChecked) next.delete(c.key);
                              else next.add(c.key);
                              setSelectedTaskKeys(next);
                            }}
                            className="rounded accent-[var(--accent)]"
                          />
                          <span className="truncate text-xs text-[var(--text)]">{c.name}</span>
                        </div>
                        <span className="shrink-0 text-[11px] font-mono tabular-nums text-[var(--mut)]">
                          {fmtDur(c.actual)} / {fmtDur(c.planned)}
                        </span>
                      </label>
                    );
                  })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--line)]">
            <Btn variant="ghost" onClick={() => setExportModalOpen(false)}>
              Cancel
            </Btn>
            <Btn
              variant="primary"
              onClick={() => {
                setActivePrintScope(pdfScope);
                setIsPrinting(true);
                setExportModalOpen(false);
                setTimeout(() => {
                  window.print();
                  setTimeout(() => setIsPrinting(false), 1000);
                }, 150);
              }}
            >
              <Printer size={14} strokeWidth={1.75} />
              Generate PDF
            </Btn>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function DeltaChip({
  label,
  value,
  prev,
  fmt,
}: {
  label: string;
  value: number;
  prev: number;
  fmt: (n: number) => string;
}) {
  const pct = prev > 0 ? Math.round(((value - prev) / prev) * 100) : value > 0 ? 100 : 0;
  const flat = value === prev;
  const up = pct >= 0;
  return (
    <span
      className="rounded-[6px] border px-2 py-0.5 text-[11px] font-mono tabular-nums"
      style={{
        borderColor: "var(--line)",
        background: "var(--bg)",
        color: flat ? "var(--mut)" : up ? "var(--ok)" : "var(--danger)",
      }}
      title={`Last week: ${fmt(prev)}`}
    >
      {label} {fmt(value)} ({flat ? "0%" : `${up ? "+" : "-"}${Math.abs(pct)}%`})
    </span>
  );
}

function TimeOfDayChart({
  hourBuckets,
  peakHour,
  maxHour,
}: {
  hourBuckets: number[];
  peakHour: number;
  maxHour: number;
}) {
  const [hoveredH, setHoveredH] = useState<number | null>(null);
  const hasData = hourBuckets.some((v) => v > 0);
  const activeHours = hourBuckets.filter((v) => v > 0).length;

  const fmtH12 = (h: number) => {
    const ampm = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12} ${ampm}`;
  };

  if (!hasData) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-center">
        <Clock size={26} strokeWidth={1.75} className="text-[var(--mut)] mb-2" />
        <div className="text-[13px] font-semibold text-[var(--text)]">
          No focus activity in this time range
        </div>
        <div className="text-[12px] text-[var(--mut)] mt-0.5 max-w-sm">
          Sessions appear across the 24-hour day to highlight your natural peak focus hours.
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5 w-full select-none">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
        <div className="flex items-center gap-2">
          <span className="rounded-[6px] border border-[var(--line)] bg-[var(--bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
            {hoveredH !== null
              ? `${String(hoveredH).padStart(2, "0")}:00 (${fmtH12(hoveredH)}): ${fmtDur(hourBuckets[hoveredH])}`
              : `Peak: ${fmtH12(peakHour)} (${fmtDur(hourBuckets[peakHour])})`}
          </span>
          <span className="text-[11px] text-[var(--mut)]">{activeHours}/24 hours active</span>
        </div>
      </div>

      <div className="relative flex h-[100px] w-full items-end gap-[2px] sm:gap-1.5 border-b border-[var(--line)] pb-1 pt-4">
        {hourBuckets.map((v, h) => {
          const isPeak = h === peakHour && v > 0;
          const isHovered = hoveredH === h;
          const heightPct = v > 0 ? Math.max(8, Math.round((v / maxHour) * 100)) : 3;

          return (
            <div
              key={h}
              onMouseEnter={() => setHoveredH(h)}
              onMouseLeave={() => setHoveredH(null)}
              onClick={() => setHoveredH(h === hoveredH ? null : h)}
              className="relative flex h-full flex-1 items-end justify-center cursor-pointer"
              title={`${String(h).padStart(2, "0")}:00 — ${fmtDur(v)}`}
            >
              <div
                className="w-full rounded-t-[3px] transition-colors"
                style={{
                  height: `${heightPct}%`,
                  background:
                    v > 0
                      ? isPeak
                        ? "var(--accent)"
                        : isHovered
                        ? "var(--text)"
                        : "var(--info)"
                      : "var(--panel2)",
                  opacity: v > 0 ? (isHovered || isPeak ? 1 : 0.72) : 0.5,
                }}
              />
            </div>
          );
        })}
      </div>

      <div className="flex w-full items-start gap-[2px] sm:gap-1.5 font-mono tabular-nums text-[9.5px] text-[var(--mut)]">
        {hourBuckets.map((_, h) => {
          const showLabel = h === 0 || h === 4 || h === 8 || h === 12 || h === 16 || h === 20 || h === 23;
          const labelText =
            h === 0 ? "12a" : h === 12 ? "12p" : `${h % 12 || 12}${h >= 12 ? "p" : "a"}`;
          return (
            <div
              key={h}
              className={cn(
                "flex-1 text-center truncate",
                hoveredH === h && "text-[var(--accent)] font-semibold"
              )}
            >
              {showLabel ? labelText : ""}
            </div>
          );
        })}
      </div>
    </div>
  );
}
