import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { Habit, LifeRingPillar, Project } from "../../types";
import { ActionButton } from "../../ui/primitives";
import { ColorPicker, EmojiPicker, Labeled, Modal, TextInput, cn } from "../ui";

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DURATION_OPTIONS = [15, 30, 45, 60];

export function HabitDialogModal({
  open,
  habit,
  activeProjects,
  onClose,
  onSave,
}: {
  open: boolean;
  habit: Habit | null;
  activeProjects: Project[];
  onClose: () => void;
  onSave: (patch: Partial<Habit>) => void;
}) {
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("💪");
  const [color, setColor] = useState("#6fbf8e");
  const [frequency, setFrequency] = useState<"daily" | "weekdays" | "custom">("daily");
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([0, 2, 4]);
  const [time, setTime] = useState("");
  const [durationMin, setDurationMin] = useState<number>(30);
  const [targetCount, setTargetCount] = useState<number>(1);
  const [linkedProjectId, setLinkedProjectId] = useState<string>("");
  const [pillar, setPillar] = useState<LifeRingPillar | "">("");
  const [archived, setArchived] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(habit?.name ?? "");
    setEmoji(habit?.emoji ?? "💪");
    setColor(habit?.color ?? "#6fbf8e");
    setFrequency(habit?.frequency ?? "daily");
    setDaysOfWeek(habit?.daysOfWeek && habit.daysOfWeek.length > 0 ? habit.daysOfWeek : [0, 2, 4]);
    setTime(habit?.time ?? "");
    setDurationMin(habit?.durationMin ?? 30);
    setTargetCount(Math.max(1, habit?.targetCount ?? 1));
    setLinkedProjectId(habit?.linkedProjectId ?? "");
    setPillar(habit?.pillar ?? "");
    setArchived(!!habit?.archived);
  }, [open, habit]);

  const toggleCustomDay = (dayIdx: number) => {
    setDaysOfWeek((prev) =>
      prev.includes(dayIdx)
        ? prev.length > 1
          ? prev.filter((d) => d !== dayIdx)
          : prev
        : [...prev, dayIdx].sort((a, b) => a - b)
    );
  };

  const handleSubmit = () => {
    const cleanTarget = Math.max(1, Math.min(20, Math.round(targetCount || 1)));
    const cleanDays =
      frequency === "custom"
        ? daysOfWeek
        : frequency === "weekdays"
        ? [0, 1, 2, 3, 4]
        : undefined;

    onSave({
      name: name.trim(),
      emoji,
      color,
      frequency,
      daysOfWeek: cleanDays,
      time: time.trim() || undefined,
      durationMin: time.trim() ? durationMin : undefined,
      targetCount: cleanTarget > 1 ? cleanTarget : 1,
      linkedProjectId: linkedProjectId || null,
      pillar: pillar || undefined,
      archived,
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={habit ? "Edit habit" : "New habit"}
      width={520}
      footer={
        <>
          <ActionButton variant="ghost" onClick={onClose}>
            Cancel
          </ActionButton>
          <ActionButton variant="primary" onClick={handleSubmit}>
            {habit ? "Save" : "Create"}
          </ActionButton>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Labeled label="Name">
          <TextInput
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Morning workout or Drink water"
          />
        </Labeled>

        <Labeled label="Schedule Frequency" hint="Unscheduled rest days never break your streak">
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: "daily", label: "Every day" },
                  { id: "weekdays", label: "Weekdays" },
                  { id: "custom", label: "Custom days" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFrequency(opt.id)}
                  className={cn(
                    "rounded-[10px] border px-3 py-2 text-xs font-semibold cursor-pointer transition-colors",
                    frequency === opt.id
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "border-[var(--line)] bg-[var(--panel2)] text-[var(--mut)] hover:text-[var(--text)]"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {frequency === "custom" && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {WEEKDAY_LABELS.map((lbl, idx) => {
                  const active = daysOfWeek.includes(idx);
                  return (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => toggleCustomDay(idx)}
                      className={cn(
                        "rounded-[8px] border px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-colors",
                        active
                          ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                          : "border-[var(--line)] bg-[var(--panel2)] text-[var(--mut)]"
                      )}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </Labeled>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Labeled label="Calendar Time (Optional)" hint="Shows on Calendar grid">
            <div className="flex items-center gap-1.5">
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="inp flex-1 text-xs font-semibold tabular-nums"
              />
              {time && (
                <button
                  type="button"
                  onClick={() => setTime("")}
                  className="p-2 rounded-[8px] border border-[var(--line)] text-[var(--mut)] hover:text-[var(--text)] cursor-pointer"
                  title="Clear scheduled time"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </Labeled>

          <Labeled label="Duration" hint="Used when scheduled">
            <div className="grid grid-cols-4 gap-1">
              {DURATION_OPTIONS.map((m) => (
                <button
                  key={m}
                  type="button"
                  disabled={!time}
                  onClick={() => setDurationMin(m)}
                  className={cn(
                    "rounded-[10px] border py-2 text-xs font-semibold tabular-nums cursor-pointer disabled:opacity-40 transition-colors",
                    durationMin === m
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "border-[var(--line)] bg-[var(--panel2)] text-[var(--mut)]"
                  )}
                >
                  {m}m
                </button>
              ))}
            </div>
          </Labeled>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Labeled label="Daily Target Count" hint="1–20">
            <input
              type="number"
              min={1}
              max={20}
              value={targetCount}
              onChange={(e) => setTargetCount(Number(e.target.value))}
              className="inp w-full text-xs font-semibold tabular-nums"
            />
          </Labeled>

          <Labeled label="Life Ring">
            <select
              value={pillar}
              onChange={(e) => setPillar(e.target.value as LifeRingPillar | "")}
              className="inp w-full text-xs font-semibold"
            >
              <option value="">Auto-detect</option>
              <option value="body">Body</option>
              <option value="mind">Mind</option>
              <option value="life">Life</option>
            </select>
          </Labeled>

          <Labeled label="Linked Project">
            <select
              value={linkedProjectId}
              onChange={(e) => setLinkedProjectId(e.target.value)}
              className="inp w-full text-xs font-semibold"
            >
              <option value="">None</option>
              {activeProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.emoji} {p.name}
                </option>
              ))}
            </select>
          </Labeled>
        </div>

        <Labeled label="Emoji">
          <EmojiPicker value={emoji} onChange={setEmoji} />
        </Labeled>
        <Labeled label="Colour" hint="custom hex always available">
          <ColorPicker value={color} onChange={setColor} />
        </Labeled>

        {habit && (
          <label
            className="flex items-center justify-between rounded-[12px] border px-3 py-2.5 cursor-pointer"
            style={{ borderColor: "var(--line)", background: "var(--panel2)" }}
          >
            <div>
              <div className="text-xs font-semibold">Archive this habit</div>
              <div className="text-[11px] text-[var(--mut)]">
                Hides from daily lists without deleting past streak history
              </div>
            </div>
            <input
              type="checkbox"
              checked={archived}
              onChange={(e) => setArchived(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent)]"
            />
          </label>
        )}
      </div>
    </Modal>
  );
}
