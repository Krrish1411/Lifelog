import { useMemo, useState } from "react";
import { Calendar, Check, FileClock, Play, Plus, Timer } from "lucide-react";
import { LIFE_LOG_PROJECT_ID } from "../../types";
import { useApp } from "../../store";
import {
  calculateFocusDayStreak,
  fmtDateLong,
  fmtDur,
  fmtHMS,
  greetingFor,
  sessionSeconds,
  todayIso,
  trackedByDay,
} from "../../utils/core";
import { Btn } from "../ui";
import { todayIsoOf } from "./ShellChrome";

export function ZenHome() {
  const { state, set, setView, requestFocus, toggleDone, openTaskDialog, toast } = useApp();
  const today = todayIso();
  const p = state.settings.zenPanels;
  const tracked = useMemo(() => trackedByDay(state.sessions), [state.sessions]);
  const todayMin = tracked.get(today) ?? 0;

  const dueTasks = useMemo(
    () =>
      state.tasks
        .filter((t) => {
          if (state.settings.showLifeLogProject === false && t.projectId === LIFE_LOG_PROJECT_ID) return false;
          return !t.done && t.due && t.due <= today && (!t.snoozedUntil || t.snoozedUntil <= Date.now());
        })
        .sort((a, b) => (a.dueTime ? 0 : 1) - (b.dueTime ? 0 : 1) || (a.due ?? "").localeCompare(b.due ?? "")),
    [state.tasks, today, state.settings.showLifeLogProject]
  );

  const doneToday = state.tasks.filter((t) => {
    if (state.settings.showLifeLogProject === false && t.projectId === LIFE_LOG_PROJECT_ID) return false;
    return t.done && t.doneAt && todayIsoOf(t.doneAt) === today;
  }).length;

  const running = state.sessions.find((s) => s.status === "running");
  const log = state.dayLogs[today];
  const [energy, setEnergy] = useState(log?.energy ?? 3);
  const EMOJIS = ["😫", "😕", "😐", "🙂", "😄", "🤩"];
  const [moodEmoji, setMoodEmoji] = useState(log?.moodEmoji ?? "");
  const hour = new Date().getHours();
  const name = state.settings.profileName.trim();

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[28px] font-bold leading-tight tracking-tight">
            {greetingFor(hour)}
            {name ? `, ${name}` : ""}.
          </h1>
          <p className="text-[13px] font-semibold" style={{ color: "var(--mut)" }}>
            {fmtDateLong(new Date())} · {fmtDur(todayMin)} tracked · {dueTasks.length} due · {doneToday} done
          </p>
        </div>
        <div className="flex gap-2">
          <Btn variant="soft" onClick={() => setView("daylog")}>
            <FileClock size={13} /> Day log
          </Btn>
          <Btn variant="primary" onClick={() => requestFocus(null)}>
            <Play size={13} /> Start focus
          </Btn>
        </div>
      </div>

      <div className="grid flex-1 gap-4 lg:grid-cols-3" style={{ gridAutoRows: "minmax(120px, auto)" }}>
        {p.plan && (
          <div className="card card-hover flex flex-col p-4 lg:row-span-2">
            <div className="flex items-center justify-between">
              <span className="font-display text-[15px] font-bold">Today’s plan</span>
              <Btn size="sm" variant="ghost" onClick={() => openTaskDialog({ presetDate: today })}>
                <Plus size={12} /> Add
              </Btn>
            </div>
            <div className="mt-2.5 flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-1">
              {dueTasks.length === 0 && (
                <div
                  className="rounded-xl border border-dashed px-3 py-6 text-center text-[12.5px]"
                  style={{ borderColor: "var(--line)", color: "var(--mut)" }}
                >
                  Clear runway. Pull a task onto today or enjoy the quiet.
                </div>
              )}
              {dueTasks.map((t) => {
                const proj = state.projects.find((x) => x.id === t.projectId);
                return (
                  <div
                    key={t.id}
                    className="group flex items-center gap-2.5 rounded-xl border px-2.5 py-2 transition-transform hover:translate-x-[2px]"
                    style={{ borderColor: "var(--line)", background: "var(--bg)" }}
                  >
                    <button
                      type="button"
                      onClick={() => toggleDone(t.id)}
                      className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md border transition-transform hover:scale-110 cursor-pointer"
                      style={{ borderColor: proj?.color ?? "var(--accent)" }}
                      aria-label="Complete"
                    >
                      <Check size={11} className="opacity-0 transition-opacity group-hover:opacity-60" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-bold">
                        {t.emoji ? `${t.emoji} ` : ""}
                        {t.title}
                      </div>
                      <div className="text-[10.5px] font-semibold" style={{ color: "var(--mut)" }}>
                        {proj?.name}
                        {t.dueTime ? ` · ${t.dueTime}` : ""}
                        {t.due && t.due < today ? " · overdue" : ""}
                      </div>
                    </div>
                    <Btn size="sm" variant="soft" onClick={() => requestFocus(t.id)}>
                      <Play size={11} />
                    </Btn>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {p.timer && (
          <div className="card card-hover relative overflow-hidden p-4">
            <span className="font-display text-[15px] font-bold">Focus</span>
            {running ? (
              <div className="mt-3">
                <div className="stage-num font-mono text-[38px] font-bold" style={{ color: "var(--accent)" }}>
                  {fmtHMS(sessionSeconds(running))}
                </div>
                <div className="mt-0.5 truncate text-[12px] font-semibold" style={{ color: "var(--mut)" }}>
                  {running.mode} · {state.tasks.find((t) => t.id === running.taskId)?.title ?? "break"}
                </div>
                <Btn variant="primary" className="mt-3" onClick={() => setView("focus")}>
                  Open session
                </Btn>
              </div>
            ) : (
              <div className="mt-3">
                <div className="text-[12.5px] font-semibold" style={{ color: "var(--mut)" }}>
                  Pomodoro, countdown or open flow — the counter takes over the screen once you start.
                </div>
                <div className="mt-3 flex gap-2">
                  <Btn variant="primary" onClick={() => requestFocus(null)}>
                    <Timer size={13} /> Open Focus
                  </Btn>
                  <Btn variant="soft" onClick={() => setView("calendar")}>
                    <Calendar size={13} /> Calendar
                  </Btn>
                </div>
              </div>
            )}
          </div>
        )}

        {p.insights && (
          <div className="card card-hover p-4">
            <span className="font-display text-[15px] font-bold">Today at a glance</span>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {[
                { k: "Tracked", v: fmtDur(todayMin) },
                { k: "Done", v: String(doneToday) },
                { k: "Due", v: String(dueTasks.length) },
                { k: "Focus streak", v: `${calculateFocusDayStreak(state.sessions, today)}d` },
              ].map((x) => (
                <div
                  key={x.k}
                  className="rounded-xl border px-3 py-2.5"
                  style={{ borderColor: "var(--line)", background: "var(--bg)" }}
                >
                  <div className="font-mono text-[17px] font-bold tnum" style={{ color: "var(--accent)" }}>
                    {x.v}
                  </div>
                  <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--mut)" }}>
                    {x.k}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {p.checkin && (
          <div className="card card-hover p-4">
            <div className="flex items-center justify-between">
              <span className="font-display text-[15px] font-bold">
                {hour < 14 ? "Morning check-in" : "Evening check-in"}
              </span>
              <Btn
                size="sm"
                variant="primary"
                onClick={() => {
                  set((s) => ({
                    ...s,
                    dayLogs: {
                      ...s.dayLogs,
                      [today]: {
                        energy,
                        moodEmoji,
                        mood: s.dayLogs[today]?.mood ?? "",
                        updatedAt: Date.now(),
                      },
                    },
                  }));
                  toast("Check-in saved", "ok");
                }}
              >
                <Check size={12} /> Save
              </Btn>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <span className="font-mono text-[20px] font-bold tnum" style={{ color: "var(--accent)" }}>
                {energy}/5
              </span>
              <input
                type="range"
                min={1}
                max={5}
                value={energy}
                onChange={(e) => setEnergy(parseInt(e.target.value, 10))}
                className="energy flex-1 cursor-pointer"
              />
            </div>
            <div className="mt-2.5 flex gap-1.5">
              {EMOJIS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => setMoodEmoji(moodEmoji === e ? "" : e)}
                  className="flex h-9 flex-1 items-center justify-center rounded-xl border text-[17px] transition-transform hover:scale-105 cursor-pointer"
                  style={
                    moodEmoji === e
                      ? { borderColor: "var(--accent)", background: "var(--accent-soft)" }
                      : { borderColor: "var(--line)", opacity: 0.75 }
                  }
                >
                  {e}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
