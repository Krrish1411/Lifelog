// LifeLog OS — 46-Flag Feature Registry & Essentials/Pro Presets
// Verbatim from docs/specs/FEATURE_FLAGS.md

export const PRO_PRESET = {
  'module.tasks': true,
  'module.focus': true,
  'module.notes': true,
  'module.review': true,
  'module.habits': true,
  'module.calendar': true,
  'module.lifelog': true,
  'module.reports': true,
  'tasks.proStatuses': true,
  'tasks.microStepsLevel2': true,
  'tasks.dependencies': true,
  'tasks.energyTags': true,
  'tasks.eisenhowerAndKanban': true,
  'tasks.wipLimitGuard': true,
  'tasks.autoCompleteParentPrompt': true,
  'tasks.todayHabitStrip': true,
  'habits.miniTargets': true,
  'habits.quitArchetype': true,
  'habits.strengthScore': true,
  'habits.calendarOverlay': true,
  'focus.countdownAndFlowModes': true,
  'focus.pauseDistractionChips': true,
  'focus.pauseLimitAlert': true,
  'focus.postSessionRating': true,
  'focus.afkIdleDetection': true,
  'focus.ambientSounds': true,
  'focus.zenModeAndMiniPill': true,
  'calendar.plannedVsActual': true,
  'calendar.pureEvents': true,
  'calendar.icsInterop': true,
  'notes.wikiLinksAndBacklinks': true,
  'notes.knowledgeGraph': true,
  'notes.templates': true,
  'notes.latexMath': true,
  'notes.revisionHistory': true,
  'review.morningStartup': true,
  'review.weeklyAndMonthly': true,
  'review.nudgeNotifications': true,
  'lifelog.sleepTracker': true,
  'lifelog.moodEnergyTracker': true,
  'lifelog.quickTimelineEvents': true,
  'lifelog.manualContextTags': true,
  'ui.desktopSplitView': true,
  'ui.perModuleAccentTint': true,
  'ui.customShortcuts': true,
  'ui.privacyBlurButton': true,
} as const;

export type FeatureFlagKey = keyof typeof PRO_PRESET;

export const ESSENTIALS_PRESET: Record<FeatureFlagKey, boolean> = {
  'module.tasks': true,
  'module.focus': true,
  'module.notes': true,
  'module.review': true,
  'module.habits': false,
  'module.calendar': false,
  'module.lifelog': false,
  'module.reports': false,
  'tasks.proStatuses': false,
  'tasks.microStepsLevel2': false,
  'tasks.dependencies': false,
  'tasks.energyTags': false,
  'tasks.eisenhowerAndKanban': false,
  'tasks.wipLimitGuard': false,
  'tasks.autoCompleteParentPrompt': true,
  'tasks.todayHabitStrip': false,
  'habits.miniTargets': false,
  'habits.quitArchetype': false,
  'habits.strengthScore': true,
  'habits.calendarOverlay': false,
  'focus.countdownAndFlowModes': false,
  'focus.pauseDistractionChips': false,
  'focus.pauseLimitAlert': true,
  'focus.postSessionRating': false,
  'focus.afkIdleDetection': false,
  'focus.ambientSounds': true,
  'focus.zenModeAndMiniPill': true,
  'calendar.plannedVsActual': false,
  'calendar.pureEvents': false,
  'calendar.icsInterop': false,
  'notes.wikiLinksAndBacklinks': false,
  'notes.knowledgeGraph': false,
  'notes.templates': false,
  'notes.latexMath': false,
  'notes.revisionHistory': true,
  'review.morningStartup': false,
  'review.weeklyAndMonthly': false,
  'review.nudgeNotifications': true,
  'lifelog.sleepTracker': false,
  'lifelog.moodEnergyTracker': false,
  'lifelog.quickTimelineEvents': false,
  'lifelog.manualContextTags': false,
  'ui.desktopSplitView': false,
  'ui.perModuleAccentTint': false,
  'ui.customShortcuts': false,
  'ui.privacyBlurButton': true,
};

