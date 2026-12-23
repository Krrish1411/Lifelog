import { useState } from 'react';
import { BookOpen, CalendarCheck2, FileText } from 'lucide-react';
import { PrivacyBlurText } from '../../components/common/PrivacyBlurText';
import { useSlidingPill } from '../../components/common/useSlidingPill';
import { eventBus } from '../../core/events/eventBus';
import { formatDurationShort } from '../../core/review/reviewMetrics';
import { useReviewStore } from '../../stores/useReviewStore';
import { useFeatureFlag } from '../../stores/useSettingsStore';
import { DailyShutdownWizard } from './components/DailyShutdownWizard';
import { MonthlyReviewWizard } from './components/MonthlyReviewWizard';
import { WeeklyReviewWizard } from './components/WeeklyReviewWizard';

type ReviewTab = 'daily' | 'weekly' | 'monthly';

export function ReviewOSModule() {
  const showWeeklyMonthly = useFeatureFlag('review.weeklyAndMonthly');
  const reviews = useReviewStore((s) => s.reviews);
  const [tab, setTab] = useState<ReviewTab>('daily');

  const tabs: { id: ReviewTab; label: string }[] = showWeeklyMonthly
    ? [
        { id: 'daily', label: 'Daily Shutdown' },
        { id: 'weekly', label: 'Weekly' },
        { id: 'monthly', label: 'Monthly' },
      ]
    : [{ id: 'daily', label: 'Daily Shutdown' }];

  const activeTab: ReviewTab = showWeeklyMonthly ? tab : 'daily';
  const { containerRef, registerItem, pillStyle } = useSlidingPill(activeTab);

  const archive = reviews.filter((r) => r.deletedAt === null).slice(0, 15);

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
            <CalendarCheck2 className="w-5 h-5 text-[var(--accent)]" />
            <span>Review OS</span>
          </h1>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Closed-loop daily, weekly, and monthly reflections synced safely inside your notes.
          </p>
        </div>

        <div
          ref={containerRef}
          className="relative inline-flex items-center rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-1"
        >
          <span
            aria-hidden="true"
            style={pillStyle}
            className="absolute top-0 left-0 rounded-[var(--radius-pill)] bg-[var(--surface-1)] border border-[var(--border-subtle)] shadow-sm pointer-events-none"
          />
          {tabs.map((item) => (
            <button
              key={item.id}
              ref={registerItem(item.id)}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative z-10 px-3.5 py-1.5 text-xs font-semibold rounded-[var(--radius-pill)] transition-colors min-h-[34px] ${
                activeTab === item.id ? 'text-[var(--ink-primary)]' : 'text-[var(--ink-muted)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'daily' && <DailyShutdownWizard />}
      {activeTab === 'weekly' && showWeeklyMonthly && <WeeklyReviewWizard />}
      {activeTab === 'monthly' && showWeeklyMonthly && <MonthlyReviewWizard />}

      <section className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-3">
        <h2 className="text-sm font-semibold flex items-center gap-1.5">
          <BookOpen className="w-4 h-4 text-[var(--accent)]" />
          <span>Past Review Archive ({archive.length})</span>
        </h2>

        {archive.length === 0 ? (
          <p className="text-xs text-[var(--ink-muted)]">No reviews submitted yet. Complete today&apos;s Daily Shutdown above.</p>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {archive.map((r) => (
              <div key={r.id} className="py-3 flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold capitalize">{r.periodType}</span>
                    <span className="text-xs text-[var(--ink-muted)] tabular-nums">{r.periodKey}</span>
                    <span className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                      {r.metricsSnapshot.completedTasks} tasks • {r.metricsSnapshot.completedHabits} habits • {formatDurationShort(r.metricsSnapshot.netFocusSec)}
                    </span>
                    {r.dayRating && (
                      <span className="text-[11px] font-medium text-[var(--accent)] tabular-nums">
                        {r.dayRating}/5
                      </span>
                    )}
                  </div>
                  {(r.reflectionMd || r.winsMd) && (
                    <PrivacyBlurText className="text-xs text-[var(--ink-secondary)] line-clamp-2">
                      {r.reflectionMd || r.winsMd}
                    </PrivacyBlurText>
                  )}
                </div>

                {r.linkedNoteId && (
                  <button
                    type="button"
                    onClick={() => eventBus.emit('nav:jump_to_entity', { entityType: 'note', entityId: r.linkedNoteId! })}
                    className="inline-flex items-center gap-1 rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--ink-secondary)] shrink-0 hover:bg-[var(--surface-2)]"
                  >
                    <FileText className="w-3 h-3" />
                    <span>Open Note</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
