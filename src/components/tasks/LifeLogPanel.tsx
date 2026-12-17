import { useMemo, useState } from "react";
import { Check, Clock, Plus } from "lucide-react";
import type { LifeLogCategory, Task } from "../../types";
import { LIFE_LOG_CATEGORIES, LIFE_LOG_PROJECT_ID } from "../../types";
import { useApp } from "../../store";
import {
  calcDurationBetweenTimes,
  calcEndTimeFromDuration,
  checkTimeClash,
  fmtDur,
  fmtTimeRange,
  getTaskMinutesForDay,
  isoDate,
  isSleepTask,
  sessionMinutes,
  todayIso,
  uid,
} from "../../utils/core";
import { Btn, EmojiPicker, Labeled, Modal, TextInput, cn } from "../ui";
import { ActionButton, Surface } from "../../ui/primitives";

export function LifeLogPanel({
  dateChoice,
  setDateChoice,
  customDate,
  setCustomDate,
  effectiveLogDate,
}: {
  dateChoice: "today" | "yesterday" | "custom" | "all";
  setDateChoice: (v: "today" | "yesterday" | "custom" | "all") => void;
  customDate: string;
  setCustomDate: (v: string) => void;
  effectiveLogDate: string;
}) {
  const { state, set, toast, confirm } = useApp();
  const today = todayIso();
  const yesterday = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return isoDate(d);
  }, []);

  const [routineCat, setRoutineCat] = useState("sleep");
  const [routineTitle, setRoutineTitle] = useState("");
  const [routineDuration, setRoutineDuration] = useState("510");
  const [routineStartTime, setRoutineStartTime] = useState("23:00");
  const [routineEndTime, setRoutineEndTime] = useState("07:30");

  const [newCatModal, setNewCatModal] = useState(false);
  const [newCatEmoji, setNewCatEmoji] = useState("✨");
  const [newCatName, setNewCatName] = useState("");
  const [newCatType, setNewCatType] = useState<LifeLogCategory["type"]>("routine");

  const allCategories: LifeLogCategory[] = useMemo(
    () => [...LIFE_LOG_CATEGORIES, ...(state.settings.customLifeLogCategories ?? [])],
    [state.settings.customLifeLogCategories]
  );

  const dayStats = useMemo(() => {
    const daySessions = state.sessions.filter(
      (s) => isoDate(new Date(s.startedAt)) === effectiveLogDate && s.mode !== "break"
    );
    const sleepMin = state.tasks
      .filter((t) => isSleepTask(t))
      .reduce((sum, t) => sum + getTaskMinutesForDay(t, effectiveLogDate), 0);
    const routineMin = state.tasks
      .filter((t) => t.projectId === LIFE_LOG_PROJECT_ID && !isSleepTask(t))
      .reduce((sum, t) => sum + getTaskMinutesForDay(t, effectiveLogDate), 0);
    const workMin = daySessions.reduce((sum, s) => sum + sessionMinutes(s), 0);
    const totalMin = sleepMin + routineMin + workMin;
    return {
      sleepMin,
      routineMin,
      workMin,
      totalMin,
      unloggedMin: Math.max(0, 1440 - totalMin),
      dayPct: Math.min(100, Math.round((totalMin / 1440) * 100)),
    };
  }, [state.tasks, state.sessions, effectiveLogDate]);

  const handleStartTimeChange = (newStart: string) => {
    setRoutineStartTime(newStart);
    const dur = parseInt(routineDuration, 10) || 30;
    if (newStart) setRoutineEndTime(calcEndTimeFromDuration(newStart, dur));
  };

  const handleEndTimeChange = (newEnd: string) => {
    setRoutineEndTime(newEnd);
    if (newEnd && routineStartTime) {
      setRoutineDuration(String(calcDurationBetweenTimes(routineStartTime, newEnd)));
    }
  };

  const handleDurationChange = (newDur: string) => {
    setRoutineDuration(newDur);
    const durNum = parseInt(newDur, 10);
    if (durNum && routineStartTime) setRoutineEndTime(calcEndTimeFromDuration(routineStartTime, durNum));
  };

  const handleQuickLog = async (asCompleted: boolean) => {
    const cat = allCategories.find((c) => c.id === routineCat) || allCategories[0] || LIFE_LOG_CATEGORIES[0];
    const durNum = Math.max(5, parseInt(routineDuration || "30", 10) || 30);
    const finalTitle = routineTitle.trim() || (cat.id === "sleep" ? "Night Sleep" : cat.label);

    if (routineStartTime && durNum > 0) {
      const clash = checkTimeClash(
        effectiveLogDate,
        routineStartTime,
        durNum,
        state.tasks,
        state.sessions,
        null,
        state.settings.timeFormat || "12h"
      );
      if (clash.hasConflict) {
        const ok = await confirm({
          title: "Time Clash Detected",
          body: `${fmtTimeRange(routineStartTime, durNum, state.settings.timeFormat || "12h")} overlaps with "${clash.conflictTitle}" (${clash.conflictTimeRange}). Log anyway?`,
          confirmLabel: "Log Anyway",
          cancelLabel: "Adjust Time",
          danger: false,
        });
        if (!ok) return;
      }
    }

    const newTask: Task = {
      id: uid(),
      projectId: LIFE_LOG_PROJECT_ID,
      title: finalTitle,
      notes: "",
      emoji: cat.emoji,
      priority: "medium",
      tags: [cat.tag],
      estimateMin: durNum,
      durationMin: durNum,
      due: effectiveLogDate,
      dueTime: routineStartTime || null,
      recurrence: null,
      subtasks: [],
      order: Date.now(),
      done: asCompleted,
      doneAt: asCompleted ? Date.now() : null,
      createdAt: Date.now(),
      completions: asCompleted ? [{ at: Date.now() }] : [],
      snoozedUntil: null,
      privateNote: null,
    };

    set((s) => ({ ...s, tasks: [newTask, ...s.tasks] }));
    setRoutineTitle("");
    toast(asCompleted ? `Logged ${cat.label}` : `Planned ${finalTitle}`, "ok");
  };

  const createCategory = () => {
    const name = newCatName.trim();
    if (!name) return toast("Category needs a name", "err");
    const newCat: LifeLogCategory = {
      id: `custom-${Date.now()}`,
      emoji: newCatEmoji || "✨",
      label: name,
      tag: name.toLowerCase().replace(/[^a-z0-9_-]/g, "-") || `cat-${Date.now()}`,
      type: newCatType,
    };
    set((s) => ({
      ...s,
      settings: {
        ...s.settings,
        customLifeLogCategories: [...(s.settings.customLifeLogCategories ?? []), newCat],
      },
    }));
    setRoutineCat(newCat.id);
    setNewCatModal(false);
    setNewCatName("");
    toast(`Category "${name}" created`, "ok");
  };

  return (
    <div className="flex flex-col gap-3">
      <Surface padding="md" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="sf-serif text-[20px] leading-tight text-[var(--text)]">
              {effectiveLogDate === today
                ? "Today's 24h coverage"
                : effectiveLogDate === yesterday
                ? "Yesterday's 24h coverage"
                : `Day log · ${effectiveLogDate}`}
            </div>
            <div className="text-[12px] font-mono tabular-nums text-[var(--mut)] mt-0.5">
              Sleep {fmtDur(dayStats.sleepMin)} · Focus {fmtDur(dayStats.workMin)} · Routines {fmtDur(dayStats.routineMin)} · Free {fmtDur(dayStats.unloggedMin)}
            </div>
          </div>

          <div className="flex items-center gap-1 rounded-[10px] border border-[var(--line)] bg-[var(--panel2)] p-1 text-[11.5px]">
            {(["today", "yesterday", "custom", "all"] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setDateChoice(c)}
                className={cn(
                  "px-2.5 py-1 rounded-[8px] font-semibold capitalize transition-colors cursor-pointer",
                  dateChoice === c
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "text-[var(--mut)] hover:text-[var(--text)]"
                )}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {dateChoice === "custom" && (
          <input
            type="date"
            value={customDate}
            onChange={(e) => setCustomDate(e.target.value)}
            className="inp !py-1 !px-2 text-xs w-[160px]"
          />
        )}

        <div className="h-2.5 rounded-full overflow-hidden flex bg-[var(--panel2)] border border-[var(--line)]">
          {dayStats.sleepMin > 0 && (
            <div className="h-full bg-indigo-500" style={{ width: `${Math.min(100, (dayStats.sleepMin / 1440) * 100)}%` }} />
          )}
          {dayStats.workMin > 0 && (
            <div className="h-full bg-sky-500" style={{ width: `${Math.min(100, (dayStats.workMin / 1440) * 100)}%` }} />
          )}
          {dayStats.routineMin > 0 && (
            <div className="h-full bg-emerald-500" style={{ width: `${Math.min(100, (dayStats.routineMin / 1440) * 100)}%` }} />
          )}
        </div>
      </Surface>

      <Surface padding="md" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {allCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setRoutineCat(cat.id);
                if (cat.id === "sleep") {
                  setRoutineStartTime("23:00");
                  setRoutineEndTime("07:30");
                  setRoutineDuration("510");
                } else {
                  setRoutineDuration("45");
                  setRoutineEndTime(calcEndTimeFromDuration(routineStartTime || "09:00", 45));
                }
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-[10px] border px-2.5 py-1.5 text-[12px] font-semibold cursor-pointer transition-colors",
                routineCat === cat.id
                  ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                  : "border-[var(--line)] bg-[var(--panel2)] text-[var(--text)] hover:border-[var(--accent)]"
              )}
            >
              <span>{cat.emoji}</span>
              <span>{cat.label}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => setNewCatModal(true)}
            className="inline-flex items-center gap-1 rounded-[10px] border border-dashed border-[var(--line)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer"
          >
            <Plus size={12} /> Category
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <label className="text-[11px] font-semibold text-[var(--mut)] flex flex-col gap-1">
            <span>Start time</span>
            <input type="time" value={routineStartTime} onChange={(e) => handleStartTimeChange(e.target.value)} className="inp !py-1.5 text-xs font-mono" />
          </label>
          <label className="text-[11px] font-semibold text-[var(--mut)] flex flex-col gap-1">
            <span>End time</span>
            <input type="time" value={routineEndTime} onChange={(e) => handleEndTimeChange(e.target.value)} className="inp !py-1.5 text-xs font-mono" />
          </label>
          <label className="text-[11px] font-semibold text-[var(--mut)] flex flex-col gap-1">
            <span>Duration (min)</span>
            <input type="number" min={5} step={5} value={routineDuration} onChange={(e) => handleDurationChange(e.target.value)} className="inp !py-1.5 text-xs font-mono" />
          </label>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={routineTitle}
            onChange={(e) => setRoutineTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleQuickLog(true)}
            placeholder="Routine, sleep, workout, or hobby notes..."
            className="inp flex-1 text-[13px]"
          />
          <ActionButton variant="primary" size="sm" onClick={() => handleQuickLog(true)}>
            <Check size={13} /> Log Entry
          </ActionButton>
          <ActionButton variant="secondary" size="sm" onClick={() => handleQuickLog(false)}>
            <Clock size={13} /> Plan
          </ActionButton>
        </div>
      </Surface>

      <Modal
        open={newCatModal}
        onClose={() => setNewCatModal(false)}
        title="Add LifeLog Category"
        width={400}
        compact
        footer={
          <>
            <Btn variant="ghost" size="sm" onClick={() => setNewCatModal(false)}>Cancel</Btn>
            <Btn variant="primary" size="sm" onClick={createCategory}>Create</Btn>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <Labeled label="Category Name">
            <TextInput value={newCatName} onChange={(e) => setNewCatName(e.target.value)} placeholder="e.g. Guitar, Gym" />
          </Labeled>
          <div className="grid grid-cols-2 gap-3">
            <Labeled label="Emoji">
              <EmojiPicker value={newCatEmoji} onChange={setNewCatEmoji} />
            </Labeled>
            <Labeled label="Type">
              <select value={newCatType} onChange={(e) => setNewCatType(e.target.value as LifeLogCategory["type"])} className="inp !py-2 text-xs">
                <option value="routine">Routine</option>
                <option value="learning">Learning</option>
                <option value="entertainment">Entertainment</option>
                <option value="creation">Creation</option>
                <option value="health">Health</option>
              </select>
            </Labeled>
          </div>
        </div>
      </Modal>
    </div>
  );
}