export interface FeatureFlagMeta {
  key: FeatureFlagKey;
  category:
    | 'Modules'
    | 'Task OS'
    | 'Habit OS'
    | 'Focus OS'
    | 'Calendar OS'
    | 'Notes OS'
    | 'Review OS'
    | 'LifeLog OS'
    | 'UI & Shell';
  label: string;
  description: string;
}

export const FEATURE_FLAG_CATALOG: FeatureFlagMeta[] = [
  { key: 'module.tasks', category: 'Modules', label: 'Task OS', description: 'Task OS visibility (core)' },
  { key: 'module.focus', category: 'Modules', label: 'Focus OS', description: 'Focus OS visibility (core)' },
  { key: 'module.notes', category: 'Modules', label: 'Notes OS', description: 'Notes OS visibility (core)' },
  { key: 'module.review', category: 'Modules', label: 'Review OS', description: 'Daily/Weekly/Monthly reviews' },
  { key: 'module.habits', category: 'Modules', label: 'Habit OS', description: 'Habit tracking visibility' },
  { key: 'module.calendar', category: 'Modules', label: 'Calendar OS', description: 'Calendar & time-blocking visibility' },
  { key: 'module.lifelog', category: 'Modules', label: 'LifeLog OS', description: 'Zero-fatigue LifeLog timeline visibility' },
  { key: 'module.reports', category: 'Modules', label: 'Reports OS', description: 'Reports & Insights visibility' },
  { key: 'tasks.proStatuses', category: 'Task OS', label: '6-Status Workflow', description: 'Full inbox/todo/in_progress/waiting/done/cancelled workflow' },
  { key: 'tasks.microStepsLevel2', category: 'Task OS', label: 'Level-2 Micro-Steps', description: 'Allow 2nd-level micro-steps under subtasks' },
  { key: 'tasks.dependencies', category: 'Task OS', label: 'Dependencies', description: 'Blocked-by task dependency linking' },
  { key: 'tasks.energyTags', category: 'Task OS', label: 'Energy Tags', description: 'Low/Medium/High energy selector on tasks' },
  { key: 'tasks.eisenhowerAndKanban', category: 'Task OS', label: 'Kanban & Matrix', description: 'Kanban Board & Eisenhower 2x2 Matrix views' },
  { key: 'tasks.wipLimitGuard', category: 'Task OS', label: 'WIP Limit Guard', description: 'Soft warning when Today exceeds WIP limit' },
  { key: 'tasks.autoCompleteParentPrompt', category: 'Task OS', label: 'Parent Auto-Complete Prompt', description: 'Prompt when all subtasks finish' },
  { key: 'tasks.todayHabitStrip', category: 'Task OS', label: 'Today Habit Strip', description: 'Collapsible Today habits strip atop Tasks' },
  { key: 'habits.miniTargets', category: 'Habit OS', label: 'Mini-Targets', description: 'Partial-credit threshold to preserve streak' },
  { key: 'habits.quitArchetype', category: 'Habit OS', label: 'Quit Habits', description: 'Negative/quit habit tracking mode' },
  { key: 'habits.strengthScore', category: 'Habit OS', label: 'Strength Score', description: '0-100% rolling strength score alongside streak' },
  { key: 'habits.calendarOverlay', category: 'Habit OS', label: 'Calendar Overlay', description: 'Show scheduled habits on Calendar OS' },
  { key: 'focus.countdownAndFlowModes', category: 'Focus OS', label: 'Countdown & Flow Modes', description: 'Enable Countdown and Flow stopwatch modes' },
  { key: 'focus.pauseDistractionChips', category: 'Focus OS', label: 'Pause Distraction Chips', description: '1-tap distraction reason chips when pausing' },
  { key: 'focus.pauseLimitAlert', category: 'Focus OS', label: 'Pause Limit Alert', description: 'Alert when single pause exceeds threshold' },
  { key: 'focus.postSessionRating', category: 'Focus OS', label: 'Post-Session Rating', description: 'Optional 5s flow quality rating toast' },
  { key: 'focus.afkIdleDetection', category: 'Focus OS', label: 'AFK Idle Detection', description: 'Desktop idle check while timer runs' },
  { key: 'focus.ambientSounds', category: 'Focus OS', label: 'Ambient Sounds', description: 'Offline Web Audio rain, noise, and tick' },
  { key: 'focus.zenModeAndMiniPill', category: 'Focus OS', label: 'Zen Mode & Mini-Pill', description: 'Fullscreen zen mode and floating timer pill' },
  { key: 'calendar.plannedVsActual', category: 'Calendar OS', label: 'Planned vs Actual', description: 'Split-column planned schedule vs focus overlay' },
  { key: 'calendar.pureEvents', category: 'Calendar OS', label: 'Pure Events', description: 'Non-checkable calendar events alongside tasks' },
  { key: 'calendar.icsInterop', category: 'Calendar OS', label: 'ICS Import/Export', description: 'Offline .ics calendar file interoperability' },
  { key: 'notes.wikiLinksAndBacklinks', category: 'Notes OS', label: 'Wiki-Links & Backlinks', description: '[[Wiki-Links]], task pills, and backlinks panel' },
  { key: 'notes.knowledgeGraph', category: 'Notes OS', label: 'Knowledge Graph', description: 'Unified global & local canvas knowledge graph' },
  { key: 'notes.templates', category: 'Notes OS', label: 'Note Templates', description: 'Custom templates with variable expansion' },
  { key: 'notes.latexMath', category: 'Notes OS', label: 'LaTeX Math', description: 'Inline and block math rendering in notes' },
  { key: 'notes.revisionHistory', category: 'Notes OS', label: 'Revision History', description: 'Last 10 local snapshots per note' },
  { key: 'review.morningStartup', category: 'Review OS', label: 'Morning Startup', description: 'Optional 60s Morning MIT lock banner' },
  { key: 'review.weeklyAndMonthly', category: 'Review OS', label: 'Weekly & Monthly', description: 'Weekly and Monthly review wizards' },
  { key: 'review.nudgeNotifications', category: 'Review OS', label: 'Review Nudges', description: 'Scheduled daily/weekly review notifications' },
  { key: 'lifelog.sleepTracker', category: 'LifeLog OS', label: 'Sleep Tracker', description: '1-tap sleep & wake logging' },
  { key: 'lifelog.moodEnergyTracker', category: 'LifeLog OS', label: 'Mood & Energy', description: '1-5 mood & energy check-in chips' },
  { key: 'lifelog.quickTimelineEvents', category: 'LifeLog OS', label: 'Quick Timeline Moments', description: '1-line manual timeline entries' },
  { key: 'lifelog.manualContextTags', category: 'LifeLog OS', label: 'Manual Context Tags', description: 'Manual context chips (zero GPS)' },
  { key: 'ui.desktopSplitView', category: 'UI & Shell', label: 'Desktop Split-View', description: 'Side-by-side 2-pane module view on desktop' },
  { key: 'ui.perModuleAccentTint', category: 'UI & Shell', label: 'Per-Module Accent Tint', description: 'Distinct subtle accent tint per OS module' },
  { key: 'ui.customShortcuts', category: 'UI & Shell', label: 'Custom Shortcuts', description: 'Click-to-record keyboard shortcuts editor' },
  { key: 'ui.privacyBlurButton', category: 'UI & Shell', label: 'Privacy Blur Button', description: '1-tap privacy mask toggle in header' },
];

export function getPresetFlags(mode: 'essentials' | 'pro'): Record<FeatureFlagKey, boolean> {
  return mode === 'pro' ? { ...PRO_PRESET } : { ...ESSENTIALS_PRESET };
}

export function isFeatureEnabled(
  flags: Record<string, boolean>,
  key: FeatureFlagKey,
): boolean {
  if (Object.prototype.hasOwnProperty.call(flags, key)) {
    return Boolean(flags[key]);
  }
  return ESSENTIALS_PRESET[key];
}
