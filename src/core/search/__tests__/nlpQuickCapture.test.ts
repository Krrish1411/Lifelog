import { describe, expect, it } from 'vitest';
import { toLocalDateKey } from '../../utils/dateKeys';
import { addDaysToDateKey } from '../../tasks/recurrence';
import { parseQuickCapture } from '../nlpQuickCapture';

describe('nlpQuickCapture', () => {
  it('parses full token sentence accurately', () => {
    const now = new Date(2026, 5, 10, 9, 0, 0); // 2026-06-10
    const tomorrowKey = addDaysToDateKey(toLocalDateKey(now), 1);

    const parsed = parseQuickCapture('Revise GST tomorrow 5pm 45m #ca !p1 @Study', now);
    expect(parsed.title).toBe('Revise GST');
    expect(parsed.dueDate).toBe(tomorrowKey);
    expect(parsed.estimatedMinutes).toBe(45);
    expect(parsed.tagNames).toEqual(['ca']);
    expect(parsed.priority).toBe(1);
    expect(parsed.projectName).toBe('Study');

    expect(parsed.scheduledStart).not.toBeNull();
    expect(parsed.scheduledEnd).not.toBeNull();
    const start = new Date(parsed.scheduledStart!);
    expect(toLocalDateKey(start)).toBe(tomorrowKey);
    expect(start.getHours()).toBe(17);
    expect(start.getMinutes()).toBe(0);
    expect((parsed.scheduledEnd! - parsed.scheduledStart!) / 60_000).toBe(45);
  });

  it('handles plain title with zero tokens', () => {
    const parsed = parseQuickCapture('Buy milk');
    expect(parsed.title).toBe('Buy milk');
    expect(parsed.dueDate).toBeNull();
    expect(parsed.priority).toBeNull();
    expect(parsed.tagNames).toEqual([]);
    expect(parsed.projectName).toBeNull();
    expect(parsed.estimatedMinutes).toBeNull();
  });

  it('parses fractional hours and 24-hour time', () => {
    const now = new Date(2026, 5, 10, 9, 0, 0);
    const parsed = parseQuickCapture('Deep work today 14:30 1.5h', now);
    expect(parsed.estimatedMinutes).toBe(90);
    expect(parsed.doToday).toBe(true);
    expect(new Date(parsed.scheduledStart!).getHours()).toBe(14);
    expect(new Date(parsed.scheduledStart!).getMinutes()).toBe(30);
  });
});
