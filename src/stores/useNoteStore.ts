import { create } from 'zustand';
import type { EntityLink, MediaBlobRecord, Note, NoteFolder, NoteRevision, NoteTemplate, SystemFolderKey } from '../core/db/types';
import { getAllEncrypted, hardDelete, putEncrypted } from '../core/db/vaultDb';
import { eventBus } from '../core/events/eventBus';
import { computeWordAndReadStats } from '../core/notes/safeMarkdown';
import { createEntityId } from '../core/utils/ids';
import { toLocalDateKey } from '../core/utils/dateKeys';
import { useVaultStore } from './useVaultStore';
import { useTaskStore } from './useTaskStore';
import { useHabitStore } from './useHabitStore';
import { useSettingsStore } from './useSettingsStore';
import {
  buildFolderRecord,
  buildNoteRecord,
  buildTemplateRecord,
  ensureDefaultTemplatesInDb,
  ensureSystemFoldersInDb,
  persistRevisionIfDueInDb,
  saveProcessedMediaInDb,
  syncNoteOutgoingLinksInDb,
  type ActiveNoteDraft,
} from './noteStoreHelpers';

export type NoteSaveStatus = 'draft' | 'saving' | 'saved';

let autoSaveTimer: number | null = null;
const clearTimer = () => {
  if (autoSaveTimer !== null) {
    window.clearTimeout(autoSaveTimer);
    autoSaveTimer = null;
  }
};
const getDek = () => useVaultStore.getState().dek;
const getLookup = (notes: Note[]) => ({
  notes,
  tasks: useTaskStore.getState().tasks,
  habits: useHabitStore.getState().habits,
  projects: useTaskStore.getState().projects,
});

interface NoteState {
  hydrated: boolean;
  folders: NoteFolder[];
  notes: Note[];
  revisions: NoteRevision[];
  templates: NoteTemplate[];
  links: EntityLink[];
  mediaById: Record<string, MediaBlobRecord>;
  activeNoteId: `not_${string}` | null;
  activeDraft: ActiveNoteDraft | null;
  saveStatus: NoteSaveStatus;
  hydrate: (dek: CryptoKey) => Promise<void>;
  resetInMemory: () => void;
  ensureSystemFolders: () => Promise<NoteFolder[]>;
  getSystemFolderId: (key: SystemFolderKey) => `fld_${string}` | null;
  openNote: (noteId: `not_${string}`) => void;
  openNewNoteDraft: (folderId?: `fld_${string}` | null, title?: string) => void;
  openDailyNoteDraft: (dateKey?: string) => void;
  updateDraftTitle: (title: string) => void;
  updateDraftContent: (contentMd: string) => Promise<void>;
  flushActiveSave: () => Promise<void>;
  closeActiveDraft: () => void;
  createFolder: (name: string, parentId?: `fld_${string}` | null) => Promise<NoteFolder | null>;
  deleteNote: (noteId: `not_${string}`) => Promise<void>;
  togglePinNote: (noteId: `not_${string}`) => Promise<void>;
  restoreRevision: (revisionId: `nrv_${string}`) => Promise<void>;
  loadMediaForNote: (noteId: `not_${string}`) => Promise<void>;
  attachMediaToActiveNote: (file: File) => Promise<MediaBlobRecord | null>;
  saveTemplate: (name: string, contentMd: string, description?: string, existingId?: `tpl_${string}`) => Promise<void>;
  deleteTemplate: (templateId: `tpl_${string}`) => Promise<void>;
  linkEntityManual: (noteId: `not_${string}`, targetType: 'task' | 'habit' | 'project' | 'note', targetId: string) => Promise<void>;
  unlinkEntity: (linkId: `lnk_${string}`) => Promise<void>;
  createLinkedNote: (targetType: 'task' | 'habit' | 'project', targetId: string, suggestedTitle: string) => Promise<Note | null>;
  upsertImportedNote: (title: string, contentMd: string, folderName?: string | null, dateKey?: string | null) => Promise<Note | null>;
}

