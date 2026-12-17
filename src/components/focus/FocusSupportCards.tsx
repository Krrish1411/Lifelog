import { useState } from "react";
import { Activity, Check, Coffee, Layers, Pencil, Sparkles, Target, Zap } from "lucide-react";
import type { Project, Session, Task } from "../../types";
import { fmtDur, sessionMinutes } from "../../utils/core";
import { ActionButton, EmptyState, Surface } from "../../ui/primitives";
import { SearchInput, cn } from "../ui";
import { SessionTimelineBranch } from "../SessionTimelineBranch";

const STRETCH_STEPS = [
  { title: "Neck & Shoulders", desc: "Roll shoulders backwards slowly, gently tilt head ear-to-shoulder on both sides." },
  { title: "Chest & Breath", desc: "Clasp hands behind your back, open your chest, and take deep diaphragmatic breaths." },
  { title: "Spinal Twist", desc: "Gently twist your torso to the right holding chair, then smoothly twist to the left." },
  { title: "Wrists & Forearms", desc: "Extend arms forward, gently pull fingers backward, and rotate wrists in circles." },
  { title: "20-20-20 Eye Reset", desc: "Look at an object 20 feet away for 20 seconds, blink slowly, and sip fresh water." },
];

export function FocusBanners({
  reflectionSessionId,
  reflectionDraft,
  onChangeReflection,
  onSaveReflection,
  onSkipReflection,
  breakOffer,
  breakMin,
  onStartBreak,
  onDismissBreak,
}: {
  reflectionSessionId: string | null;
  reflectionDraft: string;
  onChangeReflection: (v: string) => void;
  onSaveReflection: () => void;
  onSkipReflection: () => void;
  breakOffer: boolean;
  breakMin: number;
  onStartBreak: () => void;
  onDismissBreak: () => void;
}) {
  const [showStretch, setShowStretch] = useState(false);
  const [stretchStep, setStretchStep] = useState(0);

  return (
    <>
      {reflectionSessionId && (
        <Surface padding="md" className="max-w-[680px] mx-auto w-full border-[var(--ok)] flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13.5px] font-semibold flex items-center gap-2 text-[var(--text)]">
              <Sparkles size={15} className="text-[var(--ok)]" /> What did you finish?
            </span>
            <ActionButton variant="ghost" size="sm" onClick={onSkipReflection}>
              Skip
            </ActionButton>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              className="inp flex-1 min-w-[200px] text-[13px] rounded-[8px]"
              value={reflectionDraft}
              onChange={(e) => onChangeReflection(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && onSaveReflection()}
              placeholder="1-line note saved to this session…"
            />
            <ActionButton variant="primary" size="sm" onClick={onSaveReflection}>
              <Check size={13} /> Save note
            </ActionButton>
          </div>
        </Surface>
      )}

      {breakOffer && (
        <Surface padding="md" className="max-w-[680px] mx-auto w-full flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[13.5px] font-medium text-[var(--text)]">
              <Coffee size={16} className="text-[var(--accent)]" />
              <span>Take a {breakMin}-minute break?</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ActionButton variant="secondary" size="sm" onClick={() => setShowStretch((p) => !p)}>
                <Activity size={13} /> {showStretch ? "Hide stretch" : "5m Stretch"}
              </ActionButton>
              <ActionButton variant="primary" size="sm" onClick={onStartBreak}>
                Start break
              </ActionButton>
              <ActionButton variant="ghost" size="sm" onClick={onDismissBreak}>
                Dismiss
              </ActionButton>
            </div>
          </div>

          {showStretch && (
            <div className="p-3 rounded-[10px] border border-[var(--line)] bg-[var(--bg)] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11.5px] text-[var(--accent)]">
                  Step {stretchStep + 1}/{STRETCH_STEPS.length} · {STRETCH_STEPS[stretchStep].title}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStretchStep((p) => Math.max(0, p - 1))}
                    disabled={stretchStep === 0}
                    className="rounded-[6px] border border-[var(--line)] px-2.5 py-1 text-[11px] disabled:opacity-30 cursor-pointer"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    onClick={() => setStretchStep((p) => Math.min(STRETCH_STEPS.length - 1, p + 1))}
                    disabled={stretchStep === STRETCH_STEPS.length - 1}
                    className="rounded-[6px] border border-[var(--line)] px-2.5 py-1 text-[11px] disabled:opacity-30 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
              <p className="text-[12.5px] text-[var(--text)] leading-relaxed">{STRETCH_STEPS[stretchStep].desc}</p>
            </div>
          )}
        </Surface>
      )}
    </>
  );
}

