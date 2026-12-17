import { useEffect, useMemo, useState } from "react";
import { Flame, Lightbulb, Settings2, Target, Clock, Printer, Check, Search, Pause, Sparkles, CheckCircle2 } from "lucide-react";
import { useApp } from "../store";
import { useMinuteTick } from "../context/TimerTickContext";
import {
  MONTHS, WEEKDAYS_SHORT, addDaysIso, fmtDayShort, fmtDur, isoDate, listDates, parseIso,
  sessionMinutes, streakStats, todayIso, weekStartIso, fmtClock, getSessionActiveIntervals,
} from "../utils/core";
import { LIFE_LOG_CATEGORIES, LIFE_LOG_PROJECT_ID } from "../types";
import { BarRow, Btn, EmptyState, Modal, Seg, cn } from "../components/ui";
import { SessionTimelineBranch } from "../components/SessionTimelineBranch";

type Preset = "week" | "last7" | "month" | "last30" | "all" | "custom";

export function ReportsView() {
  const { state, setView, setPendingProjectFilterId, setPendingTagFilter } = useApp();
  const minuteTick = useMinuteTick();
  const today = todayIso();
  const [preset, setPreset] = useState<Preset>("month");
  const [from, setFrom] = useState(() => {
    const d = parseIso(todayIso());
    return isoDate(new Date(d.getFullYear(), d.getMonth(), 1));
  });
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
    if (p === "week") { setFrom(weekStartIso(today)); setTo(today); }
    else if (p === "last7") { setFrom(addDaysIso(today, -6)); setTo(today); }
    else if (p === "month") { setFrom(isoDate(new Date(d.getFullYear(), d.getMonth(), 1))); setTo(today); }
    else if (p === "last30") { setFrom(addDaysIso(today, -29)); setTo(today); }
    else if (p === "all") { setFrom("2000-01-01"); setTo(today); }
  };

  const days = useMemo(() => listDates(from, to), [from, to]);

  const isLifeTask = (taskId?: string | null) => {
    if (!taskId) return false;
    const t = state.tasks.find((x) => x.id === taskId);
    return t?.projectId === LIFE_LOG_PROJECT_ID;
  };

  const sessions = useMemo(
    () => state.sessions.filter((s) => { const d = isoDate(new Date(s.startedAt)); return d >= from && d <= to; }),
    [state.sessions, from, to, minuteTick],
  );

  // Pure work sessions (exclude Life Log routine streams so deep work stats stay clean, include unassigned focus sessions)
  const workSessions = useMemo(
    () => sessions.filter((s) => s.mode !== "break" && (!s.taskId || !isLifeTask(s.taskId))),
    [sessions, state.tasks, minuteTick],
  );
  const totalMin = useMemo(
    () => workSessions.reduce((a, s) => a + sessionMinutes(s), 0),
    [workSessions, minuteTick],
  );

  // Sessions tracked on Life Log tasks
  const lifeSessions = useMemo(
    () => sessions.filter((s) => s.taskId && s.mode !== "break" && isLifeTask(s.taskId)),
    [sessions, state.tasks, minuteTick],
  );

  const w = state.settings.reportWidgets;
  const anyWidget = Object.values(w).some(Boolean);

  /* ---- time of day (sliced proportionally across hourly boundaries, strictly active intervals) ---- */
  const hourBuckets = useMemo(() => {
    const b = Array(24).fill(0) as number[];
    for (const s of workSessions) {
      const intervals = getSessionActiveIntervals(s);
      for (const { start, end } of intervals) {
        let curr = start;
        while (curr < end) {
          const d = new Date(curr);
          d.setMinutes(60, 0, 0); // start of next hour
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

  /* ---- completed work tasks + estimates (exclude routine life checklist) ---- */
  const completedIn = useMemo(() => {
    const out: { title: string; at: number }[] = [];
    for (const t of state.tasks) {
      if (t.projectId === LIFE_LOG_PROJECT_ID) continue;
      if (t.done && t.doneAt) { const d = isoDate(new Date(t.doneAt)); if (d >= from && d <= to) out.push({ title: t.title, at: t.doneAt }); }
      for (const c of t.completions) { const d = isoDate(new Date(c.at)); if (d >= from && d <= to) out.push({ title: `${t.title} ↻`, at: c.at }); }
    }
    return out;
  }, [state.tasks, from, to]);

  const completedLifeCount = useMemo(() => {
    let count = 0;
    for (const t of state.tasks) {
      if (t.projectId !== LIFE_LOG_PROJECT_ID) continue;
      if (t.done && t.doneAt) { const d = isoDate(new Date(t.doneAt)); if (d >= from && d <= to) count++; }
      for (const c of t.completions) { const d = isoDate(new Date(c.at)); if (d >= from && d <= to) count++; }
    }
    return count;
  }, [state.tasks, from, to]);

  const estVsActual = useMemo(() => {
    let planned = 0, actual = 0;
    for (const t of state.tasks) {
      if (t.projectId === LIFE_LOG_PROJECT_ID) continue;
      if (!t.done || !t.doneAt || t.estimateMin <= 0) continue;
      const d = isoDate(new Date(t.doneAt));
      if (d < from || d > to) continue;
      planned += t.estimateMin;
      actual += state.sessions.filter((s) => s.taskId === t.id && s.mode !== "break").reduce((a, s) => a + sessionMinutes(s), 0);
    }
    return { planned, actual };
  }, [state.tasks, state.sessions, from, to]);

  /* ---- Life Log vs Work breakdown ---- */
  const lifeTasks = useMemo(() => {
    if (state.settings.showLifeLogProject === false) return [];
    return state.tasks.filter((t) => {
      if (t.projectId !== LIFE_LOG_PROJECT_ID) return false;
      if (t.due && t.due >= from && t.due <= to) return true;
      if (t.done && t.doneAt) {
        const d = isoDate(new Date(t.doneAt));
        if (d >= from && d <= to) return true;
      }
      if (t.completions.some((c) => { const cd = isoDate(new Date(c.at)); return cd >= from && cd <= to; })) return true;
      if (lifeSessions.some((s) => s.taskId === t.id)) return true;
      const cd = isoDate(new Date(t.createdAt));
      return !t.due && !t.doneAt && cd >= from && cd <= to;
    });
  }, [state.tasks, from, to, state.settings.showLifeLogProject, lifeSessions]);

  const lifeMin = useMemo(() => {
    return lifeTasks.reduce((acc, t) => {
      const taskSessionMin = lifeSessions.filter((s) => s.taskId === t.id).reduce((a, s) => a + sessionMinutes(s), 0);
      const min = taskSessionMin > 0 ? taskSessionMin : (t.durationMin || t.estimateMin || 0);
      return acc + min;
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
        const taskSessionMin = lifeSessions.filter((s) => s.taskId === t.id).reduce((a, s) => a + sessionMinutes(s), 0);
        const taskMin = taskSessionMin > 0 ? taskSessionMin : (t.durationMin || t.estimateMin || 0);
        cur.min += taskMin;
      }
    }
    return [...map.values()].filter((x) => x.min > 0).sort((a, b) => b.min - a.min);
  }, [lifeTasks, lifeSessions]);

  /* ---- estimate calibration (task / project / tag) ---- */
  const [calibDim, setCalibDim] = useState<"task" | "project" | "tag">("task");
  const calibration = useMemo(() => {
    const inRange = new Set<string>();
    for (const s of workSessions) if (s.taskId) inRange.add(s.taskId);
    for (const t of state.tasks) {
      if (t.projectId === LIFE_LOG_PROJECT_ID) continue;
      if (t.done && t.doneAt) { const d = isoDate(new Date(t.doneAt)); if (d >= from && d <= to) inRange.add(t.id); }
      for (const c of t.completions) { const d = isoDate(new Date(c.at)); if (d >= from && d <= to) inRange.add(t.id); }
    }
    type Row = { key: string; name: string; emoji?: string; color?: string; planned: number; actual: number };
    const rows = new Map<string, Row>();
    const add = (key: string, name: string, emoji: string | undefined, color: string | undefined, planned: number, actual: number) => {
      const r = rows.get(key) ?? { key, name, emoji, color, planned: 0, actual: 0 };
      r.planned += planned;
      r.actual += actual;
      rows.set(key, r);
    };
    const trackedFor = (tid: string) => workSessions.filter((s) => s.taskId === tid).reduce((a, s) => a + sessionMinutes(s), 0);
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
        for (const tag of tags) add(`tag:${tag}`, tag, undefined, state.tagColors[tag] ?? "var(--accent)", t.estimateMin, actual);
      }
    }
    return [...rows.values()]
      .filter((r) => r.planned > 0)
      .map((r) => {
        const delta = r.actual - r.planned;
        const pct = Math.round((delta / Math.max(1, r.planned)) * 100);
        const status: "over" | "under" | "accurate" = Math.abs(pct) <= 10 ? "accurate" : delta > 0 ? "over" : "under";
        return { ...r, delta, pct, status };
      })
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  }, [calibDim, state.tasks, state.projects, state.sessions, state.tagColors, workSessions, from, to]);
  const calibSummary = useMemo(() => ({
    over: calibration.filter((r) => r.status === "over").length,
    under: calibration.filter((r) => r.status === "under").length,
    accurate: calibration.filter((r) => r.status === "accurate").length,
  }), [calibration]);

  useEffect(() => {
    if (selectedTaskKeys.size === 0 && calibration.length > 0) {
      setSelectedTaskKeys(new Set(calibration.slice(0, 5).map((c) => c.key)));
    }
  }, [calibration]);

  const displayedCalibration = useMemo(() => {
    if (!isPrinting) return calibration;
    if (activePrintScope === "summary") return [];
    if (activePrintScope === "top5") return calibration.slice(0, 5);
    if (activePrintScope === "custom") {
      return calibration.filter((r) => selectedTaskKeys.has(r.key));
    }
    return calibration;
  }, [calibration, isPrinting, activePrintScope, selectedTaskKeys]);

  /* ---- productivity analytics: last 8 weeks ---- */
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
        if (d >= ws && d <= we) { min += sessionMinutes(s); activeDays.add(d); }
      }
      let done = 0;
      for (const t of state.tasks) {
        if (t.projectId === LIFE_LOG_PROJECT_ID) continue;
        if (t.done && t.doneAt) { const d = isoDate(new Date(t.doneAt)); if (d >= ws && d <= we) done++; }
        for (const c of t.completions) { const d = isoDate(new Date(c.at)); if (d >= ws && d <= we) done++; }
      }
      weeks.push({ ws, min, done, active: activeDays.size });
    }
    return weeks;
  }, [state.sessions, state.tasks, today]);

  /* ---- session quality ---- */
  const quality = useMemo(() => {
    if (workSessions.length === 0) return null;
    const mins = workSessions.map((s) => sessionMinutes(s));
    const avg = Math.round(mins.reduce((a, b) => a + b, 0) / mins.length);
    const longestIdx = mins.indexOf(Math.max(...mins));
    const longestTask = state.tasks.find((t) => t.id === workSessions[longestIdx]?.taskId);
    const deepThreshold = Math.min(25, Math.max(15, state.settings.pomodoroMin || 25));
    const deepMin = mins.filter((m) => m >= deepThreshold).reduce((a, b) => a + b, 0);
    const pauses = workSessions.reduce((a, s) => a + s.pauses.length, 0);
    return { avg, longest: mins.length > 0 ? Math.max(...mins) : 0, longestTask: longestTask?.title ?? "task", deepMin, pauses };
  }, [workSessions, state.tasks, state.settings.pomodoroMin]);

  /* ---- pause analytics across sessions in range ---- */
  const pauseStats = useMemo(() => {
    let totalPauseMs = 0;
    let totalPausesCount = 0;
    const allPauseLengthsMs: number[] = [];
    let lowestPauseSession: { session: typeof workSessions[0]; pauseMs: number } | null = null;
    let highestPauseSession: { session: typeof workSessions[0]; pauseMs: number } | null = null;

    workSessions.forEach((s) => {
      const pCount = s.pauses.length;
      totalPausesCount += pCount;
      let sPauseMs = 0;
      s.pauses.forEach((p) => {
        const resume = p.resumeAt ?? (s.endedAt ?? Date.now());
        const dur = Math.max(0, resume - p.at);
        sPauseMs += dur;
        allPauseLengthsMs.push(dur);
      });
      totalPauseMs += sPauseMs;

      if (pCount > 0) {
        if (!lowestPauseSession || sPauseMs < lowestPauseSession.pauseMs) {
          lowestPauseSession = { session: s, pauseMs: sPauseMs };
        }
        if (!highestPauseSession || sPauseMs > highestPauseSession.pauseMs) {
          highestPauseSession = { session: s, pauseMs: sPauseMs };
        }
      }
    });

    const avgPauseSec = allPauseLengthsMs.length > 0 ? Math.round(totalPauseMs / allPauseLengthsMs.length / 1000) : 0;
    const shortestPauseSec = allPauseLengthsMs.length > 0 ? Math.round(Math.min(...allPauseLengthsMs) / 1000) : 0;
    const longestPauseSec = allPauseLengthsMs.length > 0 ? Math.round(Math.max(...allPauseLengthsMs) / 1000) : 0;
    const zeroPauseSessions = workSessions.filter((s) => s.pauses.length === 0).length;
    const totalPauseMin = Math.round(totalPauseMs / 60000);
    const focusIntegrityPct =
      totalMin > 0 ? Math.min(100, Math.round((totalMin / (totalMin + totalPauseMin)) * 100)) : 100;

    return {
      totalPausesCount,
      totalPauseMs,
      totalPauseMin,
      avgPauseSec,
      shortestPauseSec,
      longestPauseSec,
      zeroPauseSessions,
      focusIntegrityPct,
      lowestPauseSession,
      highestPauseSession,
    };
  }, [workSessions, totalMin]);

  /* ---- weekdays ---- */
  const byWeekday = useMemo(() => {
    const b = Array(7).fill(0) as number[];
    for (const s of workSessions) b[(new Date(s.startedAt).getDay() + 6) % 7] += sessionMinutes(s);
    return b;
  }, [workSessions]);

  /* ---- energy ---- */
  const energies = days.map((iso) => ({ iso, log: state.dayLogs[iso] })).filter((x) => x.log);

  /* ---- insights ---- */
  const insights = useMemo(() => {
    const out: { icon: React.ReactNode; text: string }[] = [];
    if (totalMin > 0) {
      out.push({ icon: <Target size={13} />, text: `Your most productive hour is ${String(peakHour).padStart(2, "0")}:00–${String((peakHour + 1) % 24).padStart(2, "0")}:00 with ${fmtDur(hourBuckets[peakHour])} tracked in range.` });
      const best = byWeekday.indexOf(Math.max(...byWeekday));
      if (Math.max(...byWeekday) > 0) out.push({ icon: <Flame size={13} />, text: `${["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"][best]} are your strongest days (${fmtDur(byWeekday[best])} tracked).` });
      if (quality) {
        out.push({ icon: <Lightbulb size={13} />, text: `Average session is ${fmtDur(quality.avg)}; ${Math.round((quality.deepMin / Math.max(1, totalMin)) * 100)}% of your time was deep work (sessions ≥ 25 min).` });
      }
    }
    if (estVsActual.planned > 0) {
      const ratio = Math.round((estVsActual.actual / estVsActual.planned) * 100);
      out.push({
        icon: <Lightbulb size={13} />,
        text: ratio > 115
          ? `Completed tasks ran ${ratio - 100}% over their estimates — consider padding estimates or splitting tasks.`
          : ratio < 85
            ? `You beat estimates by ${100 - ratio}% — you can afford bolder estimates.`
            : `Estimates are well calibrated (${ratio}% of planned) — keep trusting them.`,
      });
    }
    /* momentum: last 7 days vs the 7 before */
    const tracked = new Map<string, number>();
    for (const s of workSessions) {
      if (s.taskId && s.mode !== "break") {
        const d = isoDate(new Date(s.startedAt));
        tracked.set(d, (tracked.get(d) ?? 0) + sessionMinutes(s));
      }
    }
    let last7 = 0, prev7 = 0;
    for (let i = 0; i < 7; i++) last7 += tracked.get(addDaysIso(to, -i)) ?? 0;
    for (let i = 7; i < 14; i++) prev7 += tracked.get(addDaysIso(to, -i)) ?? 0;
    if (prev7 > 0 && last7 > 0) {
      const delta = Math.round(((last7 - prev7) / prev7) * 100);
      out.push({
        icon: delta >= 0 ? <Flame size={13} /> : <Lightbulb size={13} />,
        text: `Momentum: last 7 days ${delta >= 0 ? "up" : "down"} ${Math.abs(delta)}% vs the 7 before (${fmtDur(last7)} vs ${fmtDur(prev7)}).`,
      });
    }
    /* longest run of consecutive working days (all history) */
    const workedDays = [...new Set(state.sessions.filter((s) => s.taskId && s.mode !== "break" && !isLifeTask(s.taskId)).map((s) => isoDate(new Date(s.startedAt))))];
    if (workedDays.length > 1) {
      const nums = workedDays.map((d) => Math.round(parseIso(d).getTime() / 86400000)).sort((a, b) => a - b);
      let run = 1, bestRun = 1;
      for (let i = 1; i < nums.length; i++) {
        if (nums[i] === nums[i - 1] + 1) { run++; bestRun = Math.max(bestRun, run); }
        else run = 1;
      }
      out.push({ icon: <Flame size={13} />, text: `Your all-time longest focus streak is ${bestRun} consecutive day${bestRun === 1 ? "" : "s"} with tracked work.` });
    }
    return out;
  }, [totalMin, hourBuckets, peakHour, byWeekday, quality, estVsActual, workSessions, state.sessions, to]);

  const maxHour = Math.max(1, ...hourBuckets);
  const widgetCard = (title: string, sub: string, body: React.ReactNode, span = false) => (
    <div className={cn("card card-hover engine-panel p-4 w-full min-w-0 overflow-hidden", span && "lg:col-span-2")}>
      <div className="flex items-baseline justify-between min-w-0 gap-2">
        <div className="font-display text-[14.5px] font-bold tracking-tight truncate">{title}</div>
        <div className="text-[10.5px] font-bold uppercase tracking-wider shrink-0" style={{ color: "var(--mut)" }}>{sub}</div>
      </div>
      <div className="mt-3 min-w-0 w-full overflow-hidden">{body}</div>
    </div>
  );

  return (
    <div className="flex flex-col gap-4 w-full max-w-full min-w-0 overflow-x-hidden">
      <div className="flex flex-wrap items-end justify-between gap-3 min-w-0 w-full">
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[24px] font-bold tracking-tight truncate">Reports</h1>
          <p className="text-[13px] font-semibold truncate" style={{ color: "var(--mut)" }}>
            Look back at any stretch — every number is computed from your local history. Day-by-day detail lives in the Day Log.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 no-print">
          <Btn variant="primary" onClick={() => setExportModalOpen(true)} className="gap-1.5 text-xs font-bold shadow-sm">
            <Printer size={13} />
            <span>Export PDF / Print</span>
          </Btn>
          <Btn variant="outline" onClick={() => setView("settings")}><Settings2 size={13} /> Widgets</Btn>
        </div>
      </div>

      {/* range bar */}
      <div className="card engine-panel flex flex-wrap items-center gap-2 p-3 w-full min-w-0 overflow-hidden no-print">
        {([["week", "This week"], ["last7", "Last 7 days"], ["month", "This month"], ["last30", "Last 30 days"], ["all", "All time"]] as [Preset, string][]).map(([p, l]) => (
          <button key={p} onClick={() => applyPreset(p)} className="rounded-lg px-2.5 py-1 text-[12px] font-bold transition-all"
            style={preset === p ? { background: "var(--accent)", color: "var(--on-accent)", cursor: "pointer" } : { color: "var(--mut)", background: "var(--bg)", cursor: "pointer" }}>
            {l}
          </button>
        ))}
        <div className="flex items-center gap-2 text-[12px] font-bold sm:ml-auto shrink-0 flex-nowrap" style={{ color: "var(--mut)" }}>
          <input type="date" className="inp !w-[130px] sm:!w-[138px] shrink-0 text-center text-xs" value={from} max={to} onChange={(e) => { setFrom(e.target.value); setPreset("custom"); }} />
          <span className="shrink-0">→</span>
          <input type="date" className="inp !w-[130px] sm:!w-[138px] shrink-0 text-center text-xs" value={to} min={from} onChange={(e) => { setTo(e.target.value); setPreset("custom"); }} />
        </div>
      </div>

      {/* Hero Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full min-w-0">
        <div className="card card-hover engine-panel p-4 flex flex-col justify-between border-l-4 border-l-[var(--accent)]">
          <div className="flex items-center justify-between text-xs font-bold text-[var(--mut)] uppercase tracking-wider">
            <span>Total Time Focused</span>
            <span className="chip !py-0.5 text-[10px] text-[var(--accent)]">
              {quality && totalMin > 0 ? `${Math.round((quality.deepMin / totalMin) * 100)}% deep work` : "0% deep work"}
            </span>
          </div>
          <div className="font-mono text-3xl sm:text-4xl font-extrabold text-[var(--accent)] my-1.5 tnum">
            {fmtDur(totalMin)}
          </div>
          <div className="text-xs font-semibold text-[var(--mut)] flex items-center gap-1.5 flex-wrap">
            <span>Daily avg: <b className="text-[var(--text)]">{fmtDur(Math.round(totalMin / Math.max(1, days.length)))}</b></span>
            <span>•</span>
            <span>{new Set(workSessions.map((s) => isoDate(new Date(s.startedAt)))).size} active focus days</span>
          </div>
        </div>

        <div className="card card-hover engine-panel p-4 flex flex-col justify-between border-l-4 border-l-[var(--ok)]">
          <div className="flex items-center justify-between text-xs font-bold text-[var(--mut)] uppercase tracking-wider">
            <span>Total Sessions Logged</span>
            <span className="chip !py-0.5 text-[10px] text-[var(--ok)]">
              {completedIn.length} work task{completedIn.length === 1 ? "" : "s"} completed
            </span>
          </div>
          <div className="font-mono text-3xl sm:text-4xl font-extrabold text-[var(--text)] my-1.5 tnum">
            {workSessions.length} <span className="text-lg font-bold text-[var(--mut)]">sessions</span>
          </div>
          <div className="text-xs font-semibold text-[var(--mut)] flex items-center gap-1.5 flex-wrap">
            <span>Avg session: <b className="text-[var(--text)]">{quality ? fmtDur(quality.avg) : "0m"}</b></span>
            <span>•</span>
            <span>{quality?.pauses ?? 0} pause{(quality?.pauses ?? 0) === 1 ? "" : "s"} logged</span>
            {completedLifeCount > 0 && state.settings.showLifeLogProject !== false && (
              <>
                <span>•</span>
                <span className="text-sky-500 font-semibold">{completedLifeCount} routine logs</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Life Balance: Work vs Routine & Life Log */}
      {state.settings.showLifeLogProject !== false && (
        <div
          className={cn(
            "card card-hover engine-panel p-4.5 w-full min-w-0 border",
            state.settings.layout === "glass" ? "glass-regular" : "bg-[var(--panel)]"
          )}
          style={{ borderColor: "var(--line)" }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3" style={{ borderColor: "var(--line)" }}>
            <div className="flex items-center gap-2">
              <span className="text-xl">🌊</span>
              <div>
                <div className="font-display text-[15.5px] font-bold tracking-tight">
                  Life Balance · Work vs Routine Life
                </div>
                <div className="text-xs font-semibold text-[var(--mut)]">
                  Comparing deep work sessions vs lifestyle streams (YouTube, research, vibe coding, habits)
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="chip text-xs font-bold text-[var(--accent)] border-[var(--accent)] bg-[var(--accent-soft)]">
                Work: {fmtDur(totalMin)} ({workPct}%)
              </span>
              <span className="chip text-xs font-bold text-sky-500 border-sky-500/40 bg-sky-500/10">
                Life Log: {fmtDur(lifeMin)} ({lifePct}%)
              </span>
            </div>
          </div>

          {/* Visual proportion bar */}
          <div className="mt-3.5 space-y-1.5">
            <div className="h-3 w-full rounded-full overflow-hidden flex bg-[var(--panel2)] border border-[var(--line)]">
              <div
                className="h-full transition-all"
                style={{ width: `${workPct}%`, background: "var(--accent)" }}
                title={`Work & Projects: ${workPct}% (${fmtDur(totalMin)})`}
              />
              <div
                className="h-full transition-all bg-sky-500"
                style={{ width: `${lifePct}%` }}
                title={`Routine & Life Streams: ${lifePct}% (${fmtDur(lifeMin)})`}
              />
            </div>
            <div className="flex justify-between text-[11px] font-bold text-[var(--mut)]">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[var(--accent)] inline-block" />
                Work & Focus Sessions ({workPct}%)
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-sky-500 inline-block" />
                Routine, Learning & Lifestyle ({lifePct}%)
              </span>
            </div>
          </div>

          {/* Life stream activity chips */}
          {lifeCategoryBreakdown.length > 0 ? (
            <div className="mt-4 pt-3 border-t grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2" style={{ borderColor: "var(--line)" }}>
              {lifeCategoryBreakdown.map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between p-2.5 rounded-xl border bg-[var(--bg)]"
                  style={{ borderColor: "var(--line)" }}
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <span>{item.emoji}</span>
                    <span className="text-xs font-bold truncate">{item.label}</span>
                  </div>
                  <span className="font-mono text-xs font-extrabold text-[var(--text)] shrink-0 pl-1">
                    {fmtDur(item.min)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-3 pt-2 text-[11px] text-[var(--mut)] font-medium">
              💡 Log your YouTube watching, vibe coding, reading or leisure under the <strong>🌊 Life Log</strong> project in Tasks to see your breakdown here.
            </div>
          )}
        </div>
      )}

      {/* summary strip */}
      <div className="stagger grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5 w-full min-w-0">
        {[
          { k: "Completed", v: String(completedIn.length), sub: "work deliverables" },
          { k: "Active days", v: `${new Set(workSessions.map((s) => isoDate(new Date(s.startedAt)))).size}/${days.length}`, sub: "days with focus" },
          { k: "Pace", v: `${Math.round((completedIn.length / Math.max(1, days.length)) * 10) / 10}/day`, sub: "completion velocity" },
          { k: "Peak hour", v: hourBuckets.some((x) => x > 0) ? `${String(peakHour).padStart(2, "0")}:00` : "—", sub: "most-worked hour" },
          { k: "Avg energy", v: energies.length ? `${(Math.round((energies.reduce((a, x) => a + (x.log?.energy ?? 0), 0) / energies.length) * 10) / 10)}/5` : "—", sub: "from check-ins" },
        ].map((x) => (
          <div key={x.k} className="card card-hover engine-panel p-3 min-w-0 overflow-hidden">
            <div className="font-mono text-[20px] font-bold tnum truncate" style={{ color: "var(--accent)" }}>{x.v}</div>
            <div className="mt-0.5 text-[10px] font-bold uppercase tracking-wider truncate" style={{ color: "var(--mut)" }}>{x.k}</div>
            <div className="text-[10px] font-semibold truncate" style={{ color: "var(--mut)" }}>{x.sub}</div>
          </div>
        ))}
      </div>

      {!anyWidget && (
        <div className="card w-full min-w-0 overflow-hidden">
          <EmptyState icon={Settings2} title="All report widgets are hidden" body="Open Settings → Report widgets and switch some on — the grid reflows automatically." />
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2 [grid-auto-flow:dense] w-full min-w-0">
        {w.insights && widgetCard("Productivity insights", "auto-generated", (
          insights.length === 0 ? (
            <div className="py-4 text-center text-[12.5px]" style={{ color: "var(--mut)" }}>Log some focused time and insights will appear here.</div>
          ) : (
            <div className="flex flex-col gap-2">
              {insights.map((i, idx) => (
                <div key={idx} className="flex items-start gap-2.5 rounded-xl border px-3 py-2.5" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
                  <span className="mt-0.5 shrink-0" style={{ color: "var(--accent)" }}>{i.icon}</span>
                  <span className="text-[12.5px] font-semibold leading-relaxed">{i.text}</span>
                </div>
              ))}
            </div>
          )
        ), true)}

        {w.analytics && widgetCard("Productivity analytics", "week over week", (
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <DeltaChip label="Focus" value={weeklyTrend[7].min} prev={weeklyTrend[6].min} fmt={fmtDur} />
              <DeltaChip label="Completed" value={weeklyTrend[7].done} prev={weeklyTrend[6].done} fmt={(n) => `${n}`} />
              <span className="chip !py-1 text-[11px]" style={{ color: "var(--mut)" }}>
                {weeklyTrend[7].active}/7 active days this week
              </span>
            </div>
            {/* Weekly trend chart with fixed baseline */}
            <div className="mt-4 flex h-[92px] w-full items-end gap-1.5 sm:gap-2 border-b border-[var(--line)] pb-0.5">
              {weeklyTrend.map((wk, i) => {
                const isCur = i === weeklyTrend.length - 1;
                const max = Math.max(1, ...weeklyTrend.map((x) => x.min));
                return (
                  <div
                    key={wk.ws}
                    className="group relative flex h-full flex-1 items-end justify-center cursor-default"
                    title={`${fmtDayShort(wk.ws)} week — ${fmtDur(wk.min)} focused · ${wk.done} completed · ${wk.active} active day(s)`}
                  >
                    <div
                      className="w-full max-w-[28px] rounded-t-md transition-all duration-300 group-hover:brightness-125"
                      style={{
                        height: wk.min > 0 ? `${Math.max(8, (wk.min / max) * 100)}%` : "3px",
                        background: isCur
                          ? "var(--accent)"
                          : wk.min > 0
                          ? "color-mix(in srgb, var(--accent) 45%, var(--panel2))"
                          : "var(--panel2)",
                        boxShadow: isCur && wk.min > 0 ? "0 0 10px -2px var(--accent)" : undefined,
                        opacity: wk.min > 0 || isCur ? 1 : 0.6,
                        WebkitPrintColorAdjust: "exact",
                        printColorAdjust: "exact",
                      }}
                    />
                  </div>
                );
              })}
            </div>

            {/* Uniform date labels beneath baseline */}
            <div className="mt-1.5 flex items-start justify-between gap-1.5 sm:gap-2 w-full select-none">
              {weeklyTrend.map((wk, i) => {
                const isCur = i === weeklyTrend.length - 1;
                const d = parseIso(wk.ws);
                return (
                  <div key={wk.ws} className="flex flex-1 flex-col items-center justify-start text-center">
                    <span className="text-[9px] font-bold uppercase tracking-wider" style={{ color: isCur ? "var(--accent)" : "var(--mut)" }}>
                      {MONTHS[d.getMonth()].slice(0, 3)}
                    </span>
                    <span className="text-[9.5px] font-extrabold tnum -mt-0.5" style={{ color: isCur ? "var(--accent)" : "var(--text)" }}>
                      {d.getDate()}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="mt-2 text-[10.5px] font-semibold" style={{ color: "var(--mut)" }}>
              Focused minutes per week · last 8 weeks · the highlighted bar is the current week · hover for detail
            </div>
          </div>
        ), true)}

        {/* Time of day rhythm (full 2-col span for 24-hour fidelity) */}
        {w.timeOfDay && widgetCard(
          "Time-of-day rhythm",
          "minutes per hour",
          <TimeOfDayChart hourBuckets={hourBuckets} peakHour={peakHour} maxHour={maxHour} />,
          true
        )}

        {w.weekdays && widgetCard("Weekday rhythm", "minutes per weekday", (
          <div className="flex flex-col">
            {WEEKDAYS_SHORT.map((d, i) => (
              <BarRow key={d} label={d} value={byWeekday[i]} max={Math.max(1, ...byWeekday)} color="var(--accent)" right={fmtDur(byWeekday[i])} />
            ))}
          </div>
        ))}

        {/* Breakdown Pair: Projects (1-col) + Tags (1-col) */}
        {w.projects && widgetCard("Projects", "tracked in range — click to filter tasks", (
          byProject.length === 0 ? <div className="py-6 text-center text-[12.5px]" style={{ color: "var(--mut)" }}>No tracked time in range.</div> : (
            <div className="flex max-h-[300px] flex-col overflow-y-auto pr-1">
              {byProject.map(([pid, min]) => {
                if (pid === "unassigned") {
                  return <BarRow key="unassigned" label={<>⚡ Quick Focus (No Task)</>} value={min} max={byProject[0][1]} color="var(--accent)" right={`${fmtDur(min)} · ${Math.round((min / Math.max(1, totalMin)) * 100)}%`} />;
                }
                const p = state.projects.find((x) => x.id === pid);
                return (
                  <BarRow
                    key={pid}
                    label={<>{p?.emoji} {p?.name ?? "Deleted project"}</>}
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
        ))}

        {w.tags && widgetCard("Tags", "tracked via task tags — click to filter tasks", (
          byTag.length === 0 ? <div className="py-6 text-center text-[12.5px]" style={{ color: "var(--mut)" }}>No tags on tracked tasks in range.</div> : (
            <div className="flex max-h-[300px] flex-col overflow-y-auto pr-1">
              {byTag.map(([tag, min]) => (
                <BarRow
                  key={tag}
                  label={<><span className="h-[8px] w-[8px] rounded-full" style={{ background: state.tagColors[tag] ?? "var(--accent)" }} /> {tag}</>}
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
        ))}

        {/* Progress Pair: Estimate vs actual (1-col) + Habit streaks (1-col) */}
        {w.estimates && widgetCard("Estimate vs actual", "completed tasks in range", (
          estVsActual.planned === 0 ? (
            <div className="py-6 text-center text-[12.5px]" style={{ color: "var(--mut)" }}>No completed tasks with estimates in this range.</div>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="rounded-xl border p-3" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
                <div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: "var(--mut)" }}>Planned — sum of task estimates</div>
                <div className="font-mono text-[20px] font-bold tnum">{fmtDur(estVsActual.planned)}</div>
              </div>
              <div className="rounded-xl border p-3" style={{ borderColor: "color-mix(in srgb, var(--accent) 50%, var(--line))", background: "var(--accent-soft)" }}>
                <div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: "var(--accent)" }}>Tracked — actual time on those tasks</div>
                <div className="font-mono text-[20px] font-bold tnum" style={{ color: "var(--accent)" }}>{fmtDur(estVsActual.actual)}</div>
              </div>
              <div className="chip self-start" style={{ color: estVsActual.actual > estVsActual.planned ? "var(--warn)" : "var(--ok)" }}>
                {estVsActual.actual > estVsActual.planned
                  ? `▲ ${Math.round(((estVsActual.actual - estVsActual.planned) / estVsActual.planned) * 100)}% over estimate`
                  : `▼ ${Math.round(((estVsActual.planned - estVsActual.actual) / estVsActual.planned) * 100)}% under estimate`}
              </div>
            </div>
          )
        ))}

        {w.streaks && widgetCard("Habit streaks", "full stats", (
          state.habits.length === 0 ? <div className="py-6 text-center text-[12.5px]" style={{ color: "var(--mut)" }}>No habits yet.</div> : (
            <div className="flex max-h-[300px] flex-col gap-1.5 overflow-y-auto pr-1">
              {state.habits.map((h) => {
                const st = streakStats(h.completions);
                return (
                  <div key={h.id} className="rounded-xl border px-3 py-2" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
                    <div className="flex items-center gap-2 text-[12.5px] font-bold">
                      <span>{h.emoji}</span><span className="truncate">{h.name}</span>
                      <span className="ml-auto chip !py-0 text-[10px]" style={{ color: "var(--accent)" }}>{st.current}-day streak</span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[10.5px] font-semibold" style={{ color: "var(--mut)" }}>
                      <span>longest <b style={{ color: "var(--text)" }}>{st.longest}d</b></span>
                      <span>shortest <b style={{ color: "var(--text)" }}>{st.shortest}d</b></span>
                      <span>longest skip <b style={{ color: "var(--text)" }}>{st.longestGap}d</b></span>
                      <span>total <b style={{ color: "var(--text)" }}>{st.total}</b></span>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ))}

        {/* Detailed Calibration: 2-col full width */}
        {w.estimateTasks && widgetCard("Estimate calibration", "over / under by dimension", (
          calibration.length === 0 ? (
            <div className="py-6 text-center text-[12.5px]" style={{ color: "var(--mut)" }}>No estimated tasks with tracked time in this range.</div>
          ) : isPrinting && activePrintScope === "summary" ? (
            <div className="p-4 rounded-xl border border-[var(--line)] bg-[var(--panel2)] text-xs text-[var(--mut)] text-center">
              <b>Executive Summary Mode</b>: Detailed per-task rows omitted for a concise, instant export. Total planned: <b className="text-[var(--text)]">{fmtDur(estVsActual.planned)}</b> · Tracked: <b className="text-[var(--text)]">{fmtDur(estVsActual.actual)}</b>.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2 no-print">
                <Seg
                  options={[{ value: "task", label: "Tasks" }, { value: "project", label: "Projects" }, { value: "tag", label: "Tags" }]}
                  value={calibDim} onChange={setCalibDim} size="sm"
                />
                <span className="chip !py-0 text-[10.5px]" style={{ color: "var(--danger)" }}>{calibSummary.over} over</span>
                <span className="chip !py-0 text-[10.5px]" style={{ color: "var(--ok)" }}>{calibSummary.under} under</span>
                <span className="chip !py-0 text-[10.5px]" style={{ color: "var(--mut)" }}>{calibSummary.accurate} on target</span>
              </div>
              <div className="flex max-h-[360px] print:max-h-none flex-col gap-2 overflow-y-auto print:overflow-visible pr-1">
                {displayedCalibration.map((r) => {
                  const max = Math.max(r.planned, r.actual, 1);
                  const col = r.status === "over" ? "#dc2626" : r.status === "under" ? "#16a34a" : "var(--accent)";
                  return (
                    <div key={r.key} className="rounded-xl border px-3 py-2.5 transition-all hover:-translate-y-px hover:border-[var(--accent)] print:border-slate-300 print:bg-white"
                      style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
                      <div className="flex items-center gap-2 text-[12.5px] font-bold">
                        {r.emoji && <span>{r.emoji}</span>}
                        {r.color && calibDim !== "task" && <span className="h-[9px] w-[9px] shrink-0 rounded-full" style={{ background: r.color }} />}
                        <span className="min-w-0 flex-1 truncate">{r.name}</span>
                        <span className="chip shrink-0 !py-0 text-[10px]" style={{ color: col, borderColor: `color-mix(in srgb, ${col} 55%, transparent)` }}>
                          {r.status === "over" ? `▲ ${r.pct}% over` : r.status === "under" ? `▼ ${Math.abs(r.pct)}% under` : "● on target"}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-col gap-1.5">
                        <div className="flex items-center gap-2">
                          <span className="w-[56px] shrink-0 text-[9.5px] font-bold uppercase tracking-wide" style={{ color: "var(--mut)" }}>Planned</span>
                          <div
                            className="h-[8px] flex-1 overflow-hidden rounded-full border border-[var(--line)] print:border-slate-300"
                            style={{ background: "var(--panel2)", WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}
                          >
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.max(2, (r.planned / max) * 100)}%`,
                                background: "#94a3b8",
                                WebkitPrintColorAdjust: "exact",
                                printColorAdjust: "exact",
                              }}
                            />
                          </div>
                          <span className="tnum w-[56px] shrink-0 text-right font-mono text-[10.5px] font-bold" style={{ color: "var(--mut)" }}>{fmtDur(r.planned)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-[56px] shrink-0 text-[9.5px] font-bold uppercase tracking-wide" style={{ color: "var(--accent)" }}>Actual</span>
                          <div
                            className="h-[8px] flex-1 overflow-hidden rounded-full border border-[var(--line)] print:border-slate-300"
                            style={{ background: "var(--panel2)", WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}
                          >
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{
                                width: `${Math.max(2, (r.actual / max) * 100)}%`,
                                background: col,
                                WebkitPrintColorAdjust: "exact",
                                printColorAdjust: "exact",
                              }}
                            />
                          </div>
                          <span className="tnum w-[56px] shrink-0 text-right font-mono text-[10.5px] font-bold">{fmtDur(r.actual)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="text-[10.5px] font-semibold" style={{ color: "var(--mut)" }}>
                ±10% counts as on target · sorted by biggest miss · Planned = your estimates, Actual = tracked time.
              </div>
            </div>
          )
        ), true)}

        {/* Daily Pair: Energy & mood (1-col) + Top tags (1-col) */}
        {w.energy && widgetCard("Energy & mood", "daily check-ins", (
          <div className="flex max-h-[300px] print:max-h-none flex-col gap-1.5 overflow-y-auto print:overflow-visible pr-1">
            {energies.length === 0 && (
              <div className="py-6 text-center text-[12.5px]" style={{ color: "var(--mut)" }}>No check-ins in range — log one from the dashboard.</div>
            )}
            {[...energies].reverse().map(({ iso, log }) => (
              <div key={iso} className="rounded-lg px-2.5 py-1.5 print:border print:border-slate-200" style={{ background: "var(--bg)" }}>
                <div className="flex items-center gap-2.5">
                  <span className="w-[76px] shrink-0 text-[10.5px] font-bold tnum" style={{ color: "var(--mut)" }}>{fmtDayShort(iso)}</span>
                  <div
                    className="h-[8px] flex-1 overflow-hidden rounded-full border border-[var(--line)] print:border-slate-300"
                    style={{ background: "var(--panel2)", WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}
                  >
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(4, (log!.energy ?? 0) * 20)}%`,
                        background:
                          (log!.energy ?? 0) >= 4
                            ? "#16a34a"
                            : (log!.energy ?? 0) >= 3
                            ? "#d97706"
                            : "#dc2626",
                        WebkitPrintColorAdjust: "exact",
                        printColorAdjust: "exact",
                      }}
                    />
                  </div>
                  <span className="w-[30px] shrink-0 text-right font-mono text-[11px] font-bold tnum">{log!.energy != null ? `${log!.energy}/5` : "—"}</span>
                  <span className="w-[20px] shrink-0 text-center text-[13px]">{log!.moodEmoji ?? ""}</span>
                </div>
                {log!.mood && <div className="mt-1 pl-[88px] text-[11.5px] leading-snug" style={{ color: "var(--mut)" }}>{log!.mood}</div>}
              </div>
            ))}
          </div>
        ))}

        {w.topTags && widgetCard("Top tags", "share of tracked time", (
          byTag.length === 0 ? <div className="py-6 text-center text-[12.5px]" style={{ color: "var(--mut)" }}>No tag data in range.</div> : (
            <div className="flex flex-wrap gap-1.5">
              {byTag.slice(0, 10).map(([tag, min]) => (
                <span key={tag} className="chip" style={{ borderColor: `color-mix(in srgb, ${state.tagColors[tag] ?? "var(--accent)"} 55%, var(--line))` }}>
                  <span className="h-[8px] w-[8px] rounded-full" style={{ background: state.tagColors[tag] ?? "var(--accent)" }} />
                  {tag} <b style={{ color: "var(--accent)" }}>{fmtDur(min)}</b>
                </span>
              ))}
            </div>
          )
        ))}

        {/* Pause Analytics & Focus Chronological Timeline Branch Inspector */}
        {widgetCard(
          "Focus session pause analytics & branch timelines",
          "chronological audit with pause intervals & efficiency",
          (
            <div className="flex flex-col gap-4">
              {/* Top Stats Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="p-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] flex flex-col gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--mut)]">Avg Pause Duration</span>
                  <span className="font-mono text-base font-bold text-[var(--accent)]">
                    {pauseStats.avgPauseSec >= 60
                      ? `${Math.floor(pauseStats.avgPauseSec / 60)}m ${pauseStats.avgPauseSec % 60}s`
                      : `${pauseStats.avgPauseSec}s`}
                  </span>
                  <span className="text-[9.5px] text-[var(--mut)]">{pauseStats.totalPausesCount} total pauses in range</span>
                </div>

                <div className="p-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] flex flex-col gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--mut)]">Focus Efficiency</span>
                  <span className="font-mono text-base font-bold text-[var(--ok)]">
                    {pauseStats.focusIntegrityPct}%
                  </span>
                  <span className="text-[9.5px] text-[var(--mut)]">Active vs paused ratio</span>
                </div>

                <div className="p-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] flex flex-col gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--mut)]">Shortest Pause</span>
                  <span className="font-mono text-base font-bold text-[var(--text)]">
                    {pauseStats.shortestPauseSec >= 60
                      ? `${Math.floor(pauseStats.shortestPauseSec / 60)}m ${pauseStats.shortestPauseSec % 60}s`
                      : `${pauseStats.shortestPauseSec}s`}
                  </span>
                  <span className="text-[9.5px] text-[var(--mut)]">Quickest recovery</span>
                </div>

                <div className="p-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] flex flex-col gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--mut)]">Zero-Pause Sessions</span>
                  <span className="font-mono text-base font-bold text-[var(--ok)]">
                    {pauseStats.zeroPauseSessions} / {workSessions.length}
                  </span>
                  <span className="text-[9.5px] text-[var(--mut)]">Continuous flow state</span>
                </div>
              </div>

              {/* Itemized Chronological Session List with Branches */}
              <div className="flex flex-col gap-2">
                <div className="text-[11px] font-bold text-[var(--mut)] uppercase tracking-wider">
                  Session Chronological Audit ({workSessions.length} logged)
                </div>
                {workSessions.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[var(--mut)]">No focus sessions logged in this range.</div>
                ) : (
                  <div className="flex flex-col gap-2 max-h-[380px] overflow-y-auto pr-1">
                    {[...workSessions].reverse().map((s) => {
                      const t = state.tasks.find((x) => x.id === s.taskId);
                      const p = t ? state.projects.find((pr) => pr.id === t.projectId) : null;
                      return (
                        <div
                          key={s.id}
                          className="flex flex-col gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-2.5 transition-all"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="h-2 w-2 rounded-full shrink-0" style={{ background: p?.color ?? "var(--accent)" }} />
                              <span className="font-bold text-xs truncate text-[var(--text)]">{t?.title ?? "Untitled focus session"}</span>
                              {p && (
                                <span className="chip !py-0 !text-[9.5px] font-semibold shrink-0" style={{ color: p.color, borderColor: `${p.color}40` }}>
                                  #{p.name}
                                </span>
                              )}
                            </div>
                            <span className="font-mono text-xs font-bold text-[var(--accent)] shrink-0">
                              {fmtDur(sessionMinutes(s))}
                            </span>
                          </div>

                          <div className="border-t border-[var(--line)]/50 pt-1.5">
                            <SessionTimelineBranch session={s} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ),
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
          <p style={{ color: "var(--mut)" }} className="leading-relaxed">
            Choose what to include in your PDF report. Omitting detailed itemized rows prevents browser freezing and produces a clean, executive summary.
          </p>

          <div className="flex flex-col gap-2">
            {[
              {
                id: "top5",
                title: "🎯 Summary + Key Tasks (Recommended, 0 Lag)",
                desc: "High-level summary, rhythm charts, streaks, and top tags, plus top 5 estimate vs actual tasks with their complete progress bars.",
              },
              {
                id: "all",
                title: `📜 Full Detailed (${calibration.length} items)`,
                desc: "Includes all estimated items in this date range with their complete progress bars.",
              },
              {
                id: "custom",
                title: "📋 Custom Task Selection",
                desc: "Choose specific tasks or projects to include in the breakdown with their progress bars.",
              },
              {
                id: "summary",
                title: "⚡ Overview Only (No Task Table)",
                desc: "Summary totals, category breakdowns, streaks, and tags. Omits detailed per-task rows for maximum brevity.",
              },
            ].map((opt) => {
              const selected = pdfScope === opt.id;
              return (
                <div
                  key={opt.id}
                  onClick={() => setPdfScope(opt.id as any)}
                  className="cursor-pointer rounded-2xl border p-3 transition-all"
                  style={{
                    borderColor: selected ? "var(--accent)" : "var(--line)",
                    background: selected ? "color-mix(in srgb, var(--accent) 8%, var(--panel2))" : "var(--panel2)",
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm" style={{ color: selected ? "var(--accent)" : "var(--text)" }}>
                      {opt.title}
                    </span>
                    <span
                      className="h-4 w-4 rounded-full border flex items-center justify-center text-[10px]"
                      style={{
                        borderColor: selected ? "var(--accent)" : "var(--line)",
                        background: selected ? "var(--accent)" : "transparent",
                        color: "#fff",
                      }}
                    >
                      {selected && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px]" style={{ color: "var(--mut)" }}>
                    {opt.desc}
                  </p>
                </div>
              );
            })}
          </div>

          {pdfScope === "custom" && (
            <div className="flex flex-col gap-2 rounded-2xl border p-3" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--mut)]" />
                  <input
                    type="text"
                    value={taskSearchQuery}
                    onChange={(e) => setTaskSearchQuery(e.target.value)}
                    placeholder="Search tasks..."
                    className="w-full rounded-xl border py-1.5 pl-8 pr-3 text-xs outline-none focus:border-[var(--accent)]"
                    style={{ borderColor: "var(--line)", background: "var(--panel)" }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTaskKeys(new Set(calibration.map((c) => c.key)))}
                  className="rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition hover:border-[var(--accent)]"
                  style={{ borderColor: "var(--line)", color: "var(--mut)" }}
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedTaskKeys(new Set())}
                  className="rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition hover:border-[var(--accent)]"
                  style={{ borderColor: "var(--line)", color: "var(--mut)" }}
                >
                  Clear
                </button>
              </div>

              <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
                {calibration
                  .filter((c) => !taskSearchQuery || c.name.toLowerCase().includes(taskSearchQuery.toLowerCase()))
                  .map((c) => {
                    const isChecked = selectedTaskKeys.has(c.key);
                    return (
                      <label
                        key={c.key}
                        className="flex cursor-pointer items-center justify-between rounded-xl px-2 py-1.5 hover:bg-[var(--panel2)] transition"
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
                          <span className="truncate text-xs">{c.emoji ? `${c.emoji} ` : ""}{c.name}</span>
                        </div>
                        <span className="shrink-0 text-[10.5px] font-mono text-[var(--mut)]">
                          {fmtDur(c.actual)} / {fmtDur(c.planned)}
                        </span>
                      </label>
                    );
                  })}
              </div>
              <div className="text-[10px] text-[var(--mut)] text-right">
                {selectedTaskKeys.size} of {calibration.length} items selected
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t" style={{ borderColor: "var(--line)" }}>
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
                  setTimeout(() => {
                    setIsPrinting(false);
                  }, 1000);
                }, 150);
              }}
            >
              <Printer className="h-4 w-4 mr-1.5" />
              Generate PDF
            </Btn>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function DeltaChip({ label, value, prev, fmt }: { label: string; value: number; prev: number; fmt: (n: number) => string }) {
  const pct = prev > 0 ? Math.round(((value - prev) / prev) * 100) : value > 0 ? 100 : 0;
  const flat = value === prev;
  const up = pct >= 0;
  return (
    <span
      className="chip !py-1 text-[11px]"
      style={{
        color: flat ? "var(--mut)" : up ? "var(--ok)" : "var(--danger)",
        borderColor: flat ? "var(--line)" : up ? "color-mix(in srgb, var(--ok) 45%, var(--line))" : "color-mix(in srgb, var(--danger) 45%, var(--line))",
      }}
      title={`Last week: ${fmt(prev)}`}
    >
      {flat ? "＝" : up ? "▲" : "▼"} {label} · now {fmt(value)} · {flat ? "level with last week" : `${Math.abs(pct)}% vs last week`}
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

  const fmtHRange = (h: number) => {
    const start = `${String(h).padStart(2, "0")}:00`;
    const end = `${String((h + 1) % 24).padStart(2, "0")}:00`;
    return `${start} – ${end} (${fmtH12(h)})`;
  };

  if (!hasData) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-center">
        <Clock size={28} className="text-[var(--mut)] mb-2 opacity-50" />
        <div className="text-[13px] font-bold" style={{ color: "var(--text)" }}>
          No focus activity in this time range
        </div>
        <div className="text-[11.5px] font-medium mt-0.5 max-w-sm" style={{ color: "var(--mut)" }}>
          Sessions you track will appear across the 24-hour day to highlight your natural energy peaks and rhythm.
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5 w-full select-none">
      {/* Dynamic Header Badge Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          {hoveredH !== null ? (
            <span className="chip !py-0.5 !px-2 text-[11px] font-bold" style={{ color: "var(--accent)" }}>
              {fmtHRange(hoveredH)}: <b>{fmtDur(hourBuckets[hoveredH])}</b>
            </span>
          ) : (
            <span className="chip !py-0.5 !px-2 text-[11px] font-bold" style={{ color: "var(--accent)" }}>
              Peak focus: <b>{fmtH12(peakHour)}</b> ({fmtDur(hourBuckets[peakHour])})
            </span>
          )}
          <span className="text-[11px] font-semibold text-[var(--mut)]">
            {activeHours} of 24 hours active
          </span>
        </div>
        <div className="text-[10.5px] font-semibold text-[var(--mut)]">
          Hover or tap a bar to inspect
        </div>
      </div>

      {/* 24-Hour Bar Stage */}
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
              className="group relative flex h-full flex-1 items-end justify-center cursor-pointer"
              title={`${fmtHRange(h)} — ${fmtDur(v)}`}
            >
              {/* Floating Tooltip on hover */}
              {isHovered && (
                <div
                  className="pointer-events-none absolute -top-8 z-30 flex whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10px] font-bold shadow-lg ring-1"
                  style={{
                    background: "var(--panel)",
                    color: "var(--text)",
                    borderColor: "var(--line)",
                  }}
                >
                  {fmtDur(v)}
                </div>
              )}

              {/* Peak Crown Dot */}
              {isPeak && (
                <div
                  className="absolute -top-2 h-1.5 w-1.5 rounded-full ring-2 ring-[var(--accent)]"
                  style={{ background: "var(--accent)" }}
                  title="Peak productive hour"
                />
              )}

              {/* The Visual Bar */}
              <div
                className={cn(
                  "w-full rounded-t-[3px] sm:rounded-t-[4px] transition-all duration-200",
                  isHovered && "brightness-125 scale-y-[1.02] origin-bottom"
                )}
                style={{
                  height: `${heightPct}%`,
                  background:
                    v > 0
                      ? isPeak
                        ? "var(--accent)"
                        : isHovered
                        ? "color-mix(in srgb, var(--accent) 80%, var(--panel2))"
                        : "color-mix(in srgb, var(--accent) 55%, var(--panel2))"
                      : "var(--panel2)",
                  boxShadow: isPeak ? "0 0 10px -2px var(--accent)" : undefined,
                  opacity: v > 0 ? 1 : 0.45,
                  WebkitPrintColorAdjust: "exact",
                  printColorAdjust: "exact",
                }}
              />
            </div>
          );
        })}
      </div>

      {/* Synchronized 24-Column X-Axis Labels */}
      <div className="flex w-full items-start gap-[2px] sm:gap-1.5 text-[9.5px] font-bold text-[var(--mut)]">
        {hourBuckets.map((_, h) => {
          const showLabel = h === 0 || h === 4 || h === 8 || h === 12 || h === 16 || h === 20 || h === 23;
          const labelText =
            h === 0
              ? "12a"
              : h === 12
              ? "12p"
              : h % 12 === 0
              ? "12"
              : `${h % 12}${h >= 12 ? "p" : "a"}`;

          return (
            <div
              key={h}
              className={cn(
                "flex-1 text-center transition-colors truncate",
                hoveredH === h && "text-[var(--accent)] font-extrabold"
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

