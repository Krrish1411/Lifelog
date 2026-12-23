import type {
  EntityLink,
  Habit,
  MediaBlobRecord,
  Note,
  NoteFolder,
  NoteRevision,
  NoteTemplate,
  Project,
  SystemFolderKey,
  Task,
} from '../core/db/types';
import { hardDelete, putEncrypted } from '../core/db/vaultDb';
import { eventBus } from '../core/events/eventBus';
import { buildEntityLinksFromEdges, extractWikiAndEntityLinks } from '../core/notes/linkExtractor';
import { processNoteMediaFile } from '../core/notes/mediaProcessor';
import { computeWordAndReadStats } from '../core/notes/safeMarkdown';
import { createEntityId } from '../core/utils/ids';
import { getPlatformBridge } from '../platform/PlatformBridge';

export interface ActiveNoteDraft {
  tempId: string;
  title: string;
  folderId: `fld_${string}` | null;
  dateKey: string | null;
  contentMd: string;
  isPersisted: boolean;
  noteId: `not_${string}` | null;
}

export const SYSTEM_FOLDER_SPECS: { key: SystemFolderKey; name: string; sortOrder: number }[] = [
  { key: 'daily_notes', name: 'Daily Notes', sortOrder: -40 },
  { key: 'reviews_weekly', name: 'Reviews/Weekly', sortOrder: -30 },
  { key: 'reviews_monthly', name: 'Reviews/Monthly', sortOrder: -20 },
  { key: 'templates', name: 'Templates', sortOrder: -10 },
];

export const DEFAULT_NOTE_TEMPLATES: { name: string; description: string; contentMd: string }[] = [
  {
    name: 'Daily Log',
    description: 'Simple morning-to-evening log with dynamic date and completed items.',
    contentMd: [
      '# Daily Note — {{date}} ({{day}})',
      '',
      '## Priorities',
      '- [ ] ',
      '',
      '## Completed Today',
      '{{completed_tasks}}',
      '',
      '## Habits',
      '{{completed_habits}}',
      '',
      '## Focus Summary',
      '{{focus_summary}}',
      '',
      '## Notes & Reflections',
      '',
    ].join('\n'),
  },
  {
    name: 'Project Brief',
    description: 'Kickoff template with goals, checklist, and callout.',
    contentMd: [
      '# Project Brief',
      '',
      '> [!info] Objective',
      '> Define the clear outcome for this project.',
      '',
      '## Milestones',
      '- [ ] ',
      '',
      '## Linked Notes',
      '',
    ].join('\n'),
  },
];

export function buildNoteRecord(
  id: `not_${string}`,
  title: string,
  folderId: `fld_${string}` | null,
  contentMd: string,
  dateKey: string | null,
  now = Date.now(),
): Note {
  const { wordCount, readingTimeMin } = computeWordAndReadStats(contentMd);
  return {
    id,
    schemaVersion: 1,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    title: title.trim() || 'Untitled Note',
    folderId,
    contentMd,
    dateKey,
    pinned: false,
    tagIds: [],
    wordCount,
    readingTimeMin,
  };
}

export function buildFolderRecord(
  name: string,
  parentId: `fld_${string}` | null,
  systemKey: SystemFolderKey | null,
  sortOrder: number,
  now = Date.now(),
): NoteFolder {
  return {
    id: createEntityId('fld'),
    schemaVersion: 1,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    name: name.trim() || 'Folder',
    parentId,
    systemKey,
    sortOrder,
  };
}

export function buildTemplateRecord(name: string, contentMd: string, description = '', now = Date.now()): NoteTemplate {
  return {
    id: createEntityId('tpl'),
    schemaVersion: 1,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    name: name.trim() || 'Template',
    description: description.trim() || undefined,
    contentMd,
  };
}

export function shouldSnapshotRevision(
  latestRev: NoteRevision | undefined,
  nextContentMd: string,
  now = Date.now(),
): boolean {
  if (!latestRev) return nextContentMd.trim().length > 0;
  const elapsedMs = now - latestRev.createdAt;
  const charDiff = Math.abs(nextContentMd.length - latestRev.contentMdSnapshot.length);
  return elapsedMs >= 5 * 60_000 || charDiff > 120;
}

