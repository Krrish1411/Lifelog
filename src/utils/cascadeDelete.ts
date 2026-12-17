import type { State } from "../types";
import { LIFE_LOG_PROJECT_ID } from "../types";

export interface CascadeCleanupResult {
  state: State;
  deletedNoteIds: Set<string>;
  deletedTaskIds: Set<string>;
  deletedProjectIds: Set<string>;
  deletedFolderIds: Set<string>;
  deletedHabitIds: Set<string>;
  removedAttachmentIds: string[];
}

/**
 * Ensures deletes across Notes, Tasks, Folders, Projects, and Habits never leave
 * dangling references, orphaned notes, or running timers tied to deleted tasks.
 */
export function applyCascadeCleanup(
  prevState: State,
  nextState: State,
  now = Date.now()
): CascadeCleanupResult {
  const deletedNoteIds = new Set<string>();
  const deletedTaskIds = new Set<string>();
  const deletedProjectIds = new Set<string>();
  const deletedFolderIds = new Set<string>();
  const deletedHabitIds = new Set<string>();
  const removedAttachmentIds: string[] = [];

  let deleted = nextState.deleted
    ? {
        ...(nextState.deleted.notes ? { notes: { ...nextState.deleted.notes } } : {}),
        ...(nextState.deleted.tasks ? { tasks: { ...nextState.deleted.tasks } } : {}),
        ...(nextState.deleted.projects ? { projects: { ...nextState.deleted.projects } } : {}),
        ...(nextState.deleted.habits ? { habits: { ...nextState.deleted.habits } } : {}),
      }
    : undefined;

  if (prevState.notes && nextState.notes) {
    const nextIds = new Set(nextState.notes.map((n) => n.id));
    for (const oldN of prevState.notes) {
      if (!nextIds.has(oldN.id)) {
        deletedNoteIds.add(oldN.id);
        if (!deleted) deleted = {};
        if (!deleted.notes) deleted.notes = {};
        deleted.notes[oldN.id] = now;
        if (oldN.attachments && oldN.attachments.length > 0) {
          for (const att of oldN.attachments) {
            removedAttachmentIds.push(att.id);
          }
        }
      }
    }
  }

  if (prevState.tasks && nextState.tasks) {
    const nextIds = new Set(nextState.tasks.map((t) => t.id));
    for (const oldT of prevState.tasks) {
      if (!nextIds.has(oldT.id)) {
        deletedTaskIds.add(oldT.id);
        if (!deleted) deleted = {};
        if (!deleted.tasks) deleted.tasks = {};
        deleted.tasks[oldT.id] = now;
      }
    }
  }

  if (prevState.projects && nextState.projects) {
    const nextIds = new Set(nextState.projects.map((p) => p.id));
    for (const oldP of prevState.projects) {
      if (!nextIds.has(oldP.id)) {
        deletedProjectIds.add(oldP.id);
        if (!deleted) deleted = {};
        if (!deleted.projects) deleted.projects = {};
        deleted.projects[oldP.id] = now;
      }
    }
  }

  if (prevState.folders && nextState.folders) {
    const nextIds = new Set(nextState.folders.map((f) => f.id));
    for (const oldF of prevState.folders) {
      if (!nextIds.has(oldF.id)) {
        deletedFolderIds.add(oldF.id);
      }
    }
  }

  if (prevState.habits && nextState.habits) {
    const nextIds = new Set(nextState.habits.map((h) => h.id));
    for (const oldH of prevState.habits) {
      if (!nextIds.has(oldH.id)) {
        deletedHabitIds.add(oldH.id);
        if (!deleted) deleted = {};
        if (!deleted.habits) deleted.habits = {};
        deleted.habits[oldH.id] = now;
      }
    }
  }

  let tasks = nextState.tasks;
  let notes = nextState.notes;
  let folders = nextState.folders;
  let projects = nextState.projects;
  let sessions = nextState.sessions;

  // 1. Strip deleted note IDs from task.linkedNoteIds
  if (deletedNoteIds.size > 0) {
    let tasksChanged = false;
    const cleanedTasks = tasks.map((t) => {
      if (!t.linkedNoteIds || t.linkedNoteIds.length === 0) return t;
      const filtered = t.linkedNoteIds.filter((id) => !deletedNoteIds.has(id));
      if (filtered.length !== t.linkedNoteIds.length) {
        tasksChanged = true;
        return { ...t, linkedNoteIds: filtered };
      }
      return t;
    });
    if (tasksChanged) tasks = cleanedTasks;
  }

  // 2. Stop running sessions tied to deleted tasks
  if (deletedTaskIds.size > 0) {
    let sessionsChanged = false;
    const stoppedSessions = sessions.map((s) => {
      if (s.status === "running" && s.taskId && deletedTaskIds.has(s.taskId)) {
        sessionsChanged = true;
        return {
          ...s,
          status: "stopped" as const,
          endedAt: now,
          updatedAt: now,
          pauses: s.pauses.map((p) => (p.resumeAt ? p : { ...p, resumeAt: now })),
        };
      }
      return s;
    });
    if (sessionsChanged) sessions = stoppedSessions;
  }

  // 3. Reassign orphaned notes whose folder was deleted
  if (deletedFolderIds.size > 0) {
    if (folders.length === 0) {
      folders = [{ id: "f-daily", name: "Daily" }];
    }
    const validFolderIds = new Set(folders.map((f) => f.id));
    const fallbackFolderId = folders.find((f) => f.id === "f-daily")?.id ?? folders[0].id;
    let notesChanged = false;
    const reassignedNotes = notes.map((n) => {
      if (deletedFolderIds.has(n.folderId) || !validFolderIds.has(n.folderId)) {
        notesChanged = true;
        return { ...n, folderId: fallbackFolderId, updatedAt: now };
      }
      return n;
    });
    if (notesChanged) notes = reassignedNotes;
  }

  // 4. Reassign surviving tasks whose project was deleted to LIFE_LOG_PROJECT_ID
  if (deletedProjectIds.size > 0) {
    let tasksChanged = false;
    const reassignedTasks = tasks.map((t) => {
      if (deletedProjectIds.has(t.projectId)) {
        tasksChanged = true;
        return { ...t, projectId: LIFE_LOG_PROJECT_ID };
      }
      return t;
    });
    if (tasksChanged) {
      tasks = reassignedTasks;
      if (!projects.some((p) => p.id === LIFE_LOG_PROJECT_ID)) {
        projects = [
          ...projects,
          {
            id: LIFE_LOG_PROJECT_ID,
            name: "Life Log",
            emoji: "🌊",
            color: "#38bdf8",
            createdAt: now,
            order: 9999,
          },
        ];
      }
    }
  }

  const finalState: State = {
    ...nextState,
    tasks,
    notes,
    folders,
    projects,
    sessions,
    ...(deleted ? { deleted } : {}),
  };

  return {
    state: finalState,
    deletedNoteIds,
    deletedTaskIds,
    deletedProjectIds,
    deletedFolderIds,
    deletedHabitIds,
    removedAttachmentIds,
  };
}
