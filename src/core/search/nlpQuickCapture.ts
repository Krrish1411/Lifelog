import type { TaskPriority } from '../db/types';
import { toLocalDateKey } from '../utils/dateKeys';
import { addDaysToDateKey, parseLocalDateKey } from '../tasks/recurrence';

export interface ParsedQuickCapture {
  title: string;
  dueDate: string | null;
  scheduledStart: number | null;
  scheduledEnd: number | null;
  estimatedMinutes: number | null;
  priority: TaskPriority | null;
  tagNames: string[];
  projectName: string | null;
  doToday: boolean;
}

const WEEKDAY_MAP: Record<string, number> = {
  sun: 0, sunday: 0,
  mon: 1, monday: 1,
  tue: 2, tues: 2, tuesday: 2,
  wed: 3, wednesday: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4,
  fri: 5, friday: 5,
  sat: 6, saturday: 6,
};

const MONTH_MAP: Record<string, number> = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2,
  apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6,
  aug: 7, august: 7, sep: 8, sept: 8, september: 8,
  oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11,
};

function nextWeekdayKey(todayKey: string, targetDow: number): string {
  const base = parseLocalDateKey(todayKey);
  const diff = (targetDow - base.getDay() + 7) % 7 || 7;
  return addDaysToDateKey(todayKey, diff);
}

/** 100% offline Natural Language Quick Capture parser for LifeLog OS. */
export function parseQuickCapture(rawInput: string, now: Date = new Date()): ParsedQuickCapture {
  const todayKey = toLocalDateKey(now);
  let text = rawInput.trim();
  let dueDate: string | null = null;
  let doToday = false;
  let priority: TaskPriority | null = null;
  let estimatedMinutes: number | null = null;
  let projectName: string | null = null;
  const tagNames: string[] = [];
  let hour24: number | null = null;
  let minute = 0;

  // Priority: !p1 .. !p4
  text = text.replace(/(^|\s)!p([1-4])\b/gi, (_, lead: string, p: string) => {
    priority = Number(p) as TaskPriority;
    return lead;
  });

  // Tags: #tag
  text = text.replace(/(^|\s)#([a-zA-Z0-9_-]+)/g, (_, lead: string, tag: string) => {
    if (!tagNames.includes(tag.toLowerCase())) tagNames.push(tag.toLowerCase());
    return lead;
  });

  // Project: @ProjectName
  text = text.replace(/(^|\s)@([a-zA-Z0-9_-]+)/g, (_, lead: string, proj: string) => {
    if (!projectName) projectName = proj;
    return lead;
  });

  // Duration: 45m, 1.5h, 2h
  text = text.replace(/(^|\s)(\d+(?:\.\d+)?)(h|hr|hrs|m|min|mins)\b/gi, (_, lead: string, val: string, unit: string) => {
    const num = Number(val);
    if (!Number.isNaN(num) && num > 0) {
      estimatedMinutes = unit.toLowerCase().startsWith('h') ? Math.round(num * 60) : Math.round(num);
    }
    return lead;
  });

  // Explicit 12h time: 5pm, 5:30pm, 9am
  text = text.replace(/(^|\s)(\d{1,2})(?::(\d{2}))?\s?(am|pm)\b/gi, (_, lead: string, hStr: string, mStr: string | undefined, mer: string) => {
    let h = Number(hStr);
    const m = mStr ? Number(mStr) : 0;
    if (h >= 1 && h <= 12 && m >= 0 && m < 60) {
      const isPm = mer.toLowerCase() === 'pm';
      if (isPm && h < 12) h += 12;
      if (!isPm && h === 12) h = 0;
      hour24 = h;
      minute = m;
    }
    return lead;
  });

  // Explicit 24h time: 17:30, 09:15
  if (hour24 === null) {
    text = text.replace(/(^|\s)([01]?\d|2[0-3]):([0-5]\d)\b/g, (_, lead: string, hStr: string, mStr: string) => {
      hour24 = Number(hStr);
      minute = Number(mStr);
      return lead;
    });
  }

  // Relative dates: today, tomorrow, next mon..sun
  text = text.replace(/(^|\s)(today|tomorrow|tod|tom)\b/gi, (_, lead: string, word: string) => {
    const w = word.toLowerCase();
    if (w === 'today' || w === 'tod') {
      dueDate = todayKey;
      doToday = true;
    } else {
      dueDate = addDaysToDateKey(todayKey, 1);
    }
    return lead;
  });

  if (!dueDate) {
    text = text.replace(
      /(^|\s)next\s+(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)\b/gi,
      (_, lead: string, day: string) => {
        const dow = WEEKDAY_MAP[day.toLowerCase()];
        if (dow !== undefined) dueDate = nextWeekdayKey(todayKey, dow);
        return lead;
      },
    );
  }

  // Specific date: "15 jan", "5 oct"
  if (!dueDate) {
    text = text.replace(
      /(^|\s)(\d{1,2})\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/gi,
      (_, lead: string, dayStr: string, monStr: string) => {
        const month = MONTH_MAP[monStr.toLowerCase()];
        const day = Number(dayStr);
        if (month !== undefined && day >= 1 && day <= 31) {
          let year = now.getFullYear();
          const candidate = new Date(year, month, day, 12, 0, 0, 0);
          if (toLocalDateKey(candidate) < todayKey) {
            year += 1;
          }
          dueDate = toLocalDateKey(new Date(year, month, day, 12, 0, 0, 0));
        }
        return lead;
      },
    );
  }

  let scheduledStart: number | null = null;
  let scheduledEnd: number | null = null;
  if (hour24 !== null) {
    const targetKey = dueDate ?? todayKey;
    if (!dueDate) {
      dueDate = todayKey;
      doToday = true;
    }
    const base = parseLocalDateKey(targetKey);
    base.setHours(hour24, minute, 0, 0);
    scheduledStart = base.getTime();
    const durMin = estimatedMinutes ?? 30;
    scheduledEnd = scheduledStart + durMin * 60_000;
  }

  const title = text.replace(/\s{2,}/g, ' ').trim() || rawInput.trim();
  return {
    title,
    dueDate,
    scheduledStart,
    scheduledEnd,
    estimatedMinutes,
    priority,
    tagNames,
    projectName,
    doToday,
  };
}
