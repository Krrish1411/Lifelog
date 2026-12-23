import { beforeEach, describe, expect, it } from 'vitest';
import type { FocusSession, Section, Task } from '../../db/types';
import { getAllEncrypted, getEncrypted, getVaultDb, putEncrypted } from '../../db/vaultDb';
import { eventBus } from '../eventBus';
import { rewriteFocusSnapshotsForProject } from '../orchestrator';
import { useTaskStore } from '../../../stores/useTaskStore';
import { useVaultStore } from '../../../stores/useVaultStore';

describe('Safe 2-Option Project Delete & Snapshot Preservation', () => {
  beforeEach(async () => {
    eventBus.clearAll();
    const db = await getVaultDb();
    await db.clear('vault_meta');
    await db.clear('settings');
    await db.clear('projects');
    await db.clear('sections');
    await db.clear('tasks');
    await db.clear('focus_sessions');
    useTaskStore.getState().resetInMemory();
    await useVaultStore.getState().createVaultWithoutPassword();
  });

  async function seedFocusSession(projectId: `prj_${string}`, projectName: string): Promise<FocusSession> {
    const dek = useVaultStore.getState().dek!;
    const now = Date.now();
    const session: FocusSession = {
      id: 'foc_hist_1',
      schemaVersion: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      mode: 'pomodoro',
      startedAt: now - 1500_000,
      endedAt: now,
      dateKey: '2026-06-15',
      linkedTaskId: null,
      linkedProjectId: projectId,
      linkedHabitId: null,
      taskSnapshotTitle: null,
      projectSnapshotName: projectName,
      tagIds: [],
      targetWorkSec: 1500,
      netWorkSec: 1500,
      totalPauseSec: 0,
      totalBreakSec: 0,
      pauseEvents: [],
      breakEvents: [],
      overtimeSec: 0,
      completed: true,
      aborted: false,
      manualEntry: false,
      flowRating: null,
    };
    await putEncrypted(dek, 'focus_sessions', session);
    return session;
  }

  it('move_to_inbox keeps tasks alive in inbox and rewrites FocusSession snapshot', async () => {
    const dek = useVaultStore.getState().dek!;
    const project = await useTaskStore.getState().addProject('Client Alpha');
    const section = await useTaskStore.getState().addSection(project.id, 'Backlog');
    const task = await useTaskStore.getState().addTask({
      title: 'Send invoice',
      projectId: project.id,
      status: 'todo',
    });
    const session = await seedFocusSession(project.id, project.name);

    await useTaskStore.getState().deleteProject(project.id, 'move_to_inbox');
    await rewriteFocusSnapshotsForProject(dek, project.id, project.name);

    const storedSection = await getEncrypted<Section>(dek, 'sections', section.id);
    expect(storedSection?.deletedAt).not.toBeNull();

    const storedTask = await getEncrypted<Task>(dek, 'tasks', task!.id);
    expect(storedTask?.deletedAt).toBeNull();
    expect(storedTask?.projectId).toBeNull();
    expect(storedTask?.status).toBe('inbox');

    const storedSessions = await getAllEncrypted<FocusSession>(dek, 'focus_sessions', true);
    expect(storedSessions).toHaveLength(1);
    expect(storedSessions[0].id).toBe(session.id);
    expect(storedSessions[0].linkedProjectId).toBeNull();
    expect(storedSessions[0].projectSnapshotName).toBe('Deleted_Client Alpha');
  });

  it('trash_tasks soft-deletes tasks and STILL preserves FocusSession snapshot', async () => {
    const dek = useVaultStore.getState().dek!;
    const project = await useTaskStore.getState().addProject('Beta Launch');
    const task = await useTaskStore.getState().addTask({
      title: 'Draft changelog',
      projectId: project.id,
      status: 'todo',
    });
    await seedFocusSession(project.id, project.name);

    await useTaskStore.getState().deleteProject(project.id, 'trash_tasks');
    await rewriteFocusSnapshotsForProject(dek, project.id, project.name);

    const storedTask = await getEncrypted<Task>(dek, 'tasks', task!.id);
    expect(storedTask?.deletedAt).not.toBeNull();

    const storedSessions = await getAllEncrypted<FocusSession>(dek, 'focus_sessions', true);
    expect(storedSessions).toHaveLength(1);
    expect(storedSessions[0].deletedAt).toBeNull();
    expect(storedSessions[0].projectSnapshotName).toBe('Deleted_Beta Launch');
  });

  it('does not double-prefix Deleted_ on already-prefixed snapshot labels', async () => {
    const dek = useVaultStore.getState().dek!;
    const project = await useTaskStore.getState().addProject('Client Alpha');
    await seedFocusSession(project.id, project.name);

    await rewriteFocusSnapshotsForProject(dek, project.id, 'Deleted_Client Alpha');

    const storedSessions = await getAllEncrypted<FocusSession>(dek, 'focus_sessions', true);
    expect(storedSessions[0].projectSnapshotName).toBe('Deleted_Client Alpha');
  });
});
