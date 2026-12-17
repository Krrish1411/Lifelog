import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  Flame,
  History,
  Lock,
  PenLine,
  Save,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { Note } from "../types";
import { LIFE_LOG_PROJECT_ID } from "../types";
import { useApp } from "../store";
import { useMinuteTick } from "../context/TimerTickContext";
import { decryptText, encryptText } from "../utils/crypto";
import { getActiveVaultKey } from "../security/masterKey";
import {
  addDaysIso,
  fmtDateLong,
  fmtDayShort,
  fmtDur,
  isoDate,
  listDates,
  parseIso,
  sessionMinutes,
  streakStats,
  todayIso,
  trackedByDay,
  uid,
  weekStartIso,
} from "../utils/core";
import { Btn, Modal, Seg, TextArea } from "../components/ui";
import { SundayResetDrawer } from "../components/softhour/SundayResetDrawer";

type Period = "this-week" | "last-week" | "this-month" | "last-month";

export function ReviewView() {
  const { state, set, toast } = useApp();
  const minuteTick = useMinuteTick();
  const today = todayIso();
  const tomorrow = useMemo(() => addDaysIso(today, 1), [today]);
  const [period, setPeriod] = useState<Period>("this-week");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [historyOpen, setHistoryOpen] = useState<{ title: string; text: string | null } | null>(null);
  const [resetDrawerOpen, setResetDrawerOpen] = useState(false);

  const carryOverTasks = useMemo(
    () =>
      state.tasks.filter(
        (t) =>
          !t.done &&
          t.projectId !== LIFE_LOG_PROJECT_ID &&
          ((t.due && t.due <= today) ||
            t.timeBlocks?.some((b) => !b.done && b.date && b.date <= today))
      ),
    [state.tasks, today]
  );

  const carryOverToTomorrow = () => {
    if (carryOverTasks.length === 0) return;
    const ids = new Set(carryOverTasks.map((t) => t.id));
    set((s) => ({
      ...s,
      tasks: s.tasks.map((t) => {
        if (!ids.has(t.id)) return t;
        return {
          ...t,
          due: t.due && t.due <= today ? tomorrow : t.due,
          timeBlocks: t.timeBlocks?.map((b) =>
            !b.done && b.date && b.date <= today ? { ...b, date: tomorrow } : b
          ),
        };
      }),
    }));
    toast(
      `Carried over ${carryOverTasks.length} unfinished task${carryOverTasks.length === 1 ? "" : "s"} to tomorrow (${fmtDayShort(tomorrow)})`,
      "ok"
    );
  };

  const reviewNotes = useMemo(
    () =>
      state.notes
        .filter((n) => n.folderId === "f-reviews" || n.title.startsWith("Review ·"))
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [state.notes]
  );

  const openHistory = (n: Note) => {
    setHistoryOpen({ title: n.title, text: null });
    getActiveVaultKey()
      .then((k) => decryptText(k, n.blob))
      .then((text) => setHistoryOpen((h) => (h && h.title === n.title ? { ...h, text } : h)));
  };

  const range = useMemo(() => {
    const d = parseIso(today);
    if (period === "this-week") return { from: weekStartIso(today), to: today };
    if (period === "last-week") {
      const ws = addDaysIso(weekStartIso(today), -7);
      return { from: ws, to: addDaysIso(ws, 6) };
    }
    if (period === "this-month") return { from: isoDate(new Date(d.getFullYear(), d.getMonth(), 1)), to: today };
    const lm = new Date(d.getFullYear(), d.getMonth() - 1, 1);
    return { from: isoDate(lm), to: isoDate(new Date(d.getFullYear(), d.getMonth(), 0)) };
  }, [period, today]);

  const days = useMemo(() => listDates(range.from, range.to), [range]);

  const stats = useMemo(() => {
    const tracked = trackedByDay(state.sessions);
    let total = 0;
    let withWork = 0;
    let bestDay = range.from;
    let bestMin = -1;
    for (const iso of days) {
      const m = tracked.get(iso) ?? 0;
      total += m;
      if (m > 0) {
        withWork++;
        if (m > bestMin) {
          bestMin = m;
          bestDay = iso;
        }
      }
    }
    const sessions = state.sessions.filter(
      (s) =>
        s.taskId &&
        s.mode !== "break" &&
        isoDate(new Date(s.startedAt)) >= range.from &&
        isoDate(new Date(s.startedAt)) <= range.to
    ).length;

    let done = 0;
    for (const t of state.tasks) {
      if (state.settings.showLifeLogProject === false && t.projectId === LIFE_LOG_PROJECT_ID) continue;
      if (t.done && t.doneAt) {
        const d = isoDate(new Date(t.doneAt));
        if (d >= range.from && d <= range.to) done++;
      }
      done += t.completions.filter((c) => {
        const d = isoDate(new Date(c.at));
        return d >= range.from && d <= range.to;
      }).length;
    }

    const byProject = new Map<string, number>();
    for (const s of state.sessions) {
      if (!s.taskId || s.mode === "break") continue;
      const d = isoDate(new Date(s.startedAt));
      if (d < range.from || d > range.to) continue;
      const t = state.tasks.find((x) => x.id === s.taskId);
      if (t) {
        if (state.settings.showLifeLogProject === false && t.projectId === LIFE_LOG_PROJECT_ID) continue;
        byProject.set(t.projectId, (byProject.get(t.projectId) ?? 0) + sessionMinutes(s));
      }
    }
    const top = [...byProject.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);

    const energies = days
      .map((iso) => state.dayLogs[iso]?.energy ?? null)
      .filter((e): e is number => e != null);
    const avgEnergy = energies.length ? energies.reduce((a, b) => a + b, 0) / energies.length : null;
    const half = Math.floor(energies.length / 2);
    const trend =
      energies.length >= 4
        ? energies.slice(half).reduce((a, b) => a + b, 0) / Math.max(1, energies.length - half) -
          energies.slice(0, half).reduce((a, b) => a + b, 0) / Math.max(1, half)
        : 0;

    const habits = state.habits
      .map((h) => ({ h, st: streakStats(h.completions) }))
      .sort((a, b) => b.st.current - a.st.current);

    return { total, sessions, withWork, bestDay, bestMin: Math.max(0, bestMin), done, top, avgEnergy, trend, habits };
  }, [state, days, range, minuteTick]);

  const QUESTIONS = [
    { k: "wins", q: "What went well?", hint: "Wins, flow moments, things to repeat" },
    { k: "stuck", q: "What felt heavy or got stuck?", hint: "Friction, procrastination, blockers" },
    { k: "learned", q: "What did you learn?", hint: "About your work or about yourself" },
    { k: "next", q: "What will you carry into the next period?", hint: "One or two concrete intentions" },
  ];

  const saveReview = async () => {
    const lines: string[] = [
      `LifeLog review · ${period.replace("-", " ")} (${fmtDayShort(range.from)} → ${fmtDayShort(range.to)})`,
      ``,
      `— Numbers —`,
      `Focused: ${fmtDur(stats.total)} across ${stats.sessions} sessions on ${stats.withWork}/${days.length} day(s)`,
      `Best day: ${fmtDayShort(stats.bestDay)} (${fmtDur(stats.bestMin)})`,
      `Completed: ${stats.done} task(s)${
        stats.top.length
          ? ` · top project: ${state.projects.find((p) => p.id === stats.top[0][0])?.name ?? "?"}`
          : ""
      }`,
      stats.avgEnergy != null
        ? `Average energy: ${Math.round(stats.avgEnergy * 10) / 10}/5`
        : `Average energy: no check-ins`,
      ``,
      `— Reflections —`,
      ...QUESTIONS.flatMap((qq) => [
        `• ${qq.q}`,
        answers[qq.k]?.trim() ? `  ${answers[qq.k].trim()}` : `  (skipped)`,
        ``,
      ]),
    ];
    const key = await getActiveVaultKey();
    const folderId = state.folders.find((f) => f.name === "Reviews")?.id ?? null;
    const noteId = uid();
    set((s) => {
      const folders = folderId ? s.folders : [...s.folders, { id: "f-reviews", name: "Reviews" }];
      return {
        ...s,
        folders,
        notes: [
          {
            id: noteId,
            title: `Review · ${fmtDayShort(range.from)} → ${fmtDayShort(range.to)}`,
            folderId: folderId ?? "f-reviews",
            createdAt: Date.now(),
            updatedAt: Date.now(),
            blob: { plain: "" },
            daily: false,
            day: null,
          },
          ...s.notes,
        ],
      };
    });
    const blob = await encryptText(key, lines.join("\n"));
    set((s) => ({ ...s, notes: s.notes.map((n) => (n.id === noteId ? { ...n, blob } : n)) }));
    setAnswers({});
    toast("Review saved as an encrypted note in “Reviews”", "ok");
  };

  return (
    <div className="flex flex-col gap-5 w-full max-w-full min-w-0 overflow-x-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 w-full min-w-0">
        <div className="min-w-0 flex-1">
          <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-[var(--text)] truncate">
            Review
          </h1>
          <p className="mt-0.5 text-[13px] text-[var(--mut)] truncate">
            Guided weekly &amp; monthly reflection encrypted directly into your vault.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto overflow-x-auto scrollbar-none py-0.5 min-w-0">
          <Btn variant="soft" size="sm" onClick={() => setResetDrawerOpen(true)}>
            <Sparkles size={13} /> 10-Min Sunday Reset
          </Btn>
          <Seg
            options={[
              { value: "this-week", label: "This week" },
              { value: "last-week", label: "Last week" },
              { value: "this-month", label: "This month" },
              { value: "last-month", label: "Last month" },
            ]}
            value={period}
            onChange={setPeriod}
            size="sm"
          />
        </div>
      </div>

      {/* Carry-over Hero Strip */}
      {carryOverTasks.length > 0 && (
        <div className="rounded-[16px] border border-[var(--line)] bg-[var(--panel)] flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-semibold text-[var(--text)]">
              <span className="font-mono tabular-nums text-[var(--accent)]">{carryOverTasks.length}</span>{" "}
              unfinished task{carryOverTasks.length === 1 ? "" : "s"} scheduled for today or earlier
            </div>
            <div className="mt-0.5 text-[12px] text-[var(--mut)]">
              Move pending due dates and unfinished calendar blocks cleanly to tomorrow (
              <span className="font-mono tabular-nums">{fmtDayShort(tomorrow)}</span>).
            </div>
          </div>
          <Btn variant="primary" size="md" onClick={carryOverToTomorrow}>
            <ArrowUpRight size={14} strokeWidth={1.75} />
            Carry over unfinished tasks to tomorrow
          </Btn>
        </div>
      )}

      {/* 4 Summary Mono KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 w-full min-w-0">
        <InsightCard
          icon={<Flame size={15} strokeWidth={1.75} />}
          title="Focused time"
          big={fmtDur(stats.total)}
          sub={`${stats.sessions} sessions · ${stats.withWork}/${days.length} active days`}
        />
        <InsightCard
          icon={<Sparkles size={15} strokeWidth={1.75} />}
          title="Best day"
          big={stats.bestMin > 0 ? fmtDur(stats.bestMin) : "—"}
          sub={stats.bestMin > 0 ? fmtDateLong(parseIso(stats.bestDay)) : "no tracked work"}
        />
        <InsightCard
          icon={<CheckCircle2 size={15} strokeWidth={1.75} />}
          title="Completed"
          big={String(stats.done)}
          sub="tasks & recurring check-offs"
        />
        <InsightCard
          icon={
            stats.trend > 0.2 ? (
              <TrendingUp size={15} strokeWidth={1.75} />
            ) : stats.trend < -0.2 ? (
              <TrendingDown size={15} strokeWidth={1.75} />
            ) : (
              <ArrowUpRight size={15} strokeWidth={1.75} />
            )
          }
          title="Energy trend"
          big={stats.avgEnergy != null ? `${Math.round(stats.avgEnergy * 10) / 10}/5` : "—"}
          sub={
            stats.avgEnergy == null
              ? "no check-ins in range"
              : stats.trend > 0.2
              ? "trending up"
              : stats.trend < -0.2
              ? "trending down"
              : "holding steady"
          }
          tone={stats.trend < -0.2 ? "warn" : undefined}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr] w-full min-w-0">
        {/* Weekly Numbers & Streaks */}
        <div className="rounded-[12px] border border-[var(--line)] bg-[var(--panel)] p-4 w-full min-w-0">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text)] pb-3 border-b border-[var(--line)]">
            Where your time went
          </h2>
          {stats.top.length === 0 ? (
            <div className="mt-4 text-[12.5px] text-[var(--mut)]">No focus recorded in this period.</div>
          ) : (
            <div className="mt-3.5 flex flex-col gap-3">
              {stats.top.map(([pid, min], i) => {
                const p = state.projects.find((x) => x.id === pid);
                const pct = Math.round((min / Math.max(1, stats.total)) * 100);
                return (
                  <div key={pid} className="flex items-center gap-3 min-w-0 w-full">
                    <span className="font-mono tabular-nums text-[12px] font-semibold text-[var(--mut)] shrink-0">
                      #{i + 1}
                    </span>
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ background: p?.color ?? "var(--accent)" }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between text-[13px] font-medium gap-2">
                        <span className="truncate text-[var(--text)]">{p?.name ?? "Deleted project"}</span>
                        <span className="font-mono tabular-nums text-[12px] font-semibold text-[var(--accent)] shrink-0">
                          {fmtDur(min)} · {pct}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-[6px] w-full bg-[var(--panel2)]">
                        <div
                          className="h-full rounded-[6px] transition-all duration-300"
                          style={{ width: `${pct}%`, background: p?.color ?? "var(--accent)" }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <h3 className="mt-6 text-[14px] font-semibold tracking-[-0.01em] text-[var(--text)]">
            Habit streaks right now
          </h3>
          {stats.habits.length === 0 ? (
            <div className="mt-2 text-[12.5px] text-[var(--mut)]">No habits yet.</div>
          ) : (
            <div className="mt-2.5 flex flex-wrap gap-2 min-w-0">
              {stats.habits.slice(0, 6).map(({ h, st }) => (
                <span
                  key={h.id}
                  className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-[12px] font-medium text-[var(--text)]"
                >
                  <span className="h-2 w-2 rounded-full shrink-0" style={{ background: h.color }} />
                  <span className="truncate max-w-[140px]">{h.name}</span>
                  <span className="font-mono tabular-nums font-semibold text-[var(--ok)]">
                    {st.current}d
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Guided Reflection */}
        <div className="rounded-[12px] border border-[var(--line)] bg-[var(--panel)] p-4 w-full min-w-0">
          <div className="flex items-center gap-2 pb-3 border-b border-[var(--line)]">
            <PenLine size={15} strokeWidth={1.75} className="text-[var(--accent)]" />
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text)]">
              Reflection
            </h2>
          </div>
          <div className="mt-3.5 flex flex-col gap-3 w-full min-w-0">
            {QUESTIONS.map((qq) => (
              <div
                key={qq.k}
                className="rounded-[8px] border border-[var(--line)] bg-[var(--bg)] p-3 w-full min-w-0"
              >
                <div className="text-[13px] font-semibold text-[var(--text)]">{qq.q}</div>
                <div className="mb-1.5 text-[11px] text-[var(--mut)]">{qq.hint}</div>
                <TextArea
                  className="min-h-[52px] resize-y !border-0 !bg-transparent !p-0 text-[13px] w-full"
                  value={answers[qq.k] ?? ""}
                  onChange={(e) => setAnswers((a) => ({ ...a, [qq.k]: e.target.value }))}
                  placeholder="Write a few honest words…"
                />
              </div>
            ))}
            <Btn variant="primary" size="lg" onClick={saveReview} className="w-full justify-center">
              <Save size={14} strokeWidth={1.75} /> Save encrypted review
            </Btn>
          </div>
        </div>
      </div>

      {/* Past Reviews */}
      <div className="rounded-[12px] border border-[var(--line)] bg-[var(--panel)] p-4 w-full min-w-0">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
          <div className="flex items-center gap-2">
            <History size={15} strokeWidth={1.75} className="text-[var(--accent)]" />
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text)]">
              Past reviews
            </h2>
          </div>
          <span className="font-mono tabular-nums text-[11px] text-[var(--ok)]">
            {reviewNotes.length} · AES-256
          </span>
        </div>
        {reviewNotes.length === 0 ? (
          <div className="mt-3 text-[12.5px] text-[var(--mut)]">
            No saved reviews yet. Finish the reflection above to record your first entry.
          </div>
        ) : (
          <div className="mt-3 flex flex-col gap-2 w-full min-w-0">
            {reviewNotes.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => openHistory(n)}
                className="flex items-center justify-between gap-3 rounded-[8px] border border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--panel2)] px-3 py-2.5 text-left transition-colors w-full min-w-0 cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Lock size={13} strokeWidth={1.75} className="shrink-0 text-[var(--ok)]" />
                  <span className="truncate text-[13px] font-semibold text-[var(--text)]">{n.title}</span>
                </div>
                <span className="font-mono tabular-nums text-[11px] text-[var(--mut)] shrink-0">
                  {fmtDayShort(isoOf(n.updatedAt))}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* History Reader Modal */}
      <Modal
        open={!!historyOpen}
        onClose={() => setHistoryOpen(null)}
        title={historyOpen?.title ?? "Review"}
        width={640}
      >
        {historyOpen?.text === null ? (
          <div className="py-8 text-center text-[13px] text-[var(--mut)]">Decrypting…</div>
        ) : (
          <pre className="whitespace-pre-wrap text-[13px] leading-relaxed text-[var(--text)]">
            {historyOpen?.text}
          </pre>
        )}
      </Modal>

      <SundayResetDrawer open={resetDrawerOpen} onClose={() => setResetDrawerOpen(false)} />
    </div>
  );
}

function isoOf(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function InsightCard({
  icon,
  title,
  big,
  sub,
  tone,
}: {
  icon: React.ReactNode;
  title: string;
  big: string;
  sub: string;
  tone?: "warn";
}) {
  return (
    <div className="rounded-[12px] border border-[var(--line)] bg-[var(--panel)] p-4 w-full min-w-0">
      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--mut)]">
        <span className="truncate">{title}</span>
        <span className="shrink-0" style={{ color: tone === "warn" ? "var(--warn)" : "var(--accent)" }}>
          {icon}
        </span>
      </div>
      <div
        className="mt-2 font-mono tabular-nums text-[24px] font-semibold leading-none truncate"
        style={{ color: tone === "warn" ? "var(--warn)" : "var(--text)" }}
      >
        {big}
      </div>
      <div className="mt-1.5 font-mono tabular-nums text-[11px] text-[var(--mut)] truncate">{sub}</div>
    </div>
  );
}
