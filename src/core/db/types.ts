// LifeLog OS — Single Source of Truth Core Data Schema
// Verbatim from docs/specs/DATA_SCHEMA.md

export type EntityType =
  | 'area'
  | 'project'
  | 'section'
  | 'task'
  | 'habit'
  | 'habit_log'
  | 'focus_session'
  | 'calendar_event'
  | 'reminder'
  | 'note_folder'
  | 'note'
  | 'note_revision'
  | 'note_template'
  | 'media'
  | 'review'
  | 'lifelog'
  | 'entity_link'
  | 'tag';

export interface BaseEntity {
  id: string;
  schemaVersion: number;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
  isDemoData?: boolean;
}

export type VaultProtectionMode = 'password' | 'os_keyring';

export interface WrappedDekPayload {
  alg: 'AES-256-GCM';
  ivB64: string;
  ciphertextB64: string;
}

export interface PasswordKdfParams {
  kdf: 'PBKDF2-SHA256';
  iterations: 600000;
  saltB64: string;
}

export interface VaultHeaderRecord {
  id: 'vault_header';
  vaultVersion: 1;
  vaultId: string;
  protectionMode: VaultProtectionMode;
  passwordKdf?: PasswordKdfParams;
  passwordWrappedDek?: WrappedDekPayload;
  recoveryKdf?: PasswordKdfParams;
  recoveryWrappedDek?: WrappedDekPayload;
  biometricEnabled: boolean;
  backupOnlyPasswordEnabled: boolean;
  backupOnlyKdf?: PasswordKdfParams;
  backupOnlyVerifierB64?: string;
  createdAt: number;
  updatedAt: number;
}

export interface EncryptedRecordEnvelope {
  id: string;
  updatedAt: number;
  deletedAt: number | null;
  ivB64: string;
  ciphertextB64: string;
}

export interface GlobalTag extends BaseEntity {
  id: `tag_${string}`;
  name: string;
  displayName: string;
  colorHex?: string;
}

export type LinkRelation = 'wiki_link' | 'embedded_task' | 'embedded_habit' | 'manual_link';

export interface EntityLink extends BaseEntity {
  id: `lnk_${string}`;
  sourceType: 'note' | 'task' | 'habit' | 'project';
  sourceId: string;
  targetType: 'note' | 'task' | 'habit' | 'project';
  targetId: string;
  relation: LinkRelation;
}

// Task OS
export type TaskStatus =
  | 'inbox'
  | 'todo'
  | 'in_progress'
  | 'waiting'
  | 'done'
  | 'cancelled';

export type TaskPriority = 1 | 2 | 3 | 4;
export type EnergyLevel = 'low' | 'medium' | 'high';

export interface Area extends BaseEntity {
  id: `area_${string}`;
  name: string;
  colorHex: string;
  icon?: string;
  sortOrder: number;
}

export interface Project extends BaseEntity {
  id: `prj_${string}`;
  areaId: `area_${string}` | null;
  name: string;
  description?: string;
  colorHex: string;
  icon?: string;
  archived: boolean;
  sortOrder: number;
}

export interface Section extends BaseEntity {
  id: `sec_${string}`;
  projectId: `prj_${string}`;
  name: string;
  sortOrder: number;
}

export interface RecurrenceRule {
  mode: 'fixed' | 'after_completion';
  unit: 'day' | 'week' | 'month' | 'year';
  interval: number;
  weekdays?: number[];
  monthDay?: number;
  endDate?: string | null;
}

export interface Task extends BaseEntity {
  id: `tsk_${string}`;
  title: string;
  descriptionMd: string;
  status: TaskStatus;
  priority: TaskPriority;
  projectId: `prj_${string}` | null;
  sectionId: `sec_${string}` | null;
  parentId: `tsk_${string}` | null;
  depth: 0 | 1 | 2;
  dueDate: string | null;
  scheduledStart: number | null;
  scheduledEnd: number | null;
  doToday: boolean;
  estimatedMinutes: number | null;
  estimateIsManualOverride: boolean;
  actualFocusSeconds: number;
  urgent: boolean;
  important: boolean;
  energyLevel: EnergyLevel | null;
  defaultFocusPresetId: string | null;
  blockedBy: `tsk_${string}`[];
  tagIds: `tag_${string}`[];
  recurrence: RecurrenceRule | null;
  missedDates: string[];
  completedAt: number | null;
  sortOrder: number;
}

// Habit OS
export type HabitArchetype = 'binary' | 'numeric' | 'duration' | 'quit';
export type HabitRoutine = 'morning' | 'afternoon' | 'evening' | 'anytime';