export function buildRevisionRecord(note: Note, now = Date.now()): NoteRevision {
  return {
    id: createEntityId('nrv'),
    schemaVersion: 1,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    noteId: note.id,
    titleSnapshot: note.title,
    contentMdSnapshot: note.contentMd,
  };
}

export function partitionLinksForNote(
  allLinks: EntityLink[],
  noteId: string,
): { manual: EntityLink[]; auto: EntityLink[]; other: EntityLink[] } {
  const manual: EntityLink[] = [];
  const auto: EntityLink[] = [];
  const other: EntityLink[] = [];
  for (const l of allLinks) {
    if (l.deletedAt !== null) continue;
    if (l.sourceType === 'note' && l.sourceId === noteId) {
      if (l.relation === 'manual_link') manual.push(l);
      else auto.push(l);
    } else {
      other.push(l);
    }
  }
  return { manual, auto, other };
}

export async function ensureSystemFoldersInDb(dek: CryptoKey, folders: NoteFolder[]): Promise<NoteFolder[]> {
  let next = [...folders];
  for (const spec of SYSTEM_FOLDER_SPECS) {
    if (!next.some((f) => f.systemKey === spec.key && f.deletedAt === null)) {
      const created = buildFolderRecord(spec.name, null, spec.key, spec.sortOrder);
      await putEncrypted(dek, 'note_folders', created);
      next = [...next, created];
    }
  }
  return next;
}

export async function ensureDefaultTemplatesInDb(dek: CryptoKey, templates: NoteTemplate[]): Promise<NoteTemplate[]> {
  if (templates.length > 0) return templates;
  const next: NoteTemplate[] = [];
  for (const tpl of DEFAULT_NOTE_TEMPLATES) {
    const created = buildTemplateRecord(tpl.name, tpl.contentMd, tpl.description);
    await putEncrypted(dek, 'note_templates', created);
    next.push(created);
  }
  return next;
}

export async function syncNoteOutgoingLinksInDb(
  dek: CryptoKey,
  note: Note,
  allLinks: EntityLink[],
  lookup: { notes: Note[]; tasks: Task[]; habits: Habit[]; projects: Project[] },
): Promise<EntityLink[]> {
  const edges = extractWikiAndEntityLinks(note.contentMd, lookup, note.id);
  const { manual, auto, other } = partitionLinksForNote(allLinks, note.id);
  for (const old of auto) await hardDelete('entity_links', old.id);
  const created = buildEntityLinksFromEdges(note.id, edges);
  for (const next of created) await putEncrypted(dek, 'entity_links', next);
  eventBus.emit('links:updated', { sourceId: note.id });
  return [...other, ...manual, ...created];
}

export async function persistRevisionIfDueInDb(
  dek: CryptoKey,
  note: Note,
  revisions: NoteRevision[],
): Promise<NoteRevision[]> {
  const noteRevs = revisions.filter((r) => r.noteId === note.id && r.deletedAt === null).sort((a, b) => b.createdAt - a.createdAt);
  if (!shouldSnapshotRevision(noteRevs[0], note.contentMd)) return revisions;
  const rev = buildRevisionRecord(note);
  await putEncrypted(dek, 'note_revisions', rev);
  const updated = [rev, ...noteRevs];
  for (const old of updated.slice(10)) await hardDelete('note_revisions', old.id);
  return [...revisions.filter((r) => r.noteId !== note.id), ...updated.slice(0, 10)];
}

export async function saveProcessedMediaInDb(
  dek: CryptoKey,
  noteId: `not_${string}`,
  file: File,
  desktopMobilePreference: 'compressed' | 'uncompressed',
): Promise<MediaBlobRecord> {
  const bridge = await getPlatformBridge();
  const processed = await processNoteMediaFile(file, bridge.runtime, desktopMobilePreference);
  const now = Date.now();
  const record: MediaBlobRecord = {
    id: createEntityId('med'),
    schemaVersion: 1,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    noteId,
    ...processed,
  };
  await putEncrypted(dek, 'media_blobs', record);
  return record;
}

