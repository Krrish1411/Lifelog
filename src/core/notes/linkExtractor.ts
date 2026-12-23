import type { EntityLink, Habit, LinkRelation, Note, Project, Task } from '../db/types';
import { createEntityId } from '../utils/ids';

export interface LinkLookupIndexes {
  notes: Pick<Note, 'id' | 'title' | 'deletedAt'>[];
  tasks: Pick<Task, 'id' | 'title' | 'deletedAt'>[];
  habits: Pick<Habit, 'id' | 'name' | 'deletedAt'>[];
  projects: Pick<Project, 'id' | 'name' | 'deletedAt'>[];
}

export interface ExtractedEdge {
  targetType: 'note' | 'task' | 'habit' | 'project';
  targetId: string;
  relation: LinkRelation;
}

const WIKI_RE = /\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g;
const ENTITY_RE = /\/(task|habit)\(([a-zA-Z0-9_-]+)\)/g;

/**
 * Extracts deduplicated outgoing EntityLink edges from Markdown content.
 * Matches [[Title]] against Notes, Projects, Tasks, and Habits (case-insensitive),
 * plus live /task(id) and /habit(id) embedded tokens.
 */
export function extractWikiAndEntityLinks(
  contentMd: string,
  lookup: LinkLookupIndexes,
  sourceNoteId?: string,
): ExtractedEdge[] {
  const noteByTitle = new Map<string, string>();
  for (const n of lookup.notes) {
    if (n.deletedAt === null && n.id !== sourceNoteId) {
      noteByTitle.set(n.title.trim().toLowerCase(), n.id);
    }
  }
  const projectByName = new Map<string, string>();
  for (const p of lookup.projects) {
    if (p.deletedAt === null) projectByName.set(p.name.trim().toLowerCase(), p.id);
  }
  const taskByTitle = new Map<string, string>();
  const taskIds = new Set<string>();
  for (const t of lookup.tasks) {
    if (t.deletedAt === null) {
      taskByTitle.set(t.title.trim().toLowerCase(), t.id);
      taskIds.add(t.id);
    }
  }
  const habitByName = new Map<string, string>();
  const habitIds = new Set<string>();
  for (const h of lookup.habits) {
    if (h.deletedAt === null) {
      habitByName.set(h.name.trim().toLowerCase(), h.id);
      habitIds.add(h.id);
    }
  }

  const seen = new Set<string>();
  const edges: ExtractedEdge[] = [];
  const push = (edge: ExtractedEdge) => {
    const key = `${edge.targetType}:${edge.targetId}:${edge.relation}`;
    if (seen.has(key)) return;
    seen.add(key);
    edges.push(edge);
  };

  WIKI_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = WIKI_RE.exec(contentMd)) !== null) {
    const raw = m[1].trim().toLowerCase();
    if (!raw) continue;
    const noteId = noteByTitle.get(raw);
    if (noteId) {
      push({ targetType: 'note', targetId: noteId, relation: 'wiki_link' });
      continue;
    }
    const projectId = projectByName.get(raw);
    if (projectId) {
      push({ targetType: 'project', targetId: projectId, relation: 'wiki_link' });
      continue;
    }
    const taskId = taskByTitle.get(raw);
    if (taskId) {
      push({ targetType: 'task', targetId: taskId, relation: 'wiki_link' });
      continue;
    }
    const habitId = habitByName.get(raw);
    if (habitId) {
      push({ targetType: 'habit', targetId: habitId, relation: 'wiki_link' });
    }
  }

  ENTITY_RE.lastIndex = 0;
  while ((m = ENTITY_RE.exec(contentMd)) !== null) {
    const kind = m[1] as 'task' | 'habit';
    const id = m[2];
    if (kind === 'task' && taskIds.has(id)) {
      push({ targetType: 'task', targetId: id, relation: 'embedded_task' });
    } else if (kind === 'habit' && habitIds.has(id)) {
      push({ targetType: 'habit', targetId: id, relation: 'embedded_habit' });
    }
  }

  return edges;
}

export function buildEntityLinksFromEdges(
  sourceNoteId: `not_${string}`,
  edges: ExtractedEdge[],
  now = Date.now(),
): EntityLink[] {
  return edges.map((edge) => ({
    id: createEntityId('lnk'),
    schemaVersion: 1,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    sourceType: 'note',
    sourceId: sourceNoteId,
    targetType: edge.targetType,
    targetId: edge.targetId,
    relation: edge.relation,
  }));
}