export interface HabitFrequency {
  type: 'daily' | 'weekdays' | 'times_per_week' | 'every_n_days';
  weekdays?: number[];
  timesPerWeek?: number;
  everyNDays?: number;
}

export interface Habit extends BaseEntity {
  id: `hab_${string}`;
  name: string;
  description?: string;
  archetype: HabitArchetype;
  routine: HabitRoutine;
  colorHex: string;
  icon?: string;
  frequency: HabitFrequency;
  targetValue: number;
  miniTargetValue: number | null;
  unitLabel?: string;
  calendarStartMinutes?: number | null;
  calendarDurationMinutes?: number | null;
  tagIds: `tag_${string}`[];
  archived: boolean;
  sortOrder: number;
}

export type HabitLogStatus =
  | 'completed'
  | 'partial'
  | 'skipped_rest'
  | 'vacation_freeze'
  | 'relapsed'
  | 'missed';

export interface HabitLogEntry extends BaseEntity {
  id: `hlg_${string}`;
  habitId: `hab_${string}`;
  dateKey: string;
  status: HabitLogStatus;
  value: number;
  note?: string;
  linkedFocusSessionId?: `foc_${string}` | null;
}

export interface VacationWindow {
  id: string;
  startDate: string;
  endDate: string;
  reason?: string;
  active: boolean;
}

// Focus OS — pauseEvents and breakEvents strictly separate
export type FocusMode = 'pomodoro' | 'countdown' | 'flow';
export type DistractionTag = 'phone' | 'people' | 'fatigue' | 'bio' | 'context_switch' | 'urgent' | 'other';
export type BreakType = 'short' | 'long' | 'flow_recovery' | 'converted_pause';
export type FlowRating = 'distracted' | 'normal' | 'deep_flow';

export interface PauseEvent {
  startedAt: number;
  endedAt: number | null;
  durationSec: number;
  distractionTag?: DistractionTag | null;
  breachedPauseLimit: boolean;
}

export interface BreakEvent {
  startedAt: number;
  endedAt: number | null;
  durationSec: number;
  breakType: BreakType;
}

export interface FocusSession extends BaseEntity {
  id: `foc_${string}`;
  mode: FocusMode;
  startedAt: number;
  endedAt: number | null;
  dateKey: string;
  linkedTaskId: `tsk_${string}` | null;
  linkedProjectId: `prj_${string}` | null;
  linkedHabitId: `hab_${string}` | null;
  taskSnapshotTitle: string | null;
  projectSnapshotName: string | null;
  tagIds: `tag_${string}`[];
  targetWorkSec: number | null;
  netWorkSec: number;
  totalPauseSec: number;
  totalBreakSec: number;
  pauseEvents: PauseEvent[];
  breakEvents: BreakEvent[];
  overtimeSec: number;
  completed: boolean;
  aborted: boolean;
  manualEntry: boolean;
  flowRating: FlowRating | null;
  sessionNote?: string;
}

export interface FocusPreset {
  id: string;
  name: string;
  workMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  cyclesBeforeLongBreak: number;
  autoStartBreak: boolean;
  autoStartWork: boolean;
}

// Calendar OS & Reminders
export interface CalendarEvent extends BaseEntity {
  id: `cal_${string}`;
  title: string;
  description?: string;
  startAt: number;
  endAt: number;
  allDay: boolean;
  colorHex: string;
  location?: string;
  recurrence: RecurrenceRule | null;
  tagIds: `tag_${string}`[];
  icsUid?: string;
}

export interface ReminderTrigger extends BaseEntity {
  id: `rem_${string}`;
  entityType: 'task' | 'calendar_event' | 'habit' | 'review';
  entityId: string;
  triggerAt: number;
  offsetMinutes: number | null;
  label?: string;
  firedAt: number | null;
  snoozedUntil: number | null;
  dismissed: boolean;
}

// Notes OS
export type SystemFolderKey = 'daily_notes' | 'reviews_weekly' | 'reviews_monthly' | 'templates';

export interface NoteFolder extends BaseEntity {
  id: `fld_${string}`;
  name: string;
  parentId: `fld_${string}` | null;
  systemKey?: SystemFolderKey | null;
  sortOrder: number;
}

export interface Note extends BaseEntity {
  id: `not_${string}`;
  title: string;
  folderId: `fld_${string}` | null;
  contentMd: string;
  dateKey?: string | null;
  pinned: boolean;
  tagIds: `tag_${string}`[];
  wordCount: number;
  readingTimeMin: number;
}

export interface NoteRevision extends BaseEntity {
  id: `nrv_${string}`;
  noteId: `not_${string}`;
  titleSnapshot: string;
  contentMdSnapshot: string;
}

export interface NoteTemplate extends BaseEntity {
  id: `tpl_${string}`;
  name: string;
  description?: string;
  contentMd: string;
}

