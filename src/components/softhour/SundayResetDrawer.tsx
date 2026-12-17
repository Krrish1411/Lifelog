import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, CheckCircle2, Flame, Sparkles } from "lucide-react";
import { LIFE_LOG_PROJECT_ID } from "../../types";
import { useApp } from "../../store";
import {
  addDaysIso,
  fmtDayShort,
  fmtDur,
  isoDate,
  parseIso,
  sessionMinutes,
  todayIso,
  weekStartIso,
} from "../../utils/core";
import { encryptText } from "../../utils/crypto";
import { getActiveVaultKey } from "../../security/masterKey";
import { computeLifeRings } from "../../utils/lifeRings";
import { Btn, Modal, TextArea, cn } from "../ui";

interface SundayResetDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function getNextMondayIso(today: string = todayIso()): string {
  const d = parseIso(today);
  if (d.getDay() === 0) return addDaysIso(today, 1);
  return addDaysIso(weekStartIso(today), 7);
}

export function SundayResetDrawer({ open, onClose }: SundayResetDrawerProps) {
  const { state, set, toggleDone, toast } = useApp();
  const today = todayIso();
  const nextMonday = useMemo(() => getNextMondayIso(today), [today]);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [winDraft, setWinDraft] = useState("");
  const [focusDraft, setFocusDraft] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setStep(1);
      setWinDraft("");
      setFocusDraft(state.meta.sundayResetFocus?.text ?? "");
    }
  }, [open, state.meta.sundayResetFocus?.text]);

  const weekSummary = useMemo(() => {
    const start = addDaysIso(today, -6);
    const focusMin = state.sessions
      .filter((s) => {
        if (s.mode === "break") return false;
        const d = isoDate(new Date(s.startedAt));
        return d >= start && d <= today;
      })
      .reduce((acc, s) => acc + sessionMinutes(s), 0);

    let doneCount = 0;
    for (const t of state.tasks) {
      if (state.settings.showLifeLogProject === false && t.projectId === LIFE_LOG_PROJECT_ID) continue;
      if (t.done && t.doneAt) {
        const d = isoDate(new Date(t.doneAt));
        if (d >= start && d <= today) doneCount++;
      }
      doneCount += (t.completions ?? []).filter((c) => {
        const d = isoDate(new Date(c.at));
        return d >= start && d <= today;
      }).length;
    }

    const rings = computeLifeRings(state, today);
    return { start, focusMin, doneCount, rings };
  }, [state, today]);

  const openCarryOver = useMemo(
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

  const moveTaskToMonday = (taskId: string) => {
    set((s) => ({
      ...s,
      tasks: s.tasks.map((t) => {
        if (t.id !== taskId) return t;
        return {
          ...t,
          due: t.due && t.due <= today ? nextMonday : t.due ?? nextMonday,
          timeBlocks: t.timeBlocks?.map((b) =>
            !b.done && b.date && b.date <= today ? { ...b, date: nextMonday } : b
          ),
        };
      }),
    }));
    toast(`Moved to Monday (${fmtDayShort(nextMonday)})`, "ok");
  };

  const moveAllToMonday = () => {
    if (openCarryOver.length === 0) return;
    const ids = new Set(openCarryOver.map((t) => t.id));
    set((s) => ({
      ...s,
      tasks: s.tasks.map((t) => {
        if (!ids.has(t.id)) return t;
        return {
          ...t,
          due: t.due && t.due <= today ? nextMonday : t.due ?? nextMonday,
          timeBlocks: t.timeBlocks?.map((b) =>
            !b.done && b.date && b.date <= today ? { ...b, date: nextMonday } : b
          ),
        };
      }),
    }));
    toast(`Moved ${openCarryOver.length} item(s) to ${fmtDayShort(nextMonday)}`, "ok");
  };

  const saveReset = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const cleanFocus = focusDraft.trim();
      const cleanWin = winDraft.trim();
      const now = Date.now();
      const noteId = `sr-${today}-${now.toString(36)}`;
      const lines = [
        `Sunday Reset · ${fmtDayShort(weekSummary.start)} → ${fmtDayShort(today)}`,
        ``,
        `— Weekly Summary —`,
        `Focus logged: ${fmtDur(weekSummary.focusMin)}`,
        `Tasks completed: ${weekSummary.doneCount}`,
        `Today's balance: Body ${weekSummary.rings.body}% · Mind ${weekSummary.rings.mind}% · Life ${weekSummary.rings.life}%`,
        ``,
        `— What went well —`,
        cleanWin || "(none written)",
        ``,
        `— One focus for next week (${fmtDayShort(nextMonday)}) —`,
        cleanFocus || "(none pinned)",
      ];

      const key = await getActiveVaultKey();
      const blob = await encryptText(key, lines.join("\n"));

      set((s) => {
        const hasReviews = s.folders.some((f) => f.id === "f-reviews" || f.name === "Reviews");
        const folderId = s.folders.find((f) => f.name === "Reviews")?.id ?? "f-reviews";
        return {
          ...s,
          folders: hasReviews ? s.folders : [...s.folders, { id: "f-reviews", name: "Reviews" }],
          notes: [
            {
              id: noteId,
              title: `Review · Sunday Reset · ${fmtDayShort(today)}`,
              folderId,
              createdAt: now,
              updatedAt: now,
              blob,
              daily: false,
              day: null,
            },
            ...s.notes,
          ],
          meta: {
            ...s.meta,
            sundayResetFocus: cleanFocus
              ? { text: cleanFocus, weekStart: nextMonday, updatedAt: now }
              : null,
          },
        };
      });

      toast(cleanFocus ? "Sunday Reset saved & focus pinned" : "Sunday Reset saved to Reviews", "ok");
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="10-Minute Sunday Reset"
      width={600}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {step > 1 && (
              <Btn variant="outline" size="sm" onClick={() => setStep((s) => (s === 3 ? 2 : 1))}>
                Back
              </Btn>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Btn variant="ghost" size="sm" onClick={onClose}>
              Close
            </Btn>
            {step < 3 ? (
              <Btn
                variant="primary"
                size="sm"
                onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
              >
                Next step <ArrowRight size={13} />
              </Btn>
            ) : (
              <Btn variant="primary" size="sm" disabled={saving} onClick={saveReset}>
                <Sparkles size={13} /> {saving ? "Saving..." : "Save Reset"}
              </Btn>
            )}
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4" data-testid="sunday-reset-drawer">
        {/* Stepper Header */}
        <div className="grid grid-cols-3 gap-2">
          {[
            { id: 1 as const, label: "1. What went well" },
            { id: 2 as const, label: "2. What can wait" },
            { id: 3 as const, label: "3. Next week focus" },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setStep(item.id)}
              className={cn(
                "rounded-[8px] border px-2.5 py-2 text-[11.5px] font-semibold text-center cursor-pointer transition-colors",
                step === item.id
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text)]"
                  : "border-[var(--line)] bg-[var(--panel2)] text-[var(--mut)] hover:text-[var(--text)]"
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Step 1: Wins & Numbers */}
        {step === 1 && (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-[10px] border border-[var(--line)] bg-[var(--panel2)] p-3">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--mut)]">
                  Focus (7d)
                </div>
                <div className="mt-1 font-mono tabular-nums text-[20px] font-bold text-[var(--text)]">
                  {fmtDur(weekSummary.focusMin)}
                </div>
              </div>
              <div className="rounded-[10px] border border-[var(--line)] bg-[var(--panel2)] p-3">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--mut)]">
                  Done (7d)
                </div>
                <div className="mt-1 font-mono tabular-nums text-[20px] font-bold text-[var(--text)]">
                  {weekSummary.doneCount}
                </div>
              </div>
              <div className="rounded-[10px] border border-[var(--line)] bg-[var(--panel2)] p-3">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--mut)]">
                  Rings Today
                </div>
                <div className="mt-1 font-mono tabular-nums text-[20px] font-bold text-[var(--ok)]">
                  {weekSummary.rings.average}%
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[12.5px] font-semibold text-[var(--text)] mb-1.5">
                One thing that felt good or moved forward this week
              </label>
              <TextArea
                value={winDraft}
                onChange={(e) => setWinDraft(e.target.value)}
                rows={3}
                placeholder="Write a brief note for your encrypted Reviews log..."
              />
            </div>
          </div>
        )}

        {/* Step 2: Carry-Over Triage */}
        {step === 2 && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[12.5px] text-[var(--mut)]">
                {openCarryOver.length === 0
                  ? "Clean slate — nothing overdue waiting."
                  : `${openCarryOver.length} open item(s) due today or earlier`}
              </div>
              {openCarryOver.length > 0 && (
                <Btn size="sm" variant="soft" onClick={moveAllToMonday}>
                  Move all to Monday ({fmtDayShort(nextMonday)})
                </Btn>
              )}
            </div>

            <div className="flex flex-col gap-2 max-h-[260px] overflow-y-auto pr-0.5">
              {openCarryOver.length === 0 ? (
                <div className="flex items-center justify-center gap-2 rounded-[10px] border border-[var(--line)] bg-[var(--panel2)] py-8 text-[13px] text-[var(--ok)] font-medium">
                  <CheckCircle2 size={16} /> Everything is caught up.
                </div>
              ) : (
                openCarryOver.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--line)] bg-[var(--panel2)] px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-semibold text-[var(--text)]">
                        {t.title}
                      </div>
                      <div className="font-mono text-[10.5px] text-[var(--mut)]">
                        {t.due ? `Due ${fmtDayShort(t.due)}` : "Scheduled block"}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveTaskToMonday(t.id)}
                        className="rounded-[6px] border border-[var(--line)] bg-[var(--panel)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer min-h-[34px]"
                      >
                        → Monday
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleDone(t.id)}
                        aria-label={`Mark ${t.title} done`}
                        className="rounded-[6px] border border-[var(--line)] bg-[var(--panel)] px-2 py-1.5 text-[11.5px] font-semibold text-[var(--ok)] hover:border-[var(--ok)] cursor-pointer min-h-[34px]"
                      >
                        <Check size={13} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Step 3: Next Week Focus */}
        {step === 3 && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text)]">
              <Flame size={15} className="text-[var(--accent)]" />
              <span>One calm intention for the week of {fmtDayShort(nextMonday)}</span>
            </div>
            <TextArea
              value={focusDraft}
              onChange={(e) => setFocusDraft(e.target.value)}
              rows={3}
              placeholder="e.g. Finish thesis draft calmly with 60m morning deep work."
            />
            <p className="text-[11.5px] text-[var(--mut)]">
              Saved locally as an encrypted Reviews note and pinned at the top of Today Room.
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
}