export const useNoteStore = create<NoteState>((set, get) => ({
  hydrated: false,
  folders: [],
  notes: [],
  revisions: [],
  templates: [],
  links: [],
  mediaById: {},
  activeNoteId: null,
  activeDraft: null,
  saveStatus: 'saved',

  hydrate: async (dek) => {
    const [folders, notes, revisions, templates, links] = await Promise.all([
      getAllEncrypted<NoteFolder>(dek, 'note_folders'),
      getAllEncrypted<Note>(dek, 'notes'),
      getAllEncrypted<NoteRevision>(dek, 'note_revisions'),
      getAllEncrypted<NoteTemplate>(dek, 'note_templates'),
      getAllEncrypted<EntityLink>(dek, 'entity_links'),
    ]);
    const nextFolders = await ensureSystemFoldersInDb(dek, folders);
    const nextTemplates = await ensureDefaultTemplatesInDb(dek, templates);
    set({ hydrated: true, folders: nextFolders, notes, revisions, templates: nextTemplates, links });
  },

  resetInMemory: () => {
    clearTimer();
    set({ hydrated: false, folders: [], notes: [], revisions: [], templates: [], links: [], mediaById: {}, activeNoteId: null, activeDraft: null, saveStatus: 'saved' });
  },

  ensureSystemFolders: async () => {
    const dek = getDek();
    if (!dek) return get().folders;
    const next = await ensureSystemFoldersInDb(dek, get().folders);
    set({ folders: next });
    return next;
  },

  getSystemFolderId: (key) => get().folders.find((f) => f.systemKey === key && f.deletedAt === null)?.id ?? null,

  openNote: (noteId) => {
    clearTimer();
    const note = get().notes.find((n) => n.id === noteId && n.deletedAt === null);
    if (!note) return;
    set({
      activeNoteId: note.id,
      activeDraft: { tempId: note.id, title: note.title, folderId: note.folderId, dateKey: note.dateKey ?? null, contentMd: note.contentMd, isPersisted: true, noteId: note.id },
      saveStatus: 'saved',
    });
    void get().loadMediaForNote(note.id);
  },

  openNewNoteDraft: (folderId = null, title = 'Untitled Note') => {
    clearTimer();
    set({ activeNoteId: null, activeDraft: { tempId: createEntityId('not'), title, folderId, dateKey: null, contentMd: '', isPersisted: false, noteId: null }, saveStatus: 'draft' });
  },

  openDailyNoteDraft: (dateKey = toLocalDateKey()) => {
    clearTimer();
    const existing = get().notes.find((n) => n.deletedAt === null && n.dateKey === dateKey);
    if (existing) { get().openNote(existing.id); return; }
    set({ activeNoteId: null, activeDraft: { tempId: `draft_daily_${dateKey}`, title: `Daily Note — ${dateKey}`, folderId: get().getSystemFolderId('daily_notes'), dateKey, contentMd: '', isPersisted: false, noteId: null }, saveStatus: 'draft' });
  },

  updateDraftTitle: (title) => {
    const draft = get().activeDraft;
    if (!draft) return;
    set({ activeDraft: { ...draft, title }, saveStatus: draft.isPersisted ? 'saving' : 'draft' });
    if (draft.isPersisted) { clearTimer(); autoSaveTimer = window.setTimeout(() => void get().flushActiveSave(), 800); }
  },

  updateDraftContent: async (contentMd) => {
    const draft = get().activeDraft;
    if (!draft) return;
    if (!draft.isPersisted) {
      if (contentMd.trim().length === 0) { set({ activeDraft: { ...draft, contentMd }, saveStatus: 'draft' }); return; }
      const dek = getDek();
      if (!dek) return;
      const note = buildNoteRecord(createEntityId('not'), draft.title, draft.folderId, contentMd, draft.dateKey);
      await putEncrypted(dek, 'notes', note);
      const nextNotes = [note, ...get().notes];
      const nextLinks = await syncNoteOutgoingLinksInDb(dek, note, get().links, getLookup(nextNotes));
      const nextRevs = await persistRevisionIfDueInDb(dek, note, get().revisions);
      set({ notes: nextNotes, links: nextLinks, revisions: nextRevs, activeNoteId: note.id, activeDraft: { ...draft, contentMd, isPersisted: true, noteId: note.id }, saveStatus: 'saved' });
      eventBus.emit('note:saved', { noteId: note.id, contentMd });
      return;
    }
    set({ activeDraft: { ...draft, contentMd }, saveStatus: 'saving' });
    clearTimer();
    autoSaveTimer = window.setTimeout(() => void get().flushActiveSave(), 800);
  },

  flushActiveSave: async () => {
    clearTimer();
    const { activeDraft, notes, links, revisions } = get();
    const dek = getDek();
    if (!activeDraft || !activeDraft.isPersisted || !activeDraft.noteId || !dek) return;
    const existing = notes.find((n) => n.id === activeDraft.noteId);
    if (!existing) return;
    const updated: Note = { ...existing, title: activeDraft.title.trim() || 'Untitled Note', contentMd: activeDraft.contentMd, ...computeWordAndReadStats(activeDraft.contentMd), updatedAt: Date.now() };
    await putEncrypted(dek, 'notes', updated);
    const nextNotes = notes.map((n) => (n.id === updated.id ? updated : n));
    const nextLinks = await syncNoteOutgoingLinksInDb(dek, updated, links, getLookup(nextNotes));
    const nextRevs = await persistRevisionIfDueInDb(dek, updated, revisions);
    set({ notes: nextNotes, links: nextLinks, revisions: nextRevs, saveStatus: 'saved' });
    eventBus.emit('note:saved', { noteId: updated.id, contentMd: updated.contentMd });
  },

  closeActiveDraft: () => { clearTimer(); set({ activeNoteId: null, activeDraft: null, saveStatus: 'saved' }); },

  createFolder: async (name, parentId = null) => {
    const dek = getDek();
    if (!dek || !name.trim()) return null;
    const folder = buildFolderRecord(name, parentId, null, get().folders.length);
    await putEncrypted(dek, 'note_folders', folder);
    set((s) => ({ folders: [...s.folders, folder] }));
    return folder;
  },

  deleteNote: async (noteId) => {
    const dek = getDek();
    const existing = get().notes.find((n) => n.id === noteId);
    if (!dek || !existing) return;
    await putEncrypted(dek, 'notes', { ...existing, deletedAt: Date.now(), updatedAt: Date.now() });
    set((s) => ({
      notes: s.notes.filter((n) => n.id !== noteId),
      activeNoteId: s.activeNoteId === noteId ? null : s.activeNoteId,
      activeDraft: s.activeDraft?.noteId === noteId ? null : s.activeDraft,
    }));
    eventBus.emit('note:deleted', { noteId });
  },

  togglePinNote: async (noteId) => {
    const dek = getDek();
    const existing = get().notes.find((n) => n.id === noteId);
    if (!dek || !existing) return;
    const next: Note = { ...existing, pinned: !existing.pinned, updatedAt: Date.now() };
    await putEncrypted(dek, 'notes', next);
    set((s) => ({ notes: s.notes.map((n) => (n.id === noteId ? next : n)) }));
  },

  restoreRevision: async (revisionId) => {
    const rev = get().revisions.find((r) => r.id === revisionId);
    if (!rev) return;
    get().openNote(rev.noteId);
    get().updateDraftTitle(rev.titleSnapshot);
    await get().updateDraftContent(rev.contentMdSnapshot);
    await get().flushActiveSave();
  },

  loadMediaForNote: async (noteId) => {
    const dek = getDek();
    if (!dek) return;
    const mine = (await getAllEncrypted<MediaBlobRecord>(dek, 'media_blobs')).filter((m) => m.noteId === noteId && m.deletedAt === null);
    if (mine.length === 0) return;
    set((s) => {
      const next = { ...s.mediaById };
      for (const m of mine) next[m.id] = m;
      return { mediaById: next };
    });
  },

  attachMediaToActiveNote: async (file) => {
    const dek = getDek();
    const draft = get().activeDraft;
    if (!dek || !draft) return null;
    const noteId = draft.noteId ?? createEntityId('not');
    const record = await saveProcessedMediaInDb(dek, noteId, file, useSettingsStore.getState().settings.mediaCompressionDesktopMobile);
    if (!draft.isPersisted) {
      const contentMd = `![${record.fileName}](${record.id})\n`;
      const note = buildNoteRecord(noteId, draft.title, draft.folderId, contentMd, draft.dateKey);
      await putEncrypted(dek, 'notes', note);
      set((s) => ({
        notes: [note, ...s.notes],
        activeNoteId: note.id,
        activeDraft: { ...draft, contentMd, isPersisted: true, noteId: note.id },
        mediaById: { ...s.mediaById, [record.id]: record },
        saveStatus: 'saved',
      }));
      eventBus.emit('note:saved', { noteId: note.id, contentMd });
      return record;
    }
    set((s) => ({ mediaById: { ...s.mediaById, [record.id]: record } }));
    return record;
  },

  saveTemplate: async (name, contentMd, description = '', existingId) => {
    const dek = getDek();
    if (!dek || !name.trim()) return;
    const existing = existingId ? get().templates.find((t) => t.id === existingId) : undefined;
    const next: NoteTemplate = existing
      ? { ...existing, name: name.trim(), contentMd, description: description.trim() || undefined, updatedAt: Date.now() }
      : buildTemplateRecord(name, contentMd, description);
    await putEncrypted(dek, 'note_templates', next);
    set((s) => ({ templates: existing ? s.templates.map((t) => (t.id === next.id ? next : t)) : [...s.templates, next] }));
  },

  deleteTemplate: async (templateId) => {
    const dek = getDek();
    const existing = get().templates.find((t) => t.id === templateId);
    if (!dek || !existing) return;
    await putEncrypted(dek, 'note_templates', { ...existing, deletedAt: Date.now(), updatedAt: Date.now() });
    set((s) => ({ templates: s.templates.filter((t) => t.id !== templateId) }));
  },

  linkEntityManual: async (noteId, targetType, targetId) => {
    const dek = getDek();
    if (!dek) return;
    if (get().links.some((l) => l.deletedAt === null && l.sourceType === 'note' && l.sourceId === noteId && l.targetType === targetType && l.targetId === targetId)) return;
    const now = Date.now();
    const link: EntityLink = { id: createEntityId('lnk'), schemaVersion: 1, createdAt: now, updatedAt: now, deletedAt: null, sourceType: 'note', sourceId: noteId, targetType, targetId, relation: 'manual_link' };
    await putEncrypted(dek, 'entity_links', link);
    set((s) => ({ links: [...s.links, link] }));
    eventBus.emit('links:updated', { sourceId: noteId });
  },

  unlinkEntity: async (linkId) => {
    await hardDelete('entity_links', linkId);
    set((s) => ({ links: s.links.filter((l) => l.id !== linkId) }));
  },

  createLinkedNote: async (targetType, targetId, suggestedTitle) => {
    const dek = getDek();
    if (!dek) return null;
    const note = buildNoteRecord(createEntityId('not'), suggestedTitle, null, `# ${suggestedTitle}\n\n`, null);
    await putEncrypted(dek, 'notes', note);
    set((s) => ({ notes: [note, ...s.notes] }));
    await get().linkEntityManual(note.id, targetType, targetId);
    return note;
  },

  upsertImportedNote: async (title, contentMd, folderName = null, dateKey = null) => {
    const dek = getDek();
    if (!dek) return null;
    let folderId: `fld_${string}` | null = null;
    if (folderName?.trim()) {
      const found = get().folders.find((f) => f.deletedAt === null && f.name.toLowerCase() === folderName.trim().toLowerCase());
      folderId = found ? found.id : (await get().createFolder(folderName.trim()))?.id ?? null;
    }
    const existing = get().notes.find((n) => n.deletedAt === null && n.title.toLowerCase() === title.trim().toLowerCase());
    const now = Date.now();
    const note = existing
      ? { ...existing, contentMd, folderId: folderId ?? existing.folderId, ...computeWordAndReadStats(contentMd), updatedAt: now }
      : buildNoteRecord(createEntityId('not'), title, folderId, contentMd, dateKey, now);
    await putEncrypted(dek, 'notes', note);
    const nextNotes = existing ? get().notes.map((n) => (n.id === note.id ? note : n)) : [note, ...get().notes];
    const nextLinks = await syncNoteOutgoingLinksInDb(dek, note, get().links, getLookup(nextNotes));
    set({ notes: nextNotes, links: nextLinks });
    return note;
  },
}));
