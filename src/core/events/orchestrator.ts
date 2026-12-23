import type { FocusSession } from '../db/types';
import { getAllEncrypted, putEncrypted } from '../db/vaultDb';
import { eventBus } from './eventBus';
import { getPlatformBridge } from '../../platform/PlatformBridge';
import { toLocalDateKey } from '../utils/dateKeys';
import { useCalendarStore } from '../../stores/useCalendarStore';
import { useHabitStore } from '../../stores/useHabitStore';
import { useFocusStore } from '../../stores/useFocusStore';
import { useTaskStore } from '../../stores/useTaskStore';
import { useNoteStore } from '../../stores/useNoteStore';
import { useUiStore } from '../../stores/useUiStore';
import { syncReviewToNote } from '../review/syncReviewNote';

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

  const unsubResync = eventBus.on('reminders:resync_needed', () => {
    void useCalendarStore.getState().resyncNotifications();
  });

  const unsubTaskUpdated = eventBus.on('task:updated', ({ changedFields }) => {
    if (changedFields.some((f) => f === 'scheduledStart' || f === 'dueDate' || f === 'status')) {
      void useCalendarStore.getState().resyncNotifications();
    }
  });

  let unsubNotifActions = () => {};
  let disposed = false;
  void getPlatformBridge().then((bridge) => {
    if (disposed) return;
    unsubNotifActions = bridge.notifications.onActionTriggered((action, payload) => {
      if (action === 'complete') {
        if (payload.entityType === 'task') {
          const task = useTaskStore.getState().tasks.find((t) => t.id === payload.entityId);
          if (task && task.status !== 'done') {
            void useTaskStore.getState().toggleTaskDone(task.id);
          }
        } else if (payload.entityType === 'habit') {
          void useHabitStore.getState().toggleBinaryHabit(payload.entityId as `hab_${string}`, toLocalDateKey());
        }
        void useCalendarStore.getState().dismissReminder(payload.reminderId as `rem_${string}`);
      } else if (action === 'snooze_15m') {
        void useCalendarStore.getState().snoozeReminder(payload.reminderId as `rem_${string}`, 15);
      } else if (action === 'start_focus') {
        if (payload.entityType === 'task') {
          useFocusStore.getState().startSession({ mode: 'pomodoro', linkedTaskId: payload.entityId as `tsk_${string}` });
          eventBus.emit('nav:jump_to_entity', { entityType: 'focus', entityId: payload.entityId });
          useUiStore.getState().setActiveRoute('focus');
        } else if (payload.entityType === 'habit') {
          useHabitStore.getState().requestFocusForHabit(payload.entityId as `hab_${string}`);
        }
      }
    });
  });

  let midnightTimer = 0;
  const scheduleNextMidnight = () => {
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5).getTime();
    midnightTimer = window.setTimeout(() => {
      if (disposed) return;
      void useCalendarStore.getState().resyncNotifications();
      scheduleNextMidnight();
    }, Math.max(1000, nextMidnight - Date.now()));
  };
  scheduleNextMidnight();

  const unsubJump = eventBus.on('nav:jump_to_entity', ({ entityType, entityId, openInSplitPane }) => {
    const ui = useUiStore.getState();
    if (entityType === 'note') {
      useNoteStore.getState().openNote(entityId as `not_${string}`);
      if (openInSplitPane) {
        ui.setSecondaryRoute('notes');
      } else {
        ui.setActiveRoute('notes');
      }
    } else if (entityType === 'task' || entityType === 'project') {
      ui.setActiveRoute('tasks');
    } else if (entityType === 'habit') {
      ui.setActiveRoute('habits');
    } else if (entityType === 'calendar') {
      ui.setActiveRoute('calendar');
    } else if (entityType === 'focus') {
      ui.setActiveRoute('focus');
    }
  });

  const unsubReviewDaily = eventBus.on('review:daily_submitted', ({ reviewId }) => {
    const dek = getDek();
    if (!dek) return;
    void syncReviewToNote(dek, reviewId);
  });

  const unsubReviewWeekly = eventBus.on('review:weekly_submitted', ({ reviewId }) => {
    const dek = getDek();
    if (!dek) return;
    void syncReviewToNote(dek, reviewId);
  });

  const unsubReviewMonthly = eventBus.on('review:monthly_submitted', ({ reviewId }) => {
    const dek = getDek();
    if (!dek) return;
    void syncReviewToNote(dek, reviewId);
  });

  return () => {
    disposed = true;
    window.clearTimeout(midnightTimer);
    unsubProject();
    unsubTask();
    unsubFocus();
    unsubHabitFocus();
    unsubResync();
    unsubTaskUpdated();
    unsubNotifActions();
    unsubJump();
    unsubReviewDaily();
    unsubReviewWeekly();
    unsubReviewMonthly();
  };
}
