import { useState, type FormEvent } from "react";
import { Calendar, CheckCircle2, FileText, Flame, Play, Sparkles, Timer } from "lucide-react";
import type { Note, ViewId } from "../../types";
import { useApp } from "../../store";
import { playHabitChime, playTimerToggleSound } from "../../utils/audio";
import { todayIso } from "../../utils/core";
import { encryptText } from "../../utils/crypto";
import { getActiveVaultKey } from "../../security/masterKey";
import {
  buildQuickHabitFromName,
  createPlainNoteShell,
  routeBrainDump,
} from "../../utils/brainDumpRouter";
import { triggerHaptic } from "../../utils/native";

interface BrainDumpBarProps {
  onNavigate: (view: ViewId) => void;
}

type LastAction =
  | { kind: "task"; title: string; taskId: string; scheduled: boolean; timeLabel?: string }
  | { kind: "habit"; title: string; done: boolean }
  | { kind: "log"; text: string }
  | { kind: "note"; title: string; noteId: string }
  | null;

export function BrainDumpBar({ onNavigate }: BrainDumpBarProps) {
  const { state, set, toast, requestFocus, setPendingNoteId } = useApp();
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [lastAction, setLastAction] = useState<LastAction>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const raw = input.trim();
    if (!raw) return;

    const today = todayIso();
    const routed = routeBrainDump(raw, {
      projects: state.projects,
      today,
      defaultDurationMin: state.settings.pomodoroMin || 25,
    });
    if (!routed) return;

    if (routed.kind === "task" && routed.task) {
      const task = routed.task;
      set((s) => ({
        ...s,
        tasks: [task, ...s.tasks],
      }));
      triggerHaptic("light");
      setInput("");
      setLastAction({
        kind: "task",
        title: task.title,
        taskId: task.id,
        scheduled: Boolean(routed.hasScheduledBlock),
        timeLabel: task.dueTime ?? undefined,
      });
      toast(
        routed.hasScheduledBlock
          ? `Added & blocked “${task.title}” at ${task.dueTime}`
          : `Added “${task.title}” to Today`,
        "ok"
      );
      return;
    }

    if (routed.kind === "habit" && routed.habitName) {
      const existing = state.habits.find(
        (h) => !h.archived && h.name.toLowerCase() === routed.habitName!.toLowerCase()
      );
      if (existing) {
        const wasDone = existing.completions.includes(today);
        const nextDone = !wasDone;
        if (state.settings.soundFeedback !== false) {
          if (nextDone) playHabitChime();
          else playTimerToggleSound(true);
        }
        triggerHaptic("light");
        set((s) => ({
          ...s,
          habits: s.habits.map((h) => {
            if (h.id !== existing.id) return h;
            const target = Math.max(1, h.targetCount ?? 1);
            const nextComp = nextDone
              ? h.completions.includes(today)
                ? h.completions
                : [...h.completions, today]
              : h.completions.filter((d) => d !== today);
            const nextCounts = { ...(h.dailyCounts ?? {}) };
            if (nextDone && target > 1) nextCounts[today] = target;
            if (!nextDone) delete nextCounts[today];
            return { ...h, completions: nextComp, dailyCounts: nextCounts };
          }),
        }));
        setInput("");
        setLastAction({ kind: "habit", title: existing.name, done: nextDone });
        toast(nextDone ? `Logged “${existing.name}” today` : `Unmarked “${existing.name}”`, nextDone ? "ok" : "warn");
      } else {
        const created = buildQuickHabitFromName(routed.habitName, state.habits.length);
        if (state.settings.soundFeedback !== false) playHabitChime();
        triggerHaptic("success");
        set((s) => ({
          ...s,
          habits: [...s.habits, created],
        }));
        setInput("");
        setLastAction({ kind: "habit", title: created.name, done: true });
        toast(`Created & logged habit “${created.name}”`, "ok");
      }
      return;
    }

    if (routed.kind === "log" && routed.logText) {
      const text = routed.logText;
      set((s) => {
        const prev = s.dayLogs[today] ?? {
          energy: null,
          moodEmoji: null,
          mood: "",
          updatedAt: null,
        };
        const mergedMood = prev.mood?.trim() ? `${prev.mood.trim()}\n${text}` : text;
        return {
          ...s,
          dayLogs: {
            ...s.dayLogs,
            [today]: {
              ...prev,
              mood: mergedMood,
              updatedAt: Date.now(),
            },
          },
        };
      });
      triggerHaptic("light");
      setInput("");
      setLastAction({ kind: "log", text });
      toast("Added entry to today's Day Log", "ok");
      return;
    }

    if (routed.kind === "note" && routed.noteTitle) {
      setBusy(true);
      try {
        const folderId = state.folders.find((f) => f.id === "f-ideas" || f.name.toLowerCase() === "ideas")?.id ?? "f-ideas";
        const shell = createPlainNoteShell(routed.noteTitle, folderId);
        const key = await getActiveVaultKey();
        const blob = await encryptText(key, routed.noteBody || "");
        const note: Note = {
          ...shell,
          blob,
        };
        set((s) => {
          const hasFolder = s.folders.some((f) => f.id === folderId);
          return {
            ...s,
            folders: hasFolder ? s.folders : [...s.folders, { id: folderId, name: "Ideas" }],
            notes: [note, ...s.notes],
          };
        });
        setInput("");
        setLastAction({ kind: "note", title: note.title, noteId: note.id });
        toast(`Encrypted note “${note.title}” created`, "ok");
      } finally {
        setBusy(false);
      }
    }
  };

  return (
    <div
      className="rounded-[12px] border border-[var(--line)] bg-[var(--panel)] p-3 sm:p-4"
      style={{ contain: "layout paint style", boxShadow: "var(--shadow)" }}
      data-testid="brain-dump-bar"
    >
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="relative flex-1 flex items-center min-w-0">
          <Sparkles
            size={15}
            className="pointer-events-none absolute left-3.5 text-[var(--accent)]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Brain dump: “Audit Ch.4 6pm 90m #mind”, “@habit Hydrate”, “@note Idea”, “@log Feeling calm”"
            aria-label="Brain dump natural language bar"
            data-testid="brain-dump-input"
            className="w-full min-h-[44px] rounded-[10px] border border-[var(--line)] bg-[var(--panel2)] pl-10 pr-3 text-[13.5px] text-[var(--text)] placeholder:text-[var(--mut)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={!input.trim() || busy}
          data-testid="brain-dump-submit"
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-[10px] px-4 text-[13px] font-semibold whitespace-nowrap shrink-0 transition-opacity cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          style={{ background: "var(--accent)", color: "var(--on-accent)" }}
        >
          <span>{busy ? "Saving..." : "Capture"}</span>
        </button>
      </form>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--mut)]">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { prefix: "@note ", label: "@note" },
            { prefix: "@habit ", label: "@habit" },
            { prefix: "@log ", label: "@log" },
          ].map((hint) => (
            <button
              key={hint.label}
              type="button"
              onClick={() => setInput((prev) => (prev.startsWith(hint.prefix) ? prev : `${hint.prefix}${prev}`))}
              className="rounded-[6px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-0.5 font-mono text-[10.5px] font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
            >
              {hint.label}
            </button>
          ))}
          <span className="hidden sm:inline">or type a task with time (e.g. 6pm 90m #mind)</span>
        </div>

        {lastAction && (
          <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-[var(--text)]">
            {lastAction.kind === "task" && (
              <>
                <span className="inline-flex items-center gap-1 text-[var(--ok)] font-medium">
                  <CheckCircle2 size={12} />
                  {lastAction.scheduled ? `Scheduled ${lastAction.timeLabel}` : "Added to Today"}
                </span>
                <button
                  type="button"
                  onClick={() => requestFocus(lastAction.taskId)}
                  className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-0.5 text-[11px] font-semibold hover:border-[var(--accent)] cursor-pointer"
                >
                  <Play size={10} /> Start Focus
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("calendar")}
                  className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-0.5 text-[11px] font-semibold hover:border-[var(--accent)] cursor-pointer"
                >
                  <Calendar size={10} /> View Calendar
                </button>
              </>
            )}
            {lastAction.kind === "habit" && (
              <button
                type="button"
                onClick={() => onNavigate("habits")}
                className="inline-flex items-center gap-1 text-[var(--ok)] font-medium hover:underline cursor-pointer"
              >
                <Flame size={12} /> {lastAction.done ? `Logged ${lastAction.title}` : `Unchecked ${lastAction.title}`} · Open Habits →
              </button>
            )}
            {lastAction.kind === "log" && (
              <button
                type="button"
                onClick={() => onNavigate("daylog")}
                className="inline-flex items-center gap-1 text-[var(--ok)] font-medium hover:underline cursor-pointer"
              >
                <Timer size={12} /> Saved to Day Log →
              </button>
            )}
            {lastAction.kind === "note" && (
              <button
                type="button"
                onClick={() => {
                  setPendingNoteId(lastAction.noteId);
                  onNavigate("notes");
                }}
                className="inline-flex items-center gap-1 text-[var(--ok)] font-medium hover:underline cursor-pointer"
              >
                <FileText size={12} /> Open “{lastAction.title}” →
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