export interface MediaBlobRecord extends BaseEntity {
  id: `med_${string}`;
  noteId: `not_${string}`;
  fileName: string;
  mimeType: string;
  compressed: boolean;
  sizeBytes: number;
  dataB64: string;
}

// Review OS & LifeLog OS (ZERO GPS coordinates)
export type ReviewPeriodType = 'morning' | 'daily' | 'weekly' | 'monthly';

export interface ReviewRecord extends BaseEntity {
  id: `rev_${string}`;
  periodType: ReviewPeriodType;
  periodKey: string;
  mitTaskIds: `tsk_${string}`[];
  reflectionMd: string;
  winsMd?: string;
  lessonsMd?: string;
  dayRating: 1 | 2 | 3 | 4 | 5 | null;
  energyRating: 1 | 2 | 3 | 4 | 5 | null;
  moodRating: 1 | 2 | 3 | 4 | 5 | null;
  linkedNoteId: `not_${string}` | null;
  metricsSnapshot: {
    completedTasks: number;
    completedHabits: number;
    netFocusSec: number;
    totalPauseSec: number;
    estimateAccuracyPct: number | null;
  };
}

export type LifeLogCategory = 'sleep' | 'mood_energy' | 'quick_event' | 'context_tag';

export interface LifeLogEntry extends BaseEntity {
  id: `log_${string}`;
  dateKey: string;
  timestamp: number;
  category: LifeLogCategory;
  sleepStartAt?: number | null;
  wakeAt?: number | null;
  sleepDurationMin?: number | null;
  moodScore?: 1 | 2 | 3 | 4 | 5 | null;
  energyScore?: 1 | 2 | 3 | 4 | 5 | null;
  text?: string;
  contextLabel?: string;
  tagIds: `tag_${string}`[];
}

// User Settings & UI Engine
export type LayoutShellId = 'launcher_grid' | 'sidebar_studio' | 'compact_mobile';
export type VisualThemeId = 'clean_minimal' | 'liquid_glass' | 'warm_paper' | 'high_contrast' | 'amoled_black';
export type ColorMode = 'light' | 'dark' | 'system';
export type MotionLevel = 'fluid' | 'snappy' | 'none';
export type DensityLevel = 'compact' | 'comfortable' | 'spacious';

export interface ShortcutBinding {
  actionId: string;
  keys: string;
  isCustom: boolean;
}

export interface UserSettings {
  id: 'user_settings';
  schemaVersion: number;
  onboardingCompleted: boolean;
  appMode: 'essentials' | 'pro';
  featureFlags: Record<string, boolean>;
  layoutShell: LayoutShellId;
  visualTheme: VisualThemeId;
  colorMode: ColorMode;
  accentHex: string;
  perModuleAccentTint: boolean;
  fontFamily: 'inter' | 'system' | 'serif' | 'custom';
  customFontName?: string | null;
  fontSizePx: number;
  density: DensityLevel;
  motionLevel: MotionLevel;
  hapticsEnabled: boolean;
  privacyBlurActive: boolean;
  weekStartsOn: 0 | 1;
  dailyWipTaskLimit: number;
  dailyWipHoursLimit: number;
  pauseLimitAlertMinutes: number;
  afkIdleMinutes: number;
  activeFocusPresetId: string;
  focusPresets: FocusPreset[];
  mediaCompressionDesktopMobile: 'compressed' | 'uncompressed';
  autoBackupIncludeMedia: boolean;
  autoLockMinutes: 0 | 1 | 5 | 15 | 30 | -1;
  autoBackupEnabled: boolean;
  autoBackupRetentionDays: number;
  desktopBackupFolderPath: string | null;
  autoCheckUpdatesAndNotices: boolean;
  lastUpdateCheckAt: number | null;
  skippedReleaseTag: string | null;
  dismissedNoticeIds: string[];
  shortcuts: ShortcutBinding[];
  pinnedLauncherKpis: string[];
  vacationWindows: VacationWindow[];
  updatedAt: number;
}

// Backup Envelopes
export interface PlaintextBackupEnvelope {
  format: 'lifelog_os_backup';
  encrypted: false;
  schemaVersion: number;
  appVersion: string;
  exportedAt: number;
  includesMedia: boolean;
  stateSig: string;
  collections: Record<string, BaseEntity[]>;
  settings: UserSettings;
}

export interface EncryptedBackupEnvelope {
  format: 'lifelog_os_backup';
  encrypted: true;
  schemaVersion: number;
  appVersion: string;
  exportedAt: number;
  includesMedia: boolean;
  stateSig: string;
  kdf: PasswordKdfParams;
  ivB64: string;
  ciphertextB64: string;
}