export function FocusSupportPanels({
  tasks,
  allTasks,
  projects,
  query,
  onQuery,
  selTaskId,
  selSubtaskId,
  selBlockId,
  live,
  onSelectTask,
  onSelectSubtask,
  onSelectBlock,
  todaySessions,
  todayTotal,
  onEditSession,
}: {
  tasks: Task[];
  allTasks: Task[];
  projects: Project[];
  query: string;
  onQuery: (v: string) => void;
  selTaskId: string | null;
  selSubtaskId: string | null;
  selBlockId: string | null;
  live: Session | null;
  onSelectTask: (id: string) => void;
  onSelectSubtask: (id: string | null) => void;
  onSelectBlock: (id: string | null, durationMin?: number) => void;
  todaySessions: Session[];
  todayTotal: number;
  onEditSession: (s: Session) => void;
}) {
  const selTask = allTasks.find((t) => t.id === selTaskId);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 max-w-[920px] mx-auto w-full">
      <Surface padding="md" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[14.5px] font-semibold text-[var(--text)]">Select task</h2>
          <span className="font-mono text-[11px] text-[var(--mut)]">{tasks.length} open</span>
        </div>
        <SearchInput value={query} onChange={onQuery} placeholder="Find a task…" width="100%" />
        <div className="flex flex-col gap-1.5 max-h-[250px] overflow-y-auto pr-1">
          {tasks.length === 0 ? (
            <EmptyState
              icon={Target}
              title="No matching tasks"
              description="Try clearing your search filter or switch to Flow mode for an unlinked session."
            />
          ) : (
            tasks.map((t) => {
              const p = projects.find((x) => x.id === t.projectId);
              const active = t.id === selTaskId;
              return (
                <button
                  key={t.id}
                  type="button"
                  disabled={!!live && live.mode !== "break"}
                  onClick={() => onSelectTask(t.id)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-[10px] border px-3 py-2 text-left transition-colors disabled:opacity-50 cursor-pointer min-h-[40px]",
                    active
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                      : "border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--panel2)]"
                  )}
                >
                  <span className="h-2 w-2 rounded-full shrink-0" style={{ background: p?.color ?? "var(--mut)" }} />
                  <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-[var(--text)]">{t.title}</span>
                  {t.priority === "urgent" && <Zap size={12} className="text-[var(--danger)] shrink-0" />}
                </button>
              );
            })
          )}
        </div>

        {selTask && selTask.timeBlocks && selTask.timeBlocks.length > 0 && (
          <div className="border-t border-[var(--line)] pt-2.5">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-[var(--mut)]">
              <Layers size={12} /> Time blocks
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onSelectBlock(null)}
                className={cn(
                  "rounded-[8px] border px-2.5 py-1 text-[11.5px] cursor-pointer",
                  !selBlockId ? "border-[var(--accent)] bg-[var(--panel2)] text-[var(--accent)]" : "border-[var(--line)] text-[var(--mut)]"
                )}
              >
                All
              </button>
              {selTask.timeBlocks.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onSelectBlock(b.id, b.durationMin)}
                  className={cn(
                    "rounded-[8px] border px-2.5 py-1 font-mono text-[11.5px] cursor-pointer",
                    selBlockId === b.id ? "border-[var(--accent)] bg-[var(--panel2)] text-[var(--accent)]" : "border-[var(--line)] text-[var(--mut)]"
                  )}
                >
                  {b.label || "Block"} · {b.durationMin}m
                </button>
              ))}
            </div>
          </div>
        )}

        {selTask && selTask.subtasks.length > 0 && (
          <div className="border-t border-[var(--line)] pt-2.5">
            <div className="mb-1.5 text-[11px] font-medium text-[var(--mut)]">Track step</div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onSelectSubtask(null)}
                className={cn(
                  "rounded-[8px] border px-2.5 py-1 text-[11.5px] cursor-pointer",
                  !selSubtaskId ? "border-[var(--accent)] bg-[var(--panel2)] text-[var(--accent)]" : "border-[var(--line)] text-[var(--mut)]"
                )}
              >
                Whole task
              </button>
              {selTask.subtasks
                .filter((s) => !s.done)
                .map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onSelectSubtask(s.id)}
                    className={cn(
                      "rounded-[8px] border px-2.5 py-1 text-[11.5px] cursor-pointer truncate max-w-[180px]",
                      selSubtaskId === s.id ? "border-[var(--accent)] bg-[var(--panel2)] text-[var(--accent)]" : "border-[var(--line)] text-[var(--mut)]"
                    )}
                  >
                    {s.title}
                  </button>
                ))}
            </div>
          </div>
        )}
      </Surface>

      <Surface padding="md" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[14.5px] font-semibold text-[var(--text)]">Today&apos;s log</h2>
          <span className="font-mono tabular-nums text-[13px] font-semibold text-[var(--accent)]">
            {fmtDur(todayTotal)}
          </span>
        </div>
        <div className="flex flex-col gap-2 max-h-[320px] overflow-y-auto pr-1">
          {todaySessions.length === 0 ? (
            <EmptyState
              icon={Target}
              title="No sessions yet"
              description="Completed focus intervals appear here with full pause branches."
            />
          ) : (
            todaySessions.map((s) => {
              const t = allTasks.find((x) => x.id === s.taskId);
              return (
                <div
                  key={s.id}
                  className="rounded-[10px] border border-[var(--line)] bg-[var(--bg)] p-3 flex flex-col gap-1.5"
                >
                  <div className="flex items-center gap-2 text-[12.5px]">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{
                        background:
                          s.status === "running"
                            ? "var(--ok)"
                            : s.mode === "break"
                            ? "var(--mut)"
                            : "var(--accent)",
                      }}
                    />
                    <span className="truncate flex-1 font-medium text-[var(--text)]">
                      {s.mode === "break" ? "Break" : t?.title ?? "Quick Flow"}
                    </span>
                    {s.status !== "running" && s.mode !== "break" && (
                      <button
                        type="button"
                        onClick={() => onEditSession(s)}
                        className="p-1.5 rounded-[6px] text-[var(--mut)] hover:text-[var(--text)] hover:bg-[var(--panel2)] cursor-pointer shrink-0"
                        title="Edit session"
                      >
                        <Pencil size={12} />
                      </button>
                    )}
                    <span className="font-mono tabular-nums text-[12px] font-semibold text-[var(--accent)] shrink-0">
                      {fmtDur(sessionMinutes(s))}
                    </span>
                  </div>
                  <div className="border-t border-[var(--line)] pt-1.5">
                    <SessionTimelineBranch session={s} />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </Surface>
    </div>
  );
}
