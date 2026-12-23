import { create } from 'zustand';
import type { ReviewPeriodType, ReviewRecord } from '../core/db/types';
import { getAllEncrypted, putEncrypted } from '../core/db/vaultDb';
import { eventBus } from '../core/events/eventBus';
import { createEntityId } from '../core/utils/ids';
import { useVaultStore } from './useVaultStore';

export interface SubmitReviewInput {
  periodType: ReviewPeriodType;
  periodKey: string;
  mitTaskIds?: `tsk_${string}`[];
  reflectionMd: string;
  winsMd?: string;
  lessonsMd?: string;
  dayRating?: 1 | 2 | 3 | 4 | 5 | null;
  energyRating?: 1 | 2 | 3 | 4 | 5 | null;
  moodRating?: 1 | 2 | 3 | 4 | 5 | null;
  metricsSnapshot: ReviewRecord['metricsSnapshot'];
}

interface ReviewState {
  hydrated: boolean;
  reviews: ReviewRecord[];
  hydrate: (dek: CryptoKey) => Promise<void>;
  resetInMemory: () => void;
  submitReview: (input: SubmitReviewInput) => Promise<ReviewRecord>;
  setLinkedNoteId: (reviewId: `rev_${string}`, noteId: `not_${string}`) => Promise<void>;
  getByPeriod: (periodType: ReviewPeriodType, periodKey: string) => ReviewRecord | undefined;
}

const getDek = () => useVaultStore.getState().dek;

export const useReviewStore = create<ReviewState>((set, get) => ({
  hydrated: false,
  reviews: [],

  hydrate: async (dek) => {
    const reviews = await getAllEncrypted<ReviewRecord>(dek, 'reviews');
    reviews.sort((a, b) => b.updatedAt - a.updatedAt);
    set({ hydrated: true, reviews });
  },

  resetInMemory: () => {
    set({ hydrated: false, reviews: [] });
  },

  submitReview: async (input) => {
    const now = Date.now();
    const existing = get().reviews.find(
      (r) => r.deletedAt === null && r.periodType === input.periodType && r.periodKey === input.periodKey,
    );
    const record: ReviewRecord = existing
      ? {
          ...existing,
          mitTaskIds: input.mitTaskIds ?? existing.mitTaskIds,
          reflectionMd: input.reflectionMd,
          winsMd: input.winsMd ?? existing.winsMd,
          lessonsMd: input.lessonsMd ?? existing.lessonsMd,
          dayRating: input.dayRating ?? existing.dayRating,
          energyRating: input.energyRating ?? existing.energyRating,
          moodRating: input.moodRating ?? existing.moodRating,
          metricsSnapshot: input.metricsSnapshot,
          updatedAt: now,
        }
      : {
          id: createEntityId('rev'),
          schemaVersion: 1,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          periodType: input.periodType,
          periodKey: input.periodKey,
          mitTaskIds: input.mitTaskIds ?? [],
          reflectionMd: input.reflectionMd,
          winsMd: input.winsMd,
          lessonsMd: input.lessonsMd,
          dayRating: input.dayRating ?? null,
          energyRating: input.energyRating ?? null,
          moodRating: input.moodRating ?? null,
          linkedNoteId: null,
          metricsSnapshot: input.metricsSnapshot,
        };

    const dek = getDek();
    if (dek) await putEncrypted(dek, 'reviews', record);

    set((s) => ({
      reviews: existing
        ? s.reviews.map((r) => (r.id === record.id ? record : r))
        : [record, ...s.reviews],
    }));

    if (input.periodType === 'daily') {
      eventBus.emit('review:daily_submitted', { reviewId: record.id, dateKey: record.periodKey });
    } else if (input.periodType === 'weekly') {
      eventBus.emit('review:weekly_submitted', { reviewId: record.id, periodKey: record.periodKey });
    } else if (input.periodType === 'monthly') {
      eventBus.emit('review:monthly_submitted', { reviewId: record.id, periodKey: record.periodKey });
    }
    eventBus.emit('data:mutated', { storeName: 'reviews', entityId: record.id, action: 'upsert' });
    return record;
  },

  setLinkedNoteId: async (reviewId, noteId) => {
    const existing = get().reviews.find((r) => r.id === reviewId);
    if (!existing || existing.linkedNoteId === noteId) return;
    const updated: ReviewRecord = { ...existing, linkedNoteId: noteId, updatedAt: Date.now() };
    const dek = getDek();
    if (dek) await putEncrypted(dek, 'reviews', updated);
    set((s) => ({ reviews: s.reviews.map((r) => (r.id === reviewId ? updated : r)) }));
  },

  getByPeriod: (periodType, periodKey) =>
    get().reviews.find((r) => r.deletedAt === null && r.periodType === periodType && r.periodKey === periodKey),
}));
