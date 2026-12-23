import type {
  Area,
  CalendarEvent,
  DistractionTag,
  EntityLink,
  FocusSession,
  Habit,
  HabitLogEntry,
  LifeLogEntry,
  Note,
  NoteFolder,
  Project,
  ReviewRecord,
  Task,
} from '../db/types';
import { toLocalDateKey, getIsoWeekKey } from '../utils/dateKeys';

export interface SampleWorkspacePayload {
  areas: Area[];
  projects: Project[];
  tasks: Task[];
  habits: Habit[];
  habit_logs: HabitLogEntry[];
  focus_sessions: FocusSession[];
  calendar_events: CalendarEvent[];
  note_folders: NoteFolder[];
  notes: Note[];
  entity_links: EntityLink[];
  reviews: ReviewRecord[];
  lifelogs: LifeLogEntry[];
}

function dayOffsetDate(now: Date, daysAgo: number, hour = 9, minute = 0): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hour, minute, 0, 0);
}

/**
 * Generates a realistic 14-day sample workspace.
 * Every record has `isDemoData: true` so it can be cleanly removed in 1 click.
 * MUST ONLY be loaded via dynamic `await import('./sampleWorkspaceGenerator')`.
 */
export function generateSampleWorkspace(now: Date = new Date()): SampleWorkspacePayload {
  const ts = now.getTime();
  const base = { schemaVersion: 1, createdAt: ts, updatedAt: ts, deletedAt: null, isDemoData: true as const };

  const areas: Area[] = [
    { ...base, id: 'area_demo_work', name: 'Product & Engineering', colorHex: '#3B82F6', sortOrder: 0 },
    { ...base, id: 'area_demo_life', name: 'Health & Growth', colorHex: '#10B981', sortOrder: 1 },
  ];

  const projects: Project[] = [
    { ...base, id: 'prj_demo_launch', areaId: 'area_demo_work', name: 'Q4 App Launch', colorHex: '#3B82F6', archived: false, sortOrder: 0 },
    { ...base, id: 'prj_demo_ops', areaId: 'area_demo_work', name: 'Weekly Planning', colorHex: '#8B5CF6', archived: false, sortOrder: 1 },
    { ...base, id: 'prj_demo_health', areaId: 'area_demo_life', name: 'Fitness & Sleep', colorHex: '#10B981', archived: false, sortOrder: 2 },
  ];

  const todayKey = toLocalDateKey(now);
  const tomorrowKey = toLocalDateKey(dayOffsetDate(now, -1));
  const twoDaysLater = toLocalDateKey(dayOffsetDate(now, -2));

  const taskBase = (
    id: `tsk_${string}`,
    title: string,
    overrides: Partial<Task> = {},
  ): Task => ({
    ...base,
    id,
    title,
    descriptionMd: '',
    status: 'todo',
    priority: 2,
    projectId: 'prj_demo_launch',
    sectionId: null,
    parentId: null,
    depth: 0,
    dueDate: todayKey,
    scheduledStart: null,
    scheduledEnd: null,
    doToday: false,
    estimatedMinutes: 45,
    estimateIsManualOverride: false,
    actualFocusSeconds: 0,
    urgent: false,
    important: true,
    energyLevel: 'medium',
    defaultFocusPresetId: null,
    blockedBy: [],
    tagIds: [],
    recurrence: null,
    missedDates: [],
    completedAt: null,
    sortOrder: 0,
    ...overrides,
  });

  const tasks: Task[] = [
    taskBase('tsk_demo_01', 'Finalize offline release checklist', { doToday: true, priority: 1, urgent: true, estimatedMinutes: 60, actualFocusSeconds: 2700, status: 'in_progress' }),
    taskBase('tsk_demo_02', 'Audit keyboard shortcut hints', { parentId: 'tsk_demo_01', depth: 1, estimatedMinutes: 20, status: 'done', completedAt: dayOffsetDate(now, 0, 10).getTime() }),
    taskBase('tsk_demo_03', 'Verify encrypted backup restore', { parentId: 'tsk_demo_01', depth: 1, estimatedMinutes: 30, doToday: true }),
    taskBase('tsk_demo_04', 'Design onboarding theme preview cards', { status: 'done', estimatedMinutes: 50, actualFocusSeconds: 3600, completedAt: dayOffsetDate(now, 1, 14).getTime() }),
    taskBase('tsk_demo_05', 'Write Linux packaging notes', { status: 'done', estimatedMinutes: 40, actualFocusSeconds: 2400, completedAt: dayOffsetDate(now, 2, 11).getTime() }),
    taskBase('tsk_demo_06', 'Test high-contrast chart readability', { doToday: true, priority: 2, estimatedMinutes: 35, actualFocusSeconds: 1800, scheduledStart: dayOffsetDate(now, 0, 10, 0).getTime(), scheduledEnd: dayOffsetDate(now, 0, 10, 45).getTime() }),
    taskBase('tsk_demo_07', 'Draft changelog for v0.1.0-alpha', { doToday: true, priority: 2, dueDate: todayKey, estimatedMinutes: 30 }),
    taskBase('tsk_demo_08', 'Review weekly focus pause ratios', { projectId: 'prj_demo_ops', status: 'done', estimatedMinutes: 25, actualFocusSeconds: 1500, completedAt: dayOffsetDate(now, 3, 18).getTime() }),
    taskBase('tsk_demo_09', 'Plan next sprint milestones', { projectId: 'prj_demo_ops', dueDate: tomorrowKey, estimatedMinutes: 45 }),
    taskBase('tsk_demo_10', 'Tidy up inbox notes and wiki links', { projectId: 'prj_demo_ops', status: 'inbox', dueDate: null, estimatedMinutes: 20 }),
    taskBase('tsk_demo_11', 'Prep 5K morning jog route', { projectId: 'prj_demo_health', status: 'done', estimatedMinutes: 15, actualFocusSeconds: 900, completedAt: dayOffsetDate(now, 4, 7).getTime() }),
    taskBase('tsk_demo_12', 'Book annual checkup', { projectId: 'prj_demo_health', status: 'waiting', dueDate: twoDaysLater, estimatedMinutes: 15, urgent: false }),
    taskBase('tsk_demo_13', 'Meal prep high-protein lunches', { projectId: 'prj_demo_health', dueDate: tomorrowKey, estimatedMinutes: 60 }),
    taskBase('tsk_demo_14', 'Benchmarks for SVG chart resizing', { status: 'done', estimatedMinutes: 40, actualFocusSeconds: 3000, completedAt: dayOffsetDate(now, 5, 16).getTime() }),
    taskBase('tsk_demo_15', 'Reply to community feedback thread', { status: 'inbox', dueDate: null, important: false, estimatedMinutes: 20 }),
    taskBase('tsk_demo_16', 'Archive completed October milestones', { projectId: 'prj_demo_ops', status: 'done', estimatedMinutes: 20, actualFocusSeconds: 1200, completedAt: dayOffsetDate(now, 6, 15).getTime() }),
    taskBase('tsk_demo_17', 'Update README quick-start guide', { parentId: 'tsk_demo_07', depth: 1, estimatedMinutes: 15, status: 'todo' }),
    taskBase('tsk_demo_18', 'Sleep before 11 PM tonight', { projectId: 'prj_demo_health', doToday: true, priority: 3, estimatedMinutes: null, important: true }),
  ];

  // 5 Habits across all 4 archetypes (binary, numeric, duration, quit)
  const habits: Habit[] = [
    { ...base, id: 'hab_demo_walk', name: 'Morning Sunlight Walk', archetype: 'binary', routine: 'morning', colorHex: '#10B981', frequency: { type: 'daily' }, targetValue: 1, miniTargetValue: null, tagIds: [], archived: false, sortOrder: 0 },
    { ...base, id: 'hab_demo_water', name: 'Drink Water', archetype: 'numeric', routine: 'anytime', colorHex: '#3B82F6', frequency: { type: 'daily' }, targetValue: 8, miniTargetValue: 4, unitLabel: 'glasses', tagIds: [], archived: false, sortOrder: 1 },
    { ...base, id: 'hab_demo_read', name: 'Deep Reading', archetype: 'duration', routine: 'evening', colorHex: '#8B5CF6', frequency: { type: 'daily' }, targetValue: 30, miniTargetValue: 10, unitLabel: 'min', tagIds: [], archived: false, sortOrder: 2 },
    { ...base, id: 'hab_demo_scroll', name: 'No Late-Night Doomscroll', archetype: 'quit', routine: 'evening', colorHex: '#F59E0B', frequency: { type: 'daily' }, targetValue: 1, miniTargetValue: null, tagIds: [], archived: false, sortOrder: 3 },
    { ...base, id: 'hab_demo_journal', name: '5-Line Reflection', archetype: 'binary', routine: 'evening', colorHex: '#EC4899', frequency: { type: 'weekdays', weekdays: [1, 2, 3, 4, 5] }, targetValue: 1, miniTargetValue: null, tagIds: [], archived: false, sortOrder: 4 },
  ];

  const habit_logs: HabitLogEntry[] = [];
  for (let d = 0; d < 14; d++) {
    const dk = toLocalDateKey(dayOffsetDate(now, d));
    const logTs = dayOffsetDate(now, d, 20).getTime();
    if (d % 4 !== 3) habit_logs.push({ ...base, id: `hlg_demo_w_${d}`, createdAt: logTs, updatedAt: logTs, habitId: 'hab_demo_walk', dateKey: dk, status: 'completed', value: 1 });
    habit_logs.push({ ...base, id: `hlg_demo_h2o_${d}`, createdAt: logTs, updatedAt: logTs, habitId: 'hab_demo_water', dateKey: dk, status: d % 3 === 0 ? 'partial' : 'completed', value: d % 3 === 0 ? 5 : 8 });
    if (d % 5 !== 2) habit_logs.push({ ...base, id: `hlg_demo_rd_${d}`, createdAt: logTs, updatedAt: logTs, habitId: 'hab_demo_read', dateKey: dk, status: 'completed', value: 30 });
    habit_logs.push({ ...base, id: `hlg_demo_qt_${d}`, createdAt: logTs, updatedAt: logTs, habitId: 'hab_demo_scroll', dateKey: dk, status: d === 6 ? 'relapsed' : 'completed', value: d === 6 ? 0 : 1 });
    if (d % 2 === 0) habit_logs.push({ ...base, id: `hlg_demo_jr_${d}`, createdAt: logTs, updatedAt: logTs, habitId: 'hab_demo_journal', dateKey: dk, status: 'completed', value: 1 });
  }

  // 16 realistic Focus Sessions over 14 days (strict pauseEvents vs breakEvents separation)
  const distractions: DistractionTag[] = ['phone', 'people', 'context_switch', 'fatigue'];
  const focus_sessions: FocusSession[] = Array.from({ length: 16 }, (_, idx) => {
    const daysAgo = Math.min(13, Math.floor((idx * 13) / 15));
    const hour = idx % 3 === 0 ? 9 : idx % 3 === 1 ? 14 : 19;
    const start = dayOffsetDate(now, daysAgo, hour, (idx % 2) * 15).getTime();
    const netWorkSec = (idx % 4 === 0 ? 50 : idx % 2 === 0 ? 35 : 25) * 60;
    const pauseSec = idx % 3 === 0 ? 180 : idx % 5 === 0 ? 420 : 60;
    const breakSec = 300;
    const projId = idx % 4 === 0 ? 'prj_demo_ops' : idx % 5 === 0 ? 'prj_demo_health' : 'prj_demo_launch';
    const taskId = idx % 2 === 0 ? 'tsk_demo_01' : 'tsk_demo_04';
    return {
      ...base,
      id: `foc_demo_${String(idx + 1).padStart(2, '0')}`,
      createdAt: start,
      updatedAt: start + (netWorkSec + pauseSec) * 1000,
      mode: idx % 3 === 0 ? 'flow' : 'pomodoro',
      startedAt: start,
      endedAt: start + (netWorkSec + pauseSec) * 1000,
      dateKey: toLocalDateKey(new Date(start)),
      linkedTaskId: taskId,
      linkedProjectId: projId,
      linkedHabitId: idx % 4 === 2 ? 'hab_demo_read' : null,
      taskSnapshotTitle: taskId === 'tsk_demo_01' ? 'Finalize offline release checklist' : 'Design onboarding theme preview cards',
      projectSnapshotName: projId === 'prj_demo_ops' ? 'Weekly Planning' : projId === 'prj_demo_health' ? 'Fitness & Sleep' : 'Q4 App Launch',
      tagIds: [],
      targetWorkSec: netWorkSec,
      netWorkSec,
      totalPauseSec: pauseSec,
      totalBreakSec: breakSec,
      pauseEvents: pauseSec > 0 ? [{ startedAt: start + 600_000, endedAt: start + 600_000 + pauseSec * 1000, durationSec: pauseSec, distractionTag: distractions[idx % distractions.length], breachedPauseLimit: pauseSec >= 420 }] : [],
      breakEvents: [{ startedAt: start + netWorkSec * 1000, endedAt: start + (netWorkSec + breakSec) * 1000, durationSec: breakSec, breakType: 'short' }],
      overtimeSec: 0,
      completed: true,
      aborted: false,
      manualEntry: false,
      flowRating: idx % 3 === 0 ? 'deep_flow' : 'normal',
    };
  });

  const calendar_events: CalendarEvent[] = [
    { ...base, id: 'cal_demo_01', title: 'Deep Work Sprint', startAt: dayOffsetDate(now, 0, 9, 0).getTime(), endAt: dayOffsetDate(now, 0, 11, 0).getTime(), allDay: false, colorHex: '#3B82F6', recurrence: null, tagIds: [] },
    { ...base, id: 'cal_demo_02', title: 'Weekly Planning Sync', startAt: dayOffsetDate(now, 0, 15, 0).getTime(), endAt: dayOffsetDate(now, 0, 15, 45).getTime(), allDay: false, colorHex: '#8B5CF6', recurrence: null, tagIds: [] },
    { ...base, id: 'cal_demo_03', title: 'Morning 5K Run', startAt: dayOffsetDate(now, -1, 7, 0).getTime(), endAt: dayOffsetDate(now, -1, 7, 45).getTime(), allDay: false, colorHex: '#10B981', recurrence: null, tagIds: [] },
    { ...base, id: 'cal_demo_04', title: 'Release Freeze Day', startAt: dayOffsetDate(now, -2, 0, 0).getTime(), endAt: dayOffsetDate(now, -2, 23, 59).getTime(), allDay: true, colorHex: '#F59E0B', recurrence: null, tagIds: [] },
  ];

  const note_folders: NoteFolder[] = [
    { ...base, id: 'fld_demo_daily', name: 'Daily Notes', parentId: null, systemKey: 'daily_notes', sortOrder: 0 },
  ];

  const notes: Note[] = [
    { ...base, id: 'not_demo_01', title: 'Q4 Launch Plan', folderId: null, contentMd: '# Q4 Launch Plan\n\nKey focus areas before shipping:\n- Complete [[Release Checklist]]\n- Review [[Focus Calibration Notes]]\n- Keep daily habits steady during launch week.', pinned: true, tagIds: [], wordCount: 24, readingTimeMin: 1 },
    { ...base, id: 'not_demo_02', title: 'Release Checklist', folderId: null, contentMd: '# Release Checklist\n\n- Verify AES-256 vault unlock\n- Test [[Smart Merge Notes]] across Linux & Android\n- Confirm zero telemetry in Network tab', pinned: false, tagIds: [], wordCount: 22, readingTimeMin: 1 },
    { ...base, id: 'not_demo_03', title: 'Focus Calibration Notes', folderId: null, contentMd: '# Focus Calibration Notes\n\nMorning blocks (`09:00–12:00`) consistently show higher deep flow and fewer phone pauses than late afternoon sessions.\n\nRelated: [[Q4 Launch Plan]]', pinned: false, tagIds: [], wordCount: 23, readingTimeMin: 1 },
    { ...base, id: 'not_demo_04', title: 'Smart Merge Notes', folderId: null, contentMd: '# Smart Merge Notes\n\nUsing deterministic `updatedAt` timestamps keeps offline multi-device merges predictable and idempotent.', pinned: false, tagIds: [], wordCount: 14, readingTimeMin: 1 },
    { ...base, id: 'not_demo_05', title: `Daily Note — ${todayKey}`, folderId: 'fld_demo_daily', dateKey: todayKey, contentMd: `# ${todayKey}\n\nFeeling focused this morning. Main target is finishing [[Q4 Launch Plan]] review items.`, pinned: false, tagIds: [], wordCount: 15, readingTimeMin: 1 },
    { ...base, id: 'not_demo_06', title: `Daily Note — ${toLocalDateKey(dayOffsetDate(now, 1))}`, folderId: 'fld_demo_daily', dateKey: toLocalDateKey(dayOffsetDate(now, 1)), contentMd: `# ${toLocalDateKey(dayOffsetDate(now, 1))}\n\nWrapped up theme preview cards and hit 8/8 glasses of water. See [[Focus Calibration Notes]].`, pinned: false, tagIds: [], wordCount: 17, readingTimeMin: 1 },
  ];

  const entity_links: EntityLink[] = [
    { ...base, id: 'lnk_demo_01', sourceType: 'note', sourceId: 'not_demo_01', targetType: 'note', targetId: 'not_demo_02', relation: 'wiki_link' },
    { ...base, id: 'lnk_demo_02', sourceType: 'note', sourceId: 'not_demo_01', targetType: 'note', targetId: 'not_demo_03', relation: 'wiki_link' },
    { ...base, id: 'lnk_demo_03', sourceType: 'note', sourceId: 'not_demo_02', targetType: 'note', targetId: 'not_demo_04', relation: 'wiki_link' },
    { ...base, id: 'lnk_demo_04', sourceType: 'note', sourceId: 'not_demo_05', targetType: 'note', targetId: 'not_demo_01', relation: 'wiki_link' },
  ];

  const reviews: ReviewRecord[] = [
    {
      ...base,
      id: 'rev_demo_daily',
      periodType: 'daily',
      periodKey: toLocalDateKey(dayOffsetDate(now, 1)),
      mitTaskIds: ['tsk_demo_04'],
      reflectionMd: 'Steady morning deep work block. Kept phone in another room.',
      winsMd: 'Finished onboarding theme cards ahead of estimate.',
      lessonsMd: 'Mute notifications before afternoon planning.',
      dayRating: 4,
      energyRating: 4,
      moodRating: 5,
      linkedNoteId: 'not_demo_06',
      metricsSnapshot: { completedTasks: 3, completedHabits: 4, netFocusSec: 7200, totalPauseSec: 360, estimateAccuracyPct: 86 },
    },
    {
      ...base,
      id: 'rev_demo_weekly',
      periodType: 'weekly',
      periodKey: getIsoWeekKey(dayOffsetDate(now, 7), 1),
      mitTaskIds: ['tsk_demo_01', 'tsk_demo_05'],
      reflectionMd: 'Consistent sleep boosted focus streaks noticeably.',
      winsMd: 'Completed 16 focus sessions across two weeks.',
      lessonsMd: 'Keep estimates closer to 1.2x initial gut feel.',
      dayRating: 5,
      energyRating: 4,
      moodRating: 4,
      linkedNoteId: null,
      metricsSnapshot: { completedTasks: 7, completedHabits: 24, netFocusSec: 21600, totalPauseSec: 1200, estimateAccuracyPct: 82 },
    },
  ];

  const lifelogs: LifeLogEntry[] = Array.from({ length: 7 }, (_, d) => {
    const dk = toLocalDateKey(dayOffsetDate(now, d));
    const wake = dayOffsetDate(now, d, 7, 0).getTime();
    const sleepMin = d % 3 === 0 ? 480 : d % 2 === 0 ? 450 : 390;
    return {
      ...base,
      id: `log_demo_slp_${d}`,
      dateKey: dk,
      timestamp: wake,
      category: d % 2 === 0 ? 'sleep' : 'mood_energy',
      sleepStartAt: d % 2 === 0 ? wake - sleepMin * 60_000 : null,
      wakeAt: d % 2 === 0 ? wake : null,
      sleepDurationMin: d % 2 === 0 ? sleepMin : null,
      moodScore: d % 3 === 0 ? 5 : 4,
      energyScore: d % 2 === 0 ? 4 : 3,
      text: d % 2 === 0 ? 'Rested morning start' : 'Moderate afternoon energy',
      tagIds: [],
    };
  });

  return {
    areas,
    projects,
    tasks,
    habits,
    habit_logs,
    focus_sessions,
    calendar_events,
    note_folders,
    notes,
    entity_links,
    reviews,
    lifelogs,
  };
}
