import type { ReviewRecord } from '../db/types';

export type ReviewMarkerKey = 'daily-review' | 'weekly-review' | 'monthly-review';

/**
 * Idempotently inserts or replaces ONLY the text inside
 * `<!-- lifelog:<markerKey>:start --> ... <!-- lifelog:<markerKey>:end -->`.
 * Always preserves 100% of manual user text written outside those markers.
 */
export function mergeMarkedMarkdownSection(
  existingMd: string,
  markerKey: ReviewMarkerKey,
  generatedBlock: string,
): string {
  const startTag = `<!-- lifelog:${markerKey}:start -->`;
  const endTag = `<!-- lifelog:${markerKey}:end -->`;
  const wrapped = `${startTag}\n${generatedBlock.trim()}\n${endTag}`;

  const startIdx = existingMd.indexOf(startTag);
  const endIdx = existingMd.indexOf(endTag);

  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    const before = existingMd.slice(0, startIdx);
    const after = existingMd.slice(endIdx + endTag.length);
    return `${before}${wrapped}${after}`;
  }

  const trimmed = existingMd.trimEnd();
  if (!trimmed) {
    return `${wrapped}\n`;
  }
  return `${trimmed}\n\n${wrapped}\n`;
}

function fmtMinutes(sec: number): string {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
}

export function formatDailyReviewDigest(
  review: ReviewRecord,
  options?: { completedTaskTitles?: string[]; mitTitles?: string[] },
): string {
  const m = review.metricsSnapshot;
  const lines = [
    `## Daily Shutdown — ${review.periodKey}`,
    `- **Completed Tasks:** ${m.completedTasks}`,
    `- **Completed Habits:** ${m.completedHabits}`,
    `- **Net Focus:** ${fmtMinutes(m.netFocusSec)} • **Unplanned Pause:** ${fmtMinutes(m.totalPauseSec)}`,
    review.dayRating ? `- **Day Rating:** ${review.dayRating}/5` : null,
    review.moodRating ? `- **Mood:** ${review.moodRating}/5` : null,
    review.energyRating ? `- **Energy:** ${review.energyRating}/5` : null,
  ].filter((l): l is string => l !== null);

  if (options?.completedTaskTitles && options.completedTaskTitles.length > 0) {
    lines.push('', '### Completed Today', ...options.completedTaskTitles.map((t) => `- [x] ${t}`));
  }
  if (options?.mitTitles && options.mitTitles.length > 0) {
    lines.push('', "### Tomorrow's Top MITs", ...options.mitTitles.map((t) => `- [ ] ${t}`));
  }
  if (review.reflectionMd.trim()) {
    lines.push('', '### Reflection', review.reflectionMd.trim());
  }
  return lines.join('\n');
}

export function formatWeeklyReviewDigest(review: ReviewRecord): string {
  const m = review.metricsSnapshot;
  const lines = [
    `## Weekly Review — ${review.periodKey}`,
    `- **Completed Tasks:** ${m.completedTasks}`,
    `- **Completed Habits:** ${m.completedHabits}`,
    `- **Net Focus:** ${fmtMinutes(m.netFocusSec)} • **Unplanned Pause:** ${fmtMinutes(m.totalPauseSec)}`,
    m.estimateAccuracyPct !== null ? `- **Estimate Accuracy:** ${m.estimateAccuracyPct}%` : null,
  ].filter((l): l is string => l !== null);

  if (review.winsMd?.trim()) lines.push('', '### Wins', review.winsMd.trim());
  if (review.lessonsMd?.trim()) lines.push('', '### Lessons & Adjustments', review.lessonsMd.trim());
  if (review.reflectionMd.trim()) lines.push('', '### Summary', review.reflectionMd.trim());
  return lines.join('\n');
}

export function formatMonthlyReviewDigest(review: ReviewRecord): string {
  const m = review.metricsSnapshot;
  const lines = [
    `## Monthly Review — ${review.periodKey}`,
    `- **Completed Tasks:** ${m.completedTasks}`,
    `- **Completed Habits:** ${m.completedHabits}`,
    `- **Net Focus:** ${fmtMinutes(m.netFocusSec)} • **Unplanned Pause:** ${fmtMinutes(m.totalPauseSec)}`,
    m.estimateAccuracyPct !== null ? `- **Estimate Accuracy:** ${m.estimateAccuracyPct}%` : null,
  ].filter((l): l is string => l !== null);

  if (review.winsMd?.trim()) lines.push('', '### Month Wins', review.winsMd.trim());
  if (review.lessonsMd?.trim()) lines.push('', '### Lessons for Next Month', review.lessonsMd.trim());
  if (review.reflectionMd.trim()) lines.push('', '### Reflection', review.reflectionMd.trim());
  return lines.join('\n');
}
