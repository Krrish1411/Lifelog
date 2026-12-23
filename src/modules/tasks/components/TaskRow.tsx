import { useState, type FormEvent } from 'react';
import { ChevronDown, ChevronRight, Clock, Play, Plus, Trash2 } from 'lucide-react';
import type { Task } from '../../../core/db/types';
import { computeEffectiveEstimateMinutes, getBlockedState, getChildTasks } from '../../../core/tasks/taskSelectors';
import { eventBus } from '../../../core/events/eventBus';
import { useFeatureFlag } from '../../../stores/useSettingsStore';
import { useTaskStore } from '../../../stores/useTaskStore';
import { useFocusStore } from '../../../stores/useFocusStore';
import { useUiStore } from '../../../stores/useUiStore';

interface TaskRowProps {
  task: Task;
  allTasks: Task[];
  onSelect: (taskId: `tsk_${string}`) => void;
  isMit?: boolean;
}

const PRIORITY_CLASS: Record<number, string> = {
  1: 'border-[var(--status-danger)] text-[var(--status-danger)]',
  2: 'border-[var(--status-warning)] text-[var(--status-warning)]',
  3: 'border-[var(--accent)] text-[var(--accent)]',
  4: 'border-[var(--border-subtle)] text-[var(--ink-muted)]',
};

const STATUS_LABEL: Record<Task['status'], string> = {
  inbox: 'Inbox',
  todo: 'To Do',
  in_progress: 'In Progress',
  waiting: 'Waiting',
  done: 'Done',
  cancelled: 'Cancelled',
};

