import type { FocusSession } from '../db/types';
import { getAllEncrypted, putEncrypted } from '../db/vaultDb';
import { eventBus } from './eventBus';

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
      projectSnapshotName: `Deleted_${originalName}`,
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
      taskSnapshotTitle: `Deleted_${originalTitle}`,
      updatedAt: Date.now(),
    };
    await putEncrypted(dek, 'focus_sessions', next);
    rewritten++;
  }
  return rewritten;
}

/**
 * Starts the centralized cross-OS Event Bus listener hub.
 * Preserves historical Focus Sessions when Projects or Tasks are deleted.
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

  return () => {
    unsubProject();
    unsubTask();
  };
}
