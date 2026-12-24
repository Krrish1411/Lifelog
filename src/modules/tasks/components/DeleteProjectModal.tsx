import { AlertTriangle, X } from 'lucide-react';
import type { Project } from '../../../core/db/types';
import { HoldToConfirmButton } from '../../../components/common/HoldToConfirmButton';

interface DeleteProjectModalProps {
  project: Project | null;
  taskCount: number;
  onCancel: () => void;
  onConfirm: (projectId: `prj_${string}`, strategy: 'move_to_inbox' | 'trash_tasks') => void;
}

export function DeleteProjectModal({
  project,
  taskCount,
  onCancel,
  onConfirm,
}: DeleteProjectModalProps) {
  if (!project) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-project-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[96%] overflow-y-auto rounded-[var(--radius-modal)] border border-[var(--border-subtle)] bg-[var(--surface-1)] shadow-[var(--shadow-modal)] animate-modal-enter p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-[var(--status-warning)] shrink-0" />
            <h2 id="delete-project-title" className="text-base font-semibold">
              Delete &ldquo;{project.name}&rdquo;?
            </h2>
          </div>
          <button
            type="button"
            aria-label="Cancel"
            onClick={onCancel}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[var(--radius-input)] text-[var(--ink-secondary)] hover:bg-[var(--surface-2)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
          This project has <strong className="tabular-nums">{taskCount}</strong> active task{taskCount === 1 ? '' : 's'}.
          Historical Focus Sessions are <strong>never deleted</strong> — they will be preserved as{' '}
          <span className="font-mono">Deleted_{project.name}</span>.
        </p>

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={() => onConfirm(project.id, 'move_to_inbox')}
            className="w-full rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-4 py-2.5 text-sm font-medium tactile-press"
          >
            Delete Project &amp; Move Tasks to Inbox
          </button>

          <HoldToConfirmButton
            label="Delete Project & Move All Tasks to Trash"
            onConfirm={() => onConfirm(project.id, 'trash_tasks')}
            className="w-full"
          />

          <button
            type="button"
            onClick={onCancel}
            className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-2)]"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