export function TaskRow({ task, allTasks, onSelect, isMit = false }: TaskRowProps) {
  const [expanded, setExpanded] = useState(false);
  const [addingSub, setAddingSub] = useState(false);
  const [subTitle, setSubTitle] = useState('');

  const showProStatuses = useFeatureFlag('tasks.proStatuses');
  const allowMicroSteps = useFeatureFlag('tasks.microStepsLevel2');
  const autoCompletePrompt = useFeatureFlag('tasks.autoCompleteParentPrompt');

  const toggleDone = useTaskStore((s) => s.toggleTaskDone);
  const addTask = useTaskStore((s) => s.addTask);
  const softDeleteTask = useTaskStore((s) => s.softDeleteTask);
  const pushToast = useUiStore((s) => s.pushToast);
  const setActiveRoute = useUiStore((s) => s.setActiveRoute);

  const children = getChildTasks(task.id, allTasks);
  const effectiveEst = computeEffectiveEstimateMinutes(task, allTasks);
  const blocked = getBlockedState(task, allTasks);
  const isDone = task.status === 'done';
  const canAddChild = task.depth === 0 || (task.depth === 1 && allowMicroSteps);

  const handleToggle = async () => {
    const res = await toggleDone(task.id);
    if (!autoCompletePrompt) return;
    if (res.allSiblingsDone && res.parentId) {
      const parentId = res.parentId;
      pushToast(
        {
          message: 'All subtasks done — complete parent?',
          tone: 'success',
          actionLabel: 'Complete',
          onAction: () => {
            void toggleDone(parentId);
          },
        },
        6500,
      );
      return;
    }
    const openChildren = children.filter((c) => c.status !== 'done' && c.status !== 'cancelled');
    if (res.completed && openChildren.length > 0) {
      pushToast(
        {
          message: `Complete ${openChildren.length} open subtask${openChildren.length > 1 ? 's' : ''} too?`,
          tone: 'info',
          actionLabel: 'Complete all',
          onAction: () => {
            for (const child of openChildren) {
              void toggleDone(child.id);
            }
          },
        },
        6500,
      );
    }
  };

  const handleAddChild = async (e: FormEvent) => {
    e.preventDefault();
    if (!subTitle.trim() || task.depth >= 2) return;
    await addTask({ title: subTitle.trim(), parentId: task.id, status: 'todo' });
    setSubTitle('');
    setAddingSub(false);
    setExpanded(true);
  };

  return (
    <div className={task.depth > 0 ? 'ml-6 border-l border-[var(--border-subtle)] pl-2.5' : ''}>
      <div className="group flex items-start gap-2.5 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-3 py-2.5 hover:border-[var(--border-strong)] transition-colors duration-150">
        <button
          type="button"
          onClick={() => void handleToggle()}
          aria-label={isDone ? `Mark "${task.title}" incomplete` : `Complete "${task.title}"`}
          className={`mt-0.5 w-5 h-5 shrink-0 rounded-[6px] border-2 flex items-center justify-center transition-colors duration-150 ${
            isDone ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-ink)]' : PRIORITY_CLASS[task.priority]
          }`}
        >
          {isDone && (
            <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M3 8.5L6.5 12L13 4.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </button>

        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => onSelect(task.id)}
              className={`text-left text-sm font-medium min-w-0 break-words ${isDone ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink-primary)]'}`}
            >
              {task.title}
            </button>
            {isMit && !isDone && (
              <span className="rounded-[var(--radius-pill)] bg-[var(--accent-soft)] text-[var(--accent)] px-1.5 py-0.5 text-[10px] font-semibold">MIT</span>
            )}
            {blocked.isBlocked && (
              <span className="rounded-[var(--radius-pill)] bg-[var(--surface-2)] text-[var(--status-warning)] px-1.5 py-0.5 text-[10px] font-medium">
                Blocked ({blocked.blockingTaskIds.length})
              </span>
            )}
          </div>

          <div className="flex items-center flex-wrap gap-2 text-[11px] text-[var(--ink-muted)]">
            <span className={`font-semibold ${task.priority === 1 ? 'text-[var(--status-danger)]' : task.priority === 2 ? 'text-[var(--status-warning)]' : ''}`}>
              P{task.priority}
            </span>
            {showProStatuses && (
              <span className="rounded-[var(--radius-pill)] bg-[var(--surface-2)] px-1.5 py-0.5">{STATUS_LABEL[task.status]}</span>
            )}
            {task.dueDate && <span className="tabular-nums">{task.dueDate}</span>}
            {(effectiveEst !== null || task.actualFocusSeconds > 0) && (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="w-3 h-3" />
                {effectiveEst ?? 0}m{task.actualFocusSeconds > 0 ? ` / ${Math.round(task.actualFocusSeconds / 60)}m` : ''}
              </span>
            )}
            {children.length > 0 && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-0.5 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                <span className="tabular-nums">{children.filter((c) => c.status === 'done').length}/{children.length}</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {canAddChild && (
            <button
              type="button"
              onClick={() => {
                setExpanded(true);
                setAddingSub((v) => !v);
              }}
              aria-label={task.depth === 1 ? 'Add micro-step' : 'Add subtask'}
              title={task.depth === 1 ? 'Add micro-step' : 'Add subtask'}
              className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-[var(--radius-input)] text-[var(--ink-muted)] hover:bg-[var(--surface-2)]"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              useFocusStore.getState().startSession({ mode: 'pomodoro', linkedTaskId: task.id });
              eventBus.emit('nav:jump_to_entity', { entityType: 'focus', entityId: task.id });
              setActiveRoute('focus');
            }}
            aria-label={`Start focus for "${task.title}"`}
            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-[var(--radius-input)] text-[var(--ink-muted)] hover:text-[var(--accent)] hover:bg-[var(--surface-2)]"
          >
            <Play className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void softDeleteTask(task.id)}
            aria-label={`Delete "${task.title}"`}
            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-[var(--radius-input)] text-[var(--ink-muted)] hover:text-[var(--status-danger)] hover:bg-[var(--surface-2)]"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {addingSub && canAddChild && (
        <form onSubmit={(e) => void handleAddChild(e)} className="mt-1.5 ml-6 flex items-center gap-1.5">
          <input
            type="text"
            autoFocus
            value={subTitle}
            onChange={(e) => setSubTitle(e.target.value)}
            placeholder={task.depth === 1 ? 'Add micro-step...' : 'Add subtask...'}
            className="flex-1 min-w-0 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
          />
          <button type="submit" className="rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-2.5 py-1.5 text-xs font-medium">
            Add
          </button>
        </form>
      )}

      {expanded && children.length > 0 && (
        <div className="mt-1.5 space-y-1.5">
          {children.map((child) => (
            <TaskRow key={child.id} task={child} allTasks={allTasks} onSelect={onSelect} />
          ))}
        </div>
      )}
    </div>
  );
}
