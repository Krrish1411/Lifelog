import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Flame, Lightbulb, Printer, Settings2, Target } from "lucide-react";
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
import { BarRow, cn } from "../components/ui";
import {
  ActionButton,
  EmptyState,
  PageHeader,
  PillTabs,
  Surface,
} from "../ui/primitives";
import { RollingNumber, SlidingPillTabs } from "../ui/MotionPrimitives";
import {
  FocusVsPlannedComboSvg,
  MoodFocusCorrelationSvg,
  PillarDonutSvg,
} from "../components/charts/ExecutiveSvgCharts";
import {
  DeltaChip,
  GlowingAreaChart,
  HabitHeatmap28,
  LifeBalanceCard,
  PauseAuditPanel,
  TimeOfDayChart,
} from "../components/reports/ReportsWidgets";
import { ReportsPdfModal, type PrintScope } from "../components/reports/ReportsPdfModal";

type Preset = "last7" | "last30" | "last90" | "month" | "all" | "custom";
type ReportTab = "overview" | "focus" | "habits";

export function ReportsView() {
  const { state, setView, setPendingProjectFilterId, setPendingTagFilter } = useApp();
  const minuteTick = useMinuteTick();
  const today = todayIso();
  const [preset, setPreset] = useState<Preset>("last30");
  const [from, setFrom] = useState(() => addDaysIso(todayIso(), -29));
  const [to, setTo] = useState(() => todayIso());
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [pdfScope, setPdfScope] = useState<PrintScope>("top5");
  const [selectedTaskKeys, setSelectedTaskKeys] = useState<Set<string>>(new Set());
  const [taskSearchQuery, setTaskSearchQuery] = useState("");
  const [isPrinting, setIsPrinting] = useState(false);
  const [activePrintScope, setActivePrintScope] = useState<PrintScope>("top5");
  const [calibDim, setCalibDim] = useState<"task" | "project" | "tag">("task");
  const [reportTab, setReportTab] = useState<ReportTab>("overview");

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

  const hourBuckets = useMemo(() => {
    const b = Array(24).fill(0) as number[];
    for (const s of workSessions) {
      for (const { start, end } of getSessionActiveIntervals(s)) {
        let curr = start;
        while (curr < end) {
          const d = new Date(curr);
          d.setMinutes(60, 0, 0);
          const sliceEnd = Math.min(end, d.getTime());
          b[new Date(curr).getHours()] += Math.max(0, (sliceEnd - curr) / 60000);
          curr = sliceEnd;
        }
      }
    }
    return b.map((v) => Math.round(v));
  }, [workSessions, minuteTick]);
  const peakHour = hourBuckets.indexOf(Math.max(...hourBuckets));
  const maxHour = Math.max(1, ...hourBuckets);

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

  const lifeTasks = useMemo(() => {
    if (state.settings.showLifeLogProject === false) return [];
    return state.tasks.filter((t) => {
      if (t.projectId !== LIFE_LOG_PROJECT_ID) return false;
      if (t.due && t.due >= from && t.due <= to) return true;
      if (t.done && t.doneAt) {
        const d = isoDate(new Date(t.doneAt));
        if (d >= from && d <= to) return true;
      }
      if (t.completions.some((c) => isoDate(new Date(c.at)) >= from && isoDate(new Date(c.at)) <= to)) return true;
      if (lifeSessions.some((s) => s.taskId === t.id)) return true;
      const cd = isoDate(new Date(t.createdAt));
      return !t.due && !t.doneAt && cd >= from && cd <= to;
    });
  }, [state.tasks, from, to, state.settings.showLifeLogProject, lifeSessions]);

  const lifeMin = useMemo(
    () =>
      lifeTasks.reduce((acc, t) => {
        const taskSessionMin = lifeSessions
          .filter((s) => s.taskId === t.id)
          .reduce((a, s) => a + sessionMinutes(s), 0);
        return acc + (taskSessionMin > 0 ? taskSessionMin : t.durationMin || t.estimateMin || 0);
      }, 0),
    [lifeTasks, lifeSessions]
  );

  const totalAllMin = totalMin + lifeMin;
  const workPct = totalAllMin > 0 ? Math.round((totalMin / totalAllMin) * 100) : 50;
  const lifePct = 100 - workPct;

  const lifeCategoryBreakdown = useMemo(() => {
    const map = new Map<string, { label: string; emoji: string; min: number }>();
    for (const cat of LIFE_LOG_CATEGORIES) map.set(cat.tag, { label: cat.label, emoji: cat.emoji, min: 0 });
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
    const add = (key: string, name: string, emoji: string | undefined, color: string | undefined, planned: number, actual: number) => {
      const r = rows.get(key) ?? { key, name, emoji, color, planned: 0, actual: 0 };
      r.planned += planned;
      r.actual += actual;
      rows.set(key, r);
    };
    const trackedFor = (tid: string) => workSessions.filter((s) => s.taskId === tid).reduce((a, s) => a + sessionMinutes(s), 0);
    for (const t of state.tasks) {
      if (t.projectId === LIFE_LOG_PROJECT_ID || !inRange.has(t.id) || t.estimateMin <= 0) continue;
      const actual = trackedFor(t.id);
      if (calibDim === "task") add(t.id, t.title, t.emoji ?? undefined, undefined, t.estimateMin, actual);
      else if (calibDim === "project") {
        const p = state.projects.find((x) => x.id === t.projectId);
        add(t.projectId, p?.name ?? "Deleted project", p?.emoji, p?.color, t.estimateMin, actual);
      } else {
        for (const tag of t.tags.length ? t.tags : ["untagged"]) {
          add(`tag:${tag}`, tag, undefined, state.tagColors[tag] ?? "var(--accent)", t.estimateMin, actual);
        }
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
      } else run = 1;
    }
    return bestRun;
  }, [state.sessions, state.tasks]);

  const pauseStats = useMemo(() => {
    let totalPauseMs = 0;
    const allPauseLengthsMs: number[] = [];
    workSessions.forEach((s) => {
      s.pauses.forEach((p) => {
        const resume = p.resumeAt ?? (s.endedAt ?? Date.now());
        const dur = Math.max(0, resume - p.at);
        totalPauseMs += dur;
        allPauseLengthsMs.push(dur);
      });
    });
    const avgPauseSec = allPauseLengthsMs.length > 0 ? Math.round(totalPauseMs / allPauseLengthsMs.length / 1000) : 0;
    const shortestPauseSec = allPauseLengthsMs.length > 0 ? Math.round(Math.min(...allPauseLengthsMs) / 1000) : 0;
    const zeroPauseSessions = workSessions.filter((s) => s.pauses.length === 0).length;
    const totalPauseMin = Math.round(totalPauseMs / 60000);
    const focusIntegrityPct = totalMin > 0 ? Math.min(100, Math.round((totalMin / (totalMin + totalPauseMin)) * 100)) : 100;
    return { avgPauseSec, shortestPauseSec, zeroPauseSessions, focusIntegrityPct };
  }, [workSessions, totalMin]);

  const byWeekday = useMemo(() => {
    const b = Array(7).fill(0) as number[];
    for (const s of workSessions) b[(new Date(s.startedAt).getDay() + 6) % 7] += sessionMinutes(s);
    return b;
  }, [workSessions]);

  const habitHeatmapDays = useMemo(() => {
    const activeHabits = state.habits.filter((h) => !h.archived);
    const max = activeHabits.length;
    const windowDays = listDates(addDaysIso(today, -27), today);
    return windowDays.map((iso) => ({
      iso,
      max,
      count: activeHabits.filter((h) => h.completions.includes(iso)).length,
    }));
  }, [state.habits, today]);

  const energies = days.map((iso) => ({ iso, log: state.dayLogs[iso] })).filter((x) => x.log);

  const focusVsPlannedData = useMemo(() => {
    return weeklyTrend.map((wk) => {
      const we = addDaysIso(wk.ws, 6);
      let planned = 0;
      for (const t of state.tasks) {
        if (t.projectId === LIFE_LOG_PROJECT_ID) continue;
        if (t.due && t.due >= wk.ws && t.due <= we) {
          planned += t.durationMin || t.estimateMin || 0;
        }
      }
      const d = parseIso(wk.ws);
      return {
        label: `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}`,
        planned,
        actual: wk.min,
      };
    });
  }, [weeklyTrend, state.tasks]);

  const pillarDonutSlices = useMemo(() => {
    const palette = ["var(--accent)", "var(--ok)", "var(--info)", "var(--warn)", "var(--mut)"];
    if (byProject.length > 0) {
      return byProject.slice(0, 5).map(([pid, min], idx) => {
        const p = state.projects.find((x) => x.id === pid);
        return {
          label: pid === "unassigned" ? "Quick Focus" : p?.name ?? "Other",
          value: min,
          color: p?.color || palette[idx % palette.length],
        };
      });
    }
    return [
      { label: "Deep Focus", value: totalMin, color: "var(--accent)" },
      { label: "Life & Routines", value: lifeMin, color: "var(--ok)" },
    ];
  }, [byProject, state.projects, totalMin, lifeMin]);

  const moodFocusPoints = useMemo(() => {
    const focusMap = new Map<string, number>();
    for (const s of workSessions) {
      const d = isoDate(new Date(s.startedAt));
      focusMap.set(d, (focusMap.get(d) ?? 0) + sessionMinutes(s));
    }
    return energies
      .filter((e) => e.log?.energy != null)
      .map((e) => ({
        date: fmtDayShort(e.iso),
        energy: e.log!.energy!,
        focusMin: focusMap.get(e.iso) ?? 0,
      }));
  }, [energies, workSessions]);

  const weekOverWeekFocusDelta = weeklyTrend[7].min - weeklyTrend[6].min;
  const weekOverWeekDoneDelta = weeklyTrend[7].done - weeklyTrend[6].done;

  const insights = useMemo(() => {
    const out: { icon: ReactNode; text: string }[] = [];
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

  const widgetCard = (title: string, sub: string, body: ReactNode, span = false) => (
    <Surface className={cn("w-full min-w-0 overflow-hidden", span && "lg:col-span-2")}>
      <div className="flex items-baseline justify-between min-w-0 gap-2 pb-3 border-b border-[var(--line)]">
        <h2 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--text)] truncate">{title}</h2>
        <span className="text-[10.5px] font-mono uppercase tracking-wider text-[var(--mut)] shrink-0">{sub}</span>
      </div>
      <div className="mt-3.5 min-w-0 w-full overflow-hidden">{body}</div>
    </Surface>
  );

  return (
    <div className="flex flex-col gap-5 w-full max-w-full min-w-0 overflow-x-hidden">
      <PageHeader
        eyebrow="Encrypted Analytics"
        title="Reports"
        subtitle="Local insights computed directly from your encrypted history."
        actions={
          <div className="flex items-center gap-2 no-print">
            <ActionButton variant="primary" size="sm" onClick={() => setExportModalOpen(true)}>
              <Printer size={13} strokeWidth={1.75} />
              <span>Export PDF</span>
            </ActionButton>
            <ActionButton variant="secondary" size="sm" onClick={() => setView("settings")}>
              <Settings2 size={13} strokeWidth={1.75} />
              <span>Widgets</span>
            </ActionButton>
          </div>
        }
      />

      <Surface padding="sm" className="flex flex-wrap items-center justify-between gap-3 w-full no-print">
        <PillTabs
          ariaLabel="Report time range"
          tabs={[
            { id: "last7" as const, label: "7 Days" },
            { id: "last30" as const, label: "30 Days" },
            { id: "last90" as const, label: "90 Days" },
            { id: "month" as const, label: "Month" },
            { id: "all" as const, label: "All Time" },
          ]}
          value={preset === "custom" ? "last30" : preset}
          onChange={(v) => applyPreset(v)}
        />
        <div className="flex items-center gap-2 text-[12px] font-mono tabular-nums text-[var(--mut)] shrink-0">
          <input
            type="date"
            aria-label="Start date"
            className="h-9 rounded-[8px] border border-[var(--line)] bg-[var(--bg)] px-2.5 text-[12px] font-mono text-[var(--text)] outline-none focus:border-[var(--accent)]"
            value={from}
            max={to}
            onChange={(e) => { setFrom(e.target.value); setPreset("custom"); }}
          />
          <span>→</span>
          <input
            type="date"
            aria-label="End date"
            className="h-9 rounded-[8px] border border-[var(--line)] bg-[var(--bg)] px-2.5 text-[12px] font-mono text-[var(--text)] outline-none focus:border-[var(--accent)]"
            value={to}
            min={from}
            onChange={(e) => { setTo(e.target.value); setPreset("custom"); }}
          />
        </div>
      </Surface>

      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <SlidingPillTabs<ReportTab>
          layoutId="reports-executive-tabs"
          value={reportTab}
          onChange={setReportTab}
          tabs={[
            { id: "overview", label: "Overview" },
            { id: "focus", label: "Focus & Time" },
            { id: "habits", label: "Habits & Mood" },
          ]}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full min-w-0">
        {[
          {
            label: "Focus hours",
            value: fmtDur(totalMin),
            delta: `${weekOverWeekFocusDelta >= 0 ? "+" : ""}${fmtDur(Math.abs(weekOverWeekFocusDelta))} WoW`,
            deltaPositive: weekOverWeekFocusDelta >= 0,
            sub: `${new Set(workSessions.map((s) => isoDate(new Date(s.startedAt)))).size}/${days.length} active days`,
            accent: "var(--accent)",
          },
          {
            label: "Completion rate",
            value: `${completionStats.pct}%`,
            delta: `${weekOverWeekDoneDelta >= 0 ? "+" : ""}${weekOverWeekDoneDelta} done WoW`,
            deltaPositive: weekOverWeekDoneDelta >= 0,
            sub: `${completedIn.length} done · ${completionStats.totalScope} scoped`,
            accent: "var(--ok)",
          },
          {
            label: "Avg session & streak",
            value: quality ? fmtDur(quality.avg) : "0m",
            delta: `${bestFocusStreak}d best streak`,
            deltaPositive: bestFocusStreak > 0,
            sub: `${workSessions.length} sessions · ${quality?.pauses ?? 0} pauses`,
            accent: "var(--info)",
          },
        ].map((kpi) => (
          <Surface key={kpi.label} className="flex flex-col justify-between gap-1.5 min-w-0">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ background: kpi.accent }} />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--mut)] truncate">{kpi.label}</span>
              </div>
              <span
                className="shrink-0 rounded-[6px] border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums"
                style={{
                  borderColor: kpi.deltaPositive ? "color-mix(in oklab, var(--ok) 40%, transparent)" : "color-mix(in oklab, var(--warn) 40%, transparent)",
                  color: kpi.deltaPositive ? "var(--ok)" : "var(--warn)",
                  background: kpi.deltaPositive ? "color-mix(in oklab, var(--ok) 12%, transparent)" : "color-mix(in oklab, var(--warn) 12%, transparent)",
                }}
              >
                {kpi.delta}
              </span>
            </div>
            <div className="font-mono tabular-nums text-[26px] font-semibold leading-tight text-[var(--text)] truncate">
              <RollingNumber value={kpi.value} />
            </div>
            <span className="font-mono tabular-nums text-[11px] text-[var(--mut)] truncate">{kpi.sub}</span>
          </Surface>
        ))}
      </div>

      {reportTab === "overview" && state.settings.showLifeLogProject !== false && (
        <LifeBalanceCard
          totalMin={totalMin}
          lifeMin={lifeMin}
          workPct={workPct}
          lifePct={lifePct}
          lifeCategoryBreakdown={lifeCategoryBreakdown}
        />
      )}

      {reportTab === "overview" && (
        <div className="grid gap-4 lg:grid-cols-12 w-full min-w-0">
          <div className="lg:col-span-7 min-w-0">
            {widgetCard(
              "Focus vs Planned",
              "last 8 weeks",
              <FocusVsPlannedComboSvg data={focusVsPlannedData} height={196} />
            )}
          </div>
          <div className="lg:col-span-5 min-w-0">
            {widgetCard(
              "Time Allocation",
              "by project",
              <PillarDonutSvg
                slices={pillarDonutSlices}
                centerValue={fmtDur(totalMin)}
                centerLabel="Focus"
              />
            )}
          </div>
        </div>
      )}

      {!anyWidget && (
        <Surface className="w-full">
          <EmptyState
            icon={Settings2}
            title="All report widgets are hidden"
            description="Open Settings → Focus & Shortcuts → Report widgets to switch them back on."
            ctaLabel="Open Settings"
            onCta={() => setView("settings")}
          />
        </Surface>
      )}

      <div className="grid gap-4 lg:grid-cols-2 [grid-auto-flow:dense] w-full min-w-0">
        {reportTab === "overview" && w.projects &&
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
                      onClick={p ? () => { setPendingProjectFilterId(p.id); setView("tasks"); } : undefined}
                    />
                  );
                })}
              </div>
            )
          )}

        {reportTab === "overview" && w.tags &&
          widgetCard(
            "Tags",
            "click row to filter tasks",
            byTag.length === 0 ? (
              <div className="py-6 text-center text-[12.5px] text-[var(--mut)]">No tags on tracked tasks in range.</div>
            ) : (
              <div className="flex max-h-[300px] flex-col overflow-y-auto pr-1">
                {byTag.map(([tag, min]) => (
                  <BarRow
                    key={tag}
                    label={
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full shrink-0" style={{ background: state.tagColors[tag] ?? "var(--accent)" }} />
                        #{tag}
                      </span>
                    }
                    value={min}
                    max={byTag[0][1]}
                    color={state.tagColors[tag] ?? "var(--accent)"}
                    right={fmtDur(min)}
                    onClick={() => { setPendingTagFilter(tag); setView("tasks"); }}
                  />
                ))}
              </div>
            )
          )}

        {reportTab === "focus" && w.timeOfDay &&
          widgetCard("Time-of-day rhythm", "24-hour focus distribution", <TimeOfDayChart hourBuckets={hourBuckets} peakHour={peakHour} maxHour={maxHour} />, true)}

        {reportTab === "overview" && w.insights &&
          widgetCard(
            "Productivity insights",
            "computed locally",
            insights.length === 0 ? (
              <div className="py-4 text-center text-[12.5px] text-[var(--mut)]">Log focused sessions to unlock insights.</div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-2.5">
                {insights.map((i, idx) => (
                  <div key={idx} className="flex items-start gap-2.5 rounded-[10px] border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5">
                    <span className="mt-0.5 shrink-0 text-[var(--accent)]">{i.icon}</span>
                    <span className="text-[12.5px] font-medium leading-relaxed text-[var(--text)]">{i.text}</span>
                  </div>
                ))}
              </div>
            ),
            true
          )}

        {reportTab === "focus" && w.analytics &&
          widgetCard(
            "Weekly momentum",
            "last 8 weeks",
            <div>
              <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                <DeltaChip label="Focus" value={weeklyTrend[7].min} prev={weeklyTrend[6].min} fmt={fmtDur} />
                <DeltaChip label="Done" value={weeklyTrend[7].done} prev={weeklyTrend[6].done} fmt={(n) => `${n}`} />
                <span className="rounded-[8px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-0.5 text-[11px] text-[var(--mut)]">
                  {weeklyTrend[7].active}/7 active days
                </span>
              </div>
              <div className="mt-4">
                <GlowingAreaChart
                  data={weeklyTrend.map((wk) => {
                    const d = parseIso(wk.ws);
                    return {
                      label: `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}`,
                      value: wk.min,
                    };
                  })}
                  unit="min"
                  height={164}
                />
              </div>
            </div>,
            true
          )}

        {reportTab === "focus" && w.weekdays &&
          widgetCard(
            "Weekday rhythm",
            "minutes per day",
            <div className="flex flex-col">
              {WEEKDAYS_SHORT.map((d, i) => (
                <BarRow key={d} label={d} value={byWeekday[i]} max={Math.max(1, ...byWeekday)} color="var(--accent)" right={fmtDur(byWeekday[i])} />
              ))}
            </div>
          )}

        {reportTab === "habits" && w.streaks &&
          widgetCard(
            "Habit streaks",
            "current & longest",
            state.habits.length === 0 ? (
              <div className="py-6 text-center text-[12.5px] text-[var(--mut)]">No habits yet.</div>
            ) : (
              <div className="flex flex-col gap-3">
                <HabitHeatmap28 days={habitHeatmapDays} />
                <div className="flex max-h-[240px] flex-col gap-2 overflow-y-auto pr-1">
                  {state.habits.map((h) => {
                    const st = streakStats(h.completions);
                    return (
                      <div key={h.id} className="rounded-[10px] border border-[var(--line)] bg-[var(--bg)] px-3 py-2">
                        <div className="flex items-center justify-between gap-2 text-[13px] font-semibold">
                          <span className="truncate text-[var(--text)]">{h.name}</span>
                          <span className="font-mono tabular-nums text-[11.5px] text-[var(--ok)] shrink-0">{st.current}d streak</span>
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
              </div>
            )
          )}

        {reportTab === "focus" && w.estimates &&
          widgetCard(
            "Estimate vs actual",
            "completed tasks",
            estVsActual.planned === 0 ? (
              <div className="py-6 text-center text-[12.5px] text-[var(--mut)]">No completed tasks with estimates in range.</div>
            ) : (
              <div className="flex flex-col gap-2.5">
                <div className="rounded-[10px] border border-[var(--line)] bg-[var(--bg)] p-3">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--mut)]">Planned estimates</div>
                  <div className="font-mono tabular-nums text-[20px] font-semibold text-[var(--text)]">{fmtDur(estVsActual.planned)}</div>
                </div>
                <div className="rounded-[10px] border border-[var(--accent)] bg-[var(--accent-soft)] p-3">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--accent)]">Actual tracked</div>
                  <div className="font-mono tabular-nums text-[20px] font-semibold text-[var(--accent)]">{fmtDur(estVsActual.actual)}</div>
                </div>
              </div>
            )
          )}

        {reportTab === "habits" && w.energy &&
          widgetCard(
            "Mood & Focus correlation",
            "energy (1–5) vs focus min",
            moodFocusPoints.length === 0 ? (
              <div className="py-6 text-center text-[12.5px] text-[var(--mut)]">Log daily energy check-ins to correlate with focus output.</div>
            ) : (
              <MoodFocusCorrelationSvg points={moodFocusPoints} height={190} />
            )
          )}

        {reportTab === "habits" && w.energy &&
          widgetCard(
            "Energy & mood",
            "daily check-ins",
            <div className="flex max-h-[300px] flex-col gap-1.5 overflow-y-auto pr-1">
              {energies.length === 0 ? (
                <div className="py-6 text-center text-[12.5px] text-[var(--mut)]">No check-ins in range.</div>
              ) : (
                [...energies].reverse().map(({ iso, log }) => (
                  <div key={iso} className="rounded-[10px] border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2">
                    <div className="flex items-center gap-2.5">
                      <span className="w-[76px] shrink-0 font-mono tabular-nums text-[11px] text-[var(--mut)]">{fmtDayShort(iso)}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-[6px] bg-[var(--panel2)]">
                        <div
                          className="h-full rounded-[6px]"
                          style={{
                            width: `${Math.max(4, (log!.energy ?? 0) * 20)}%`,
                            background: (log!.energy ?? 0) >= 4 ? "var(--ok)" : (log!.energy ?? 0) >= 3 ? "var(--warn)" : "var(--danger)",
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

        {reportTab === "focus" && w.estimateTasks &&
          widgetCard(
            "Estimate calibration",
            "planned vs actual by item",
            calibration.length === 0 ? (
              <div className="py-6 text-center text-[12.5px] text-[var(--mut)]">No estimated tasks with tracked time in range.</div>
            ) : isPrinting && activePrintScope === "summary" ? (
              <div className="p-4 rounded-[10px] border border-[var(--line)] bg-[var(--panel2)] text-[12px] text-[var(--mut)] text-center">
                Executive Summary Mode — Planned: {fmtDur(estVsActual.planned)} · Tracked: {fmtDur(estVsActual.actual)}.
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2 no-print font-mono tabular-nums">
                  <PillTabs
                    ariaLabel="Calibration grouping"
                    tabs={[
                      { id: "task" as const, label: "Tasks" },
                      { id: "project" as const, label: "Projects" },
                      { id: "tag" as const, label: "Tags" },
                    ]}
                    value={calibDim}
                    onChange={setCalibDim}
                  />
                  <span className="rounded-[8px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-0.5 text-[11px] text-[var(--danger)]">{calibSummary.over} over</span>
                  <span className="rounded-[8px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-0.5 text-[11px] text-[var(--ok)]">{calibSummary.under} under</span>
                  <span className="rounded-[8px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-0.5 text-[11px] text-[var(--mut)]">{calibSummary.accurate} on target</span>
                </div>
                <div className="flex max-h-[340px] flex-col gap-2 overflow-y-auto pr-1">
                  {displayedCalibration.map((r) => {
                    const max = Math.max(r.planned, r.actual, 1);
                    const col = r.status === "over" ? "var(--danger)" : r.status === "under" ? "var(--ok)" : "var(--accent)";
                    return (
                      <div key={r.key} className="rounded-[10px] border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5">
                        <div className="flex items-center justify-between gap-2 text-[12.5px] font-semibold">
                          <span className="truncate text-[var(--text)]">{r.name}</span>
                          <span className="font-mono tabular-nums text-[11px] shrink-0" style={{ color: col }}>
                            {r.status === "over" ? `+${r.pct}% over` : r.status === "under" ? `-${Math.abs(r.pct)}% under` : "on target"}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-col gap-1.5 font-mono tabular-nums text-[10.5px]">
                          <div className="flex items-center gap-2">
                            <span className="w-[52px] shrink-0 text-[var(--mut)]">Planned</span>
                            <div className="h-1.5 flex-1 overflow-hidden rounded-[6px] bg-[var(--panel2)]">
                              <div className="h-full rounded-[6px] bg-[var(--mut)]" style={{ width: `${Math.max(2, (r.planned / max) * 100)}%` }} />
                            </div>
                            <span className="w-[52px] shrink-0 text-right text-[var(--mut)]">{fmtDur(r.planned)}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="w-[52px] shrink-0 text-[var(--accent)]">Actual</span>
                            <div className="h-1.5 flex-1 overflow-hidden rounded-[6px] bg-[var(--panel2)]">
                              <div className="h-full rounded-[6px]" style={{ width: `${Math.max(2, (r.actual / max) * 100)}%`, background: col }} />
                            </div>
                            <span className="w-[52px] shrink-0 text-right text-[var(--text)]">{fmtDur(r.actual)}</span>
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

        {reportTab === "focus" && widgetCard(
          "Focus session pause analytics & branch audit",
          `${workSessions.length} logged sessions`,
          <PauseAuditPanel workSessions={workSessions} tasks={state.tasks} projects={state.projects} pauseStats={pauseStats} />,
          true
        )}
      </div>

      <ReportsPdfModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        pdfScope={pdfScope}
        setPdfScope={setPdfScope}
        calibration={calibration}
        selectedTaskKeys={selectedTaskKeys}
        setSelectedTaskKeys={setSelectedTaskKeys}
        taskSearchQuery={taskSearchQuery}
        setTaskSearchQuery={setTaskSearchQuery}
        onPrint={() => {
          setActivePrintScope(pdfScope);
          setIsPrinting(true);
          setExportModalOpen(false);
          setTimeout(() => {
            window.print();
            setTimeout(() => setIsPrinting(false), 1000);
          }, 150);
        }}
      />
    </div>
  );
}
