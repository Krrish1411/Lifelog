import { useState, type FocusEvent } from 'react';
import { Link2, Trash2, X } from 'lucide-react';
import type { EnergyLevel, RecurrenceRule, Task, TaskPriority, TaskStatus } from '../../../core/db/types';
import { computeEffectiveEstimateMinutes, wouldCreateDependencyCycle } from '../../../core/tasks/taskSelectors';
import { useFeatureFlag } from '../../../stores/useSettingsStore';
import { useTaskStore } from '../../../stores/useTaskStore';
import { useUiStore } from '../../../stores/useUiStore';
import { RemindersListEditor } from '../../calendar/components/RemindersListEditor';

interface TaskDetailDrawerProps {
  taskId: `tsk_${string}` | null;
  onClose: () => void;
}

const scrollFieldIntoView = (e: FocusEvent<HTMLElement>) => {
  e.target.scrollIntoView?.({ block: 'nearest' });
};
function toLocalDt(ms: number | null): string {
  if (ms === null) return '';
  const d = new Date(ms), p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
export function TaskDetailDrawer({ taskId, onClose }: TaskDetailDrawerProps) {
  const tasks = useTaskStore((s) => s.tasks);
  const projects = useTaskStore((s) => s.projects);
  const sections = useTaskStore((s) => s.sections);
  const tags = useTaskStore((s) => s.tags);
  const updateTask = useTaskStore((s) => s.updateTask);
  const scheduleTask = useTaskStore((s) => s.scheduleTask);
  const ensureTag = useTaskStore((s) => s.ensureTag);
  const softDeleteTask = useTaskStore((s) => s.softDeleteTask);
  const pushToast = useUiStore((s) => s.pushToast);

  const showDeps = useFeatureFlag('tasks.dependencies');
  const showEnergy = useFeatureFlag('tasks.energyTags');

  const [newTag, setNewTag] = useState('');
  const [selectedDep, setSelectedDep] = useState<string>('');

  const task = taskId ? tasks.find((t) => t.id === taskId) : null;
  if (!task) return null;

  const effectiveEst = computeEffectiveEstimateMinutes(task, tasks);
  const projectSections = task.projectId ? sections.filter((s) => s.projectId === task.projectId) : [];
  const candidateDeps = tasks.filter((t) => t.id !== task.id && t.deletedAt === null && !task.blockedBy.includes(t.id));

  const patch = (next: Partial<Task>) => {
    void updateTask(task.id, next);
  };

  const handleAddDep = () => {
    if (!selectedDep) return;
    const depId = selectedDep as `tsk_${string}`;
    if (wouldCreateDependencyCycle(task.id, depId, tasks)) {
      pushToast({ message: 'Circular dependency blocked.', tone: 'danger' });
      return;
    }
    patch({ blockedBy: [...task.blockedBy, depId] });
    setSelectedDep('');
  };

  const handleAddTag = async () => {
    if (!newTag.trim()) return;
    const tag = await ensureTag(newTag);
    if (!task.tagIds.includes(tag.id)) {
      patch({ tagIds: [...task.tagIds, tag.id] });
    }
    setNewTag('');
  };

  const setRecurrenceUnit = (unit: '' | RecurrenceRule['unit']) => {
    if (!unit) {
      patch({ recurrence: null });
      return;
    }
    patch({
      recurrence: {
        mode: task.recurrence?.mode ?? 'fixed',
        unit,
        interval: task.recurrence?.interval ?? 1,
        endDate: task.recurrence?.endDate ?? null,
      },
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end bg-black/40" onClick={onClose}>
      <aside
        onClick={(e) => e.stopPropagation()}
        className="w-full md:w-[420px] max-h-[96%] md:max-h-full overflow-y-auto rounded-t-[var(--radius-modal)] md:rounded-none md:border-l border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">Task Details</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Delete task"
              onClick={() => {
                void softDeleteTask(task.id);
                onClose();
              }}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[var(--radius-input)] text-[var(--status-danger)] hover:bg-[var(--surface-2)]"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Close drawer"
              onClick={onClose}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[var(--radius-input)] text-[var(--ink-secondary)] hover:bg-[var(--surface-2)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <input
          type="text"
          value={task.title}
          onFocus={scrollFieldIntoView}
          onChange={(e) => patch({ title: e.target.value })}
          className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 text-sm font-semibold outline-none focus:border-[var(--accent)]"
        />

        <textarea
          rows={4}
          value={task.descriptionMd}
          onFocus={scrollFieldIntoView}
          onChange={(e) => patch({ descriptionMd: e.target.value })}
          placeholder="Notes / Markdown description..."
          className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 text-xs outline-none focus:border-[var(--accent)]"
        />

        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <label className="space-y-1">
            <span className="text-[var(--ink-muted)]">Status</span>
            <select
              value={task.status}
              onChange={(e) => patch({ status: e.target.value as TaskStatus, completedAt: e.target.value === 'done' ? Date.now() : null })}
              className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2"
            >
              <option value="inbox">Inbox</option>
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="waiting">Waiting</option>
              <option value="done">Done</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[var(--ink-muted)]">Priority</span>
            <select
              value={task.priority}
              onChange={(e) => patch({ priority: Number(e.target.value) as TaskPriority })}
              className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2"
            >
              <option value={1}>P1 — Critical</option>
              <option value={2}>P2 — High</option>
              <option value={3}>P3 — Medium</option>
              <option value={4}>P4 — Normal</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[var(--ink-muted)]">Project</span>
            <select
              value={task.projectId ?? ''}
              onChange={(e) => patch({ projectId: (e.target.value || null) as `prj_${string}` | null, sectionId: null })}
              className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2"
            >
              <option value="">No project</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[var(--ink-muted)]">Section</span>
            <select
              value={task.sectionId ?? ''}
              disabled={!task.projectId}
              onChange={(e) => patch({ sectionId: (e.target.value || null) as `sec_${string}` | null })}
              className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2 disabled:opacity-50"
            >
              <option value="">No section</option>
              {projectSections.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[var(--ink-muted)]">Due date</span>
            <input
              type="date"
              value={task.dueDate ?? ''}
              onFocus={scrollFieldIntoView}
              onChange={(e) => patch({ dueDate: e.target.value || null })}
              className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--ink-muted)]">Estimate (min)</span>
            <input
              type="number"
              min={0}
              value={task.estimatedMinutes ?? ''}
              placeholder={effectiveEst !== null ? String(effectiveEst) : 'Auto'}
              onFocus={scrollFieldIntoView}
              onChange={(e) => patch({ estimatedMinutes: e.target.value === '' ? null : Number(e.target.value), estimateIsManualOverride: true })}
              className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2 tabular-nums"
            />
          </label>
        </div>

        <label className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
          <input
            type="checkbox"
            checked={task.estimateIsManualOverride}
            onChange={(e) => patch({ estimateIsManualOverride: e.target.checked })}
            className="accent-[var(--accent)]"
          />
          <span>Manual estimate override (effective: {effectiveEst ?? 0}m)</span>
        </label>

        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <label className="space-y-1">
            <span className="text-[var(--ink-muted)]">Recurrence</span>
            <select
              value={task.recurrence?.unit ?? ''}
              onChange={(e) => setRecurrenceUnit(e.target.value as '' | RecurrenceRule['unit'])}
              className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2"
            >
              <option value="">None</option>
              <option value="day">Daily</option>
              <option value="week">Weekly</option>
              <option value="month">Monthly</option>
              <option value="year">Yearly</option>
            </select>
          </label>
          {showEnergy && (
            <label className="space-y-1">
              <span className="text-[var(--ink-muted)]">Energy level</span>
              <select
                value={task.energyLevel ?? ''}
                onChange={(e) => patch({ energyLevel: (e.target.value || null) as EnergyLevel | null })}
                className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2"
              >
                <option value="">Any</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>
          )}
        </div>

        {showDeps && (
          <div className="space-y-2 text-xs border-t border-[var(--border-subtle)] pt-3">
            <div className="font-semibold text-[var(--ink-secondary)] flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5" />
              <span>Blocked By</span>
            </div>
            <div className="flex gap-1.5">
              <select
                value={selectedDep}
                onChange={(e) => setSelectedDep(e.target.value)}
                className="flex-1 min-w-0 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2 py-1.5"
              >
                <option value="">Select prerequisite...</option>
                {candidateDeps.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
              <button type="button" onClick={handleAddDep} className="rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-3 py-1.5 font-medium">
                Link
              </button>
            </div>
            {task.blockedBy.map((depId) => {
              const dep = tasks.find((t) => t.id === depId);
              return (
                <div key={depId} className="flex items-center justify-between rounded bg-[var(--surface-2)] px-2 py-1">
                  <span className="truncate">{dep?.title ?? depId}</span>
                  <button type="button" onClick={() => patch({ blockedBy: task.blockedBy.filter((id) => id !== depId) })} className="text-[var(--ink-muted)] hover:text-[var(--status-danger)]">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <div className="space-y-2 text-xs border-t border-[var(--border-subtle)] pt-3">
          <span className="font-semibold text-[var(--ink-secondary)]">Tags</span>
          <div className="flex flex-wrap gap-1.5">
            {task.tagIds.map((tagId) => {
              const tag = tags.find((t) => t.id === tagId);
              return (
                <button
                  key={tagId}
                  type="button"
                  onClick={() => patch({ tagIds: task.tagIds.filter((id) => id !== tagId) })}
                  className="rounded-[var(--radius-pill)] bg-[var(--surface-2)] px-2 py-0.5 text-[11px]"
                >
                  #{tag?.displayName ?? tagId} ×
                </button>
              );
            })}
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={newTag}
              onFocus={scrollFieldIntoView}
              onChange={(e) => setNewTag(e.target.value)}
              placeholder="Add tag..."
              className="flex-1 min-w-0 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-1.5"
            />
            <button type="button" onClick={() => void handleAddTag()} className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-3 py-1.5 font-medium">
              Add
            </button>
          </div>
        </div>

        <div className="space-y-1.5 text-xs border-t border-[var(--border-subtle)] pt-3">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[var(--ink-secondary)]">Time Block</span>
            {task.scheduledStart !== null && (
              <button type="button" onClick={() => void scheduleTask(task.id, null, null)} className="text-[11px] text-[var(--status-danger)] hover:underline">Unschedule</button>
            )}
          </div>
          <input type="datetime-local" aria-label="Scheduled start" value={toLocalDt(task.scheduledStart)} className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-1.5 tabular-nums" onChange={(e) => {
            const start = e.target.value ? new Date(e.target.value).getTime() : null;
            if (start === null || !Number.isFinite(start)) return;
            const dur = task.scheduledStart && task.scheduledEnd ? Math.max(5 * 60_000, task.scheduledEnd - task.scheduledStart) : (task.estimatedMinutes ?? 30) * 60_000;
            void scheduleTask(task.id, start, start + dur);
          }} />
        </div>
        <RemindersListEditor entityType="task" entityId={task.id} anchorMs={task.scheduledStart ?? (task.dueDate ? new Date(`${task.dueDate}T09:00:00`).getTime() : null)} defaultLabel={task.title} />

        <div className="text-[11px] text-[var(--ink-muted)] border-t border-[var(--border-subtle)] pt-3">
          Linked Notes backlinks slot — connects automatically in Phase 06 (Notes OS).
        </div>
      </aside>
    </div>
  );
}
