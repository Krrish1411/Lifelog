import type { Note, ReviewRecord, SystemFolderKey } from '../db/types';
import { putEncrypted } from '../db/vaultDb';
import { computeWordAndReadStats } from '../notes/safeMarkdown';
import { createEntityId } from '../utils/ids';
import { buildNoteRecord } from '../../stores/noteStoreHelpers';
import { useNoteStore } from '../../stores/useNoteStore';
import { useReviewStore } from '../../stores/useReviewStore';
import { useTaskStore } from '../../stores/useTaskStore';
import {
  formatDailyReviewDigest,
  formatMonthlyReviewDigest,
  formatWeeklyReviewDigest,
  mergeMarkedMarkdownSection,
  type ReviewMarkerKey,
} from './reviewNoteWriter';

function targetSpecForReview(review: ReviewRecord): {
  folderKey: SystemFolderKey;
  markerKey: ReviewMarkerKey;
  title: string;
  dateKey: string | null;
} | null {
  if (review.periodType === 'daily') {
    return {
      folderKey: 'daily_notes',
      markerKey: 'daily-review',
      title: `Daily Note — ${review.periodKey}`,
      dateKey: review.periodKey,
    };
  }
  if (review.periodType === 'weekly') {
    return {
      folderKey: 'reviews_weekly',
      markerKey: 'weekly-review',
      title: `Weekly Review — ${review.periodKey}`,
      dateKey: null,
    };
  }
  if (review.periodType === 'monthly') {
    return {
      folderKey: 'reviews_monthly',
      markerKey: 'monthly-review',
      title: `Monthly Review — ${review.periodKey}`,
      dateKey: null,
    };
  }
  return null;
}

function buildDigest(review: ReviewRecord): string {
  if (review.periodType === 'daily') {
    const tasks = useTaskStore.getState().tasks;
    const completedTaskTitles = tasks
      .filter((t) => {
        if (t.deletedAt !== null || t.status !== 'done' || !t.completedAt) return false;
        const d = new Date(t.completedAt);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        return key === review.periodKey;
      })
      .map((t) => t.title)
      .slice(0, 20);
    const mitTitles = review.mitTaskIds
      .map((id) => tasks.find((t) => t.id === id)?.title)
      .filter((t): t is string => Boolean(t));
    return formatDailyReviewDigest(review, { completedTaskTitles, mitTitles });
  }
  if (review.periodType === 'weekly') {
    return formatWeeklyReviewDigest(review);
  }
  return formatMonthlyReviewDigest(review);
}

/**
 * Idempotently merges a submitted Daily/Weekly/Monthly review digest into its
 * corresponding system note inside `<!-- lifelog:*-review:start/end -->` markers.
 */
export async function syncReviewToNote(
  dek: CryptoKey,
  reviewId: `rev_${string}`,
): Promise<Note | null> {
  const review = useReviewStore.getState().reviews.find((r) => r.id === reviewId && r.deletedAt === null);
  if (!review) return null;

  const spec = targetSpecForReview(review);
  if (!spec) return null;

  const noteStore = useNoteStore.getState();
  await noteStore.ensureSystemFolders();
  const folderId = useNoteStore.getState().getSystemFolderId(spec.folderKey);

  const notes = useNoteStore.getState().notes;
  const existing = notes.find((n) => {
    if (n.deletedAt !== null) return false;
    if (review.linkedNoteId && n.id === review.linkedNoteId) return true;
    if (spec.dateKey && n.dateKey === spec.dateKey) return true;
    return n.folderId === folderId && n.title === spec.title;
  });

  const digest = buildDigest(review);
  const now = Date.now();
  const baseMd = existing?.contentMd ?? (spec.dateKey ? `# Daily Note — ${spec.dateKey}\n` : '');
  const mergedMd = mergeMarkedMarkdownSection(baseMd, spec.markerKey, digest);

  const note: Note = existing
    ? {
        ...existing,
        folderId: existing.folderId ?? folderId,
        dateKey: existing.dateKey ?? spec.dateKey,
        contentMd: mergedMd,
        ...computeWordAndReadStats(mergedMd),
        updatedAt: now,
      }
    : buildNoteRecord(createEntityId('not'), spec.title, folderId, mergedMd, spec.dateKey, now);

  await putEncrypted(dek, 'notes', note);

  useNoteStore.setState((s) => {
    const nextNotes = existing ? s.notes.map((n) => (n.id === note.id ? note : n)) : [note, ...s.notes];
    const shouldSyncDraft =
      s.activeDraft &&
      ((existing && s.activeDraft.noteId === note.id) ||
        (spec.dateKey && s.activeDraft.dateKey === spec.dateKey));
    return {
      notes: nextNotes,
      activeNoteId: shouldSyncDraft ? note.id : s.activeNoteId,
      activeDraft: shouldSyncDraft
        ? { ...s.activeDraft!, contentMd: mergedMd, isPersisted: true, noteId: note.id }
        : s.activeDraft,
      saveStatus: shouldSyncDraft ? 'saved' : s.saveStatus,
    };
  });

  await useReviewStore.getState().setLinkedNoteId(review.id, note.id);
  return note;
}
