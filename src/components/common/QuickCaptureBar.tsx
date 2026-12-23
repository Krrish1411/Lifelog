import { useMemo, useState, type FormEvent } from 'react';
import { Calendar, Clock, Flag, Folder, Hash, Plus } from 'lucide-react';
import { parseQuickCapture } from '../../core/search/nlpQuickCapture';
import { useTaskStore } from '../../stores/useTaskStore';
import type { TaskStatus } from '../../core/db/types';

interface QuickCaptureBarProps {
  defaultProjectId?: `prj_${string}` | null;
  defaultDueDate?: string | null;
  defaultDoToday?: boolean;
  defaultStatus?: TaskStatus;
  placeholder?: string;
  autoFocus?: boolean;
  onCreated?: () => void;
}

export function QuickCaptureBar({
  defaultProjectId = null,
  defaultDueDate = null,
  defaultDoToday = false,
  defaultStatus,
  placeholder = 'Add task... e.g. Revise GST tomorrow 5pm 45m #ca !p1 @Study',
  autoFocus = false,
  onCreated,
}: QuickCaptureBarProps) {
  const [raw, setRaw] = useState('');
  const projects = useTaskStore((s) => s.projects);
  const ensureTag = useTaskStore((s) => s.ensureTag);
  const addProject = useTaskStore((s) => s.addProject);
  const addTask = useTaskStore((s) => s.addTask);

  const parsed = useMemo(() => (raw.trim() ? parseQuickCapture(raw) : null), [raw]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!raw.trim() || !parsed) return;

    const tagIds: `tag_${string}`[] = [];
    for (const tagName of parsed.tagNames) {
      const tag = await ensureTag(tagName);
      tagIds.push(tag.id);
    }

    let projectId = defaultProjectId;
    if (parsed.projectName) {
      const lower = parsed.projectName.toLowerCase();
      const found = projects.find((p) => p.name.toLowerCase() === lower);
      projectId = found ? found.id : (await addProject(parsed.projectName)).id;
    }

    await addTask({
      title: parsed.title,
      projectId,
      dueDate: parsed.dueDate ?? defaultDueDate,
      scheduledStart: parsed.scheduledStart,
      scheduledEnd: parsed.scheduledEnd,
      estimatedMinutes: parsed.estimatedMinutes,
      priority: parsed.priority ?? 4,
      tagIds,
      doToday: parsed.doToday || defaultDoToday,
      status: defaultStatus,
    });

    setRaw('');
    onCreated?.();
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2">
      <div className="flex items-center gap-2 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-3 py-1.5 focus-within:border-[var(--accent)]">
        <Plus className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
        <input
          type="text"
          value={raw}
          autoFocus={autoFocus}
          onChange={(e) => setRaw(e.target.value)}
          placeholder={placeholder}
          className="flex-1 min-w-0 bg-transparent text-sm py-1.5 outline-none text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
        />
        <button
          type="submit"
          disabled={!raw.trim()}
          className="min-h-[36px] rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-3 text-xs font-medium disabled:opacity-40 tactile-press shrink-0"
        >
          Add
        </button>
      </div>

      {parsed && (parsed.dueDate || parsed.estimatedMinutes || parsed.priority || parsed.projectName || parsed.tagNames.length > 0) && (
        <div className="flex flex-wrap gap-1.5 text-[11px] text-[var(--ink-secondary)]">
          {parsed.dueDate && (
            <span className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] bg-[var(--surface-2)] px-2 py-0.5">
              <Calendar className="w-3 h-3" /> {parsed.dueDate}
            </span>
          )}
          {parsed.estimatedMinutes && (
            <span className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] bg-[var(--surface-2)] px-2 py-0.5 tabular-nums">
              <Clock className="w-3 h-3" /> {parsed.estimatedMinutes}m
            </span>
          )}
          {parsed.priority && (
            <span className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] bg-[var(--accent-soft)] text-[var(--accent)] px-2 py-0.5">
              <Flag className="w-3 h-3" /> P{parsed.priority}
            </span>
          )}
          {parsed.projectName && (
            <span className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] bg-[var(--surface-2)] px-2 py-0.5">
              <Folder className="w-3 h-3" /> @{parsed.projectName}
            </span>
          )}
          {parsed.tagNames.map((t) => (
            <span key={t} className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] bg-[var(--surface-2)] px-2 py-0.5">
              <Hash className="w-3 h-3" /> {t}
            </span>
          ))}
        </div>
      )}
    </form>
  );
}
