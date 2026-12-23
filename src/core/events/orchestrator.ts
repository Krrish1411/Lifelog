import type { FocusSession } from '../db/types';
import { getAllEncrypted, putEncrypted } from '../db/vaultDb';
import { eventBus } from './eventBus';
import { useHabitStore } from '../../stores/useHabitStore';
import { useFocusStore } from '../../stores/useFocusStore';
import { useTaskStore } from '../../stores/useTaskStore';
import { useUiStore } from '../../stores/useUiStore';

function toDeletedSnapshot(label: string): string {
  return label.startsWith('Deleted_') ? label : `Deleted_${label}`;
}

export async function rewriteFocusSnapshotsForProject(
  dek: CryptoKey,
  projectId: `prj_${string}`,
  originalName: string,
): Promise<number> {
  const sessions = await getAllEncrypted<FocusSession>(dek, 'focus_sessions', true);
  let rewritten = 0;
  for (const session of sessions) {
    if (session.linkedProjectId !== projectId) continue;
    const next: FocusSession = {
      ...session,
      linkedProjectId: null,
      projectSnapshotName: toDeletedSnapshot(originalName),
      updatedAt: Date.now(),
    };
    await putEncrypted(dek, 'focus_sessions', next);
    rewritten++;
  }
  return rewritten;
}

export async function rewriteFocusSnapshotsForTask(
  dek: CryptoKey,
  taskId: `tsk_${string}`,
  originalTitle: string,
): Promise<number> {
  const sessions = await getAllEncrypted<FocusSession>(dek, 'focus_sessions', true);
  let rewritten = 0;
  for (const session of sessions) {
    if (session.linkedTaskId !== taskId) continue;
    const next: FocusSession = {
      ...session,
      linkedTaskId: null,
      taskSnapshotTitle: toDeletedSnapshot(originalTitle),
      updatedAt: Date.now(),
    };
    await putEncrypted(dek, 'focus_sessions', next);
    rewritten++;
  }
  return rewritten;
}

/**
 * Starts the centralized cross-OS Event Bus listener hub.
 * Preserves historical Focus Sessions on delete, credits linked tasks/habits,
 * and launches Focus OS when requested from Habit OS.
 */
export function initOrchestrator(getDek: () => CryptoKey | null): () => void {
  const unsubProject = eventBus.on('project:deleted', ({ projectId, originalName }) => {
    const dek = getDek();
    if (!dek) return;
    void rewriteFocusSnapshotsForProject(dek, projectId, originalName);
  });

  const unsubTask = eventBus.on('task:deleted', ({ taskId, originalTitle }) => {
    const dek = getDek();
    if (!dek) return;
    void rewriteFocusSnapshotsForTask(dek, taskId, originalTitle);
  });

  const unsubFocus = eventBus.on('focus:completed', ({ sessionId, linkedTaskId, linkedHabitId, netWorkSec, dateKey }) => {
    if (netWorkSec <= 0) return;
    if (linkedTaskId) {
      const task = useTaskStore.getState().tasks.find((t) => t.id === linkedTaskId);
      if (task) {
        void useTaskStore
          .getState()
          .updateTask(task.id, { actualFocusSeconds: task.actualFocusSeconds + netWorkSec }, false);
      }
    }
    if (linkedHabitId) {
      const minutes = Math.round((netWorkSec / 60) * 10) / 10;
      void useHabitStore.getState().logDurationHabit(linkedHabitId, dateKey, minutes, sessionId);
    }
  });

  const unsubHabitFocus = eventBus.on('habit:start_focus_requested', ({ habitId, targetMinutes }) => {
    useFocusStore.getState().startSession({
      mode: 'countdown',
      linkedHabitId: habitId,
      targetWorkSec: Math.max(60, Math.round(targetMinutes * 60)),
    });
    useUiStore.getState().setActiveRoute('focus');
  });

  return () => {
    unsubProject();
    unsubTask();
    unsubFocus();
    unsubHabitFocus();
  };
}
