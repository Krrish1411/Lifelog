/* ------------------------------------------------------------------ */
/* LifeLog data model — everything below is persisted locally,         */
/* encrypted at rest with a device key (AES-GCM via Web Crypto).       */
/* ------------------------------------------------------------------ */

export type Priority = "low" | "medium" | "high" | "urgent";
export type LayoutMode = "planify" | "control" | "glass" | "zen" | "desk";
export type MobileLayoutMode = "classic" | "liquid";
export type ThemeMode = "dark" | "light";
export type UiMode = "classic" | "softhour";
export type UiEngine = "bento" | "swiss" | "glass" | "neopop";
export type SofthourTheme = "mocha" | "sage" | "blush" | "midnight" | "plum";
export type AmbientScene =
  | "auto"
  | "aurora"
  | "fireflies"
  | "lanterns"
  | "meadow"
  | "campfire"
  | "off";
export type LifeRingPillar = "body" | "mind" | "life";
export type FontPair = "inter" | "manrope" | "sora" | "outfit" | "plex" | "jakarta" | "nunito" | "system";
export type TimerMode = "pomodoro" | "countdown" | "flow";
export type ViewId =
  | "dashboard"
  | "tasks"
  | "focus"
  | "calendar"
  | "habits"
  | "notes"
  | "daylog"
  | "reports"
  | "review"
  | "settings";

/** Encrypted payload. `plain` is only used when Web Crypto is unavailable. */
export interface EncBlob {
  iv?: string;
  d?: string;
  plain?: string;
}

/** RRULE-style recurrence: daily / weekly / monthly with custom intervals. */
export interface Recurrence {
  freq: "daily" | "weekly" | "monthly";
  interval: number; // every N days/weeks/months
  byWeekday: number[]; // 0 = Monday … 6 = Sunday
  monthMode: "day" | "weekday";
  byMonthDay: number; // 1..31 when monthMode = "day"
  setPos: number; // 1..4 or -1 (last) when monthMode = "weekday"
}

export interface TaskTimeBlock {
  id: string;
  date: string | null; // ISO yyyy-mm-dd (null if unscheduled)
  time: string | null; // HH:mm start (null if unscheduled)
  durationMin: number;
  label?: string; // e.g. "Part 1", "Drafting"
  subtaskId?: string | null;
  done?: boolean;
  doneAt?: number | null;
}

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
  doneAt: number | null;
  estimateMin?: number;
  due?: string | null;
  dueTime?: string | null;
}

export interface Task {
  id: string;
  projectId: string;
  title: string;
  notes: string;
  emoji: string | null;
  priority: Priority;
  tags: string[]; // casing preserved exactly as typed
  estimateMin: number;
  due: string | null; // ISO yyyy-mm-dd
  dueTime: string | null; // HH:mm time-block start
  durationMin: number; // time-block length
  snoozedUntil: number | null;
  done: boolean;
  doneAt: number | null;
  createdAt: number;
  subtasks: Subtask[];
  recurrence: Recurrence | null;
  completions: { at: number }[]; // history for recurring tasks
  privateNote: EncBlob | null; // encrypted per-task note
  order?: number; // manual ordering
  timeBlocks?: TaskTimeBlock[]; // multi-block calendar scheduling
  linkedNoteIds?: string[]; // bi-directional note links
  pillar?: LifeRingPillar; // optional Body / Mind / Life ring override
}

export interface Project {
  id: string;
  name: string;
  emoji: string;
  color: string;
  createdAt: number;
  order?: number;
}

export interface Habit {
  id: string;
  name: string;
  emoji: string;
  color: string;
  createdAt: number;
  completions: string[]; // ISO dates
  time?: string; // scheduled time-block on calendar (HH:mm)
  order?: number; // ordering index
  frequency?: "daily" | "weekdays" | "custom";
  daysOfWeek?: number[]; // 0 = Monday .. 6 = Sunday
  durationMin?: number;
  targetCount?: number;
  dailyCounts?: Record<string, number>;
  linkedProjectId?: string | null;
  archived?: boolean;
  pillar?: LifeRingPillar; // optional Body / Mind / Life ring override
}

export interface Folder {
  id: string;
  name: string;
  pinned?: boolean;
}

/** Media attached to a note — stored inside the encrypted state envelope. */
export interface Attachment {
  id: string;
  kind: "image" | "video" | "audio";
  name: string;
  dataUrl: string;
  size: number; // bytes (pre-base64)
  createdAt: number;
}

export interface Note {
  id: string;
  title: string;
  folderId: string;
  createdAt: number;
  updatedAt: number;
  blob: EncBlob; // encrypted body
  daily: boolean; // true for DD-MMM-YYYY daily notes
  day: string | null; // ISO date for daily notes
  pinned?: boolean;
  attachments?: Attachment[];
  tags?: string[];
  icon?: string;
  parentNoteId?: string | null;
  outlinks?: string[];
}

export interface Pause {
  at: number;
  resumeAt: number | null;
}

export interface Session {
  id: string;
  taskId: string | null; // null = break
  subtaskId: string | null;
  mode: TimerMode | "break";
  startedAt: number;
  endedAt: number | null;
  plannedMin: number | null;
  pauses: Pause[];
  status: "running" | "done" | "stopped";
  updatedAt?: number;
  note?: string;
  timeBlockId?: string | null;
}

export interface DayLog {
  energy: number | null; // 1..5
  moodEmoji: string | null;
  mood: string;
  updatedAt: number | null;
}

/** Theme tokens the user can override individually (all contrast-checked). */
export type TokenKey = "text" | "mut" | "panel" | "panel2" | "line" | "ok" | "warn" | "danger";

export interface Settings {
  layout: LayoutMode;
  mobileLayout?: MobileLayoutMode;
  uiMode: UiMode;
  uiEngine?: UiEngine;
  softhourTheme: SofthourTheme;
  ambientScene: AmbientScene;
  themeMode: ThemeMode;
  designerTheme?: string;
  accent: string;
  bgDark: string;
  bgLight: string;
  tokens: Partial<Record<TokenKey, string>>; // per-token overrides
  greeting: "every" | "daily";
  profileName: string;
  customQuotes: string[]; // user-defined lines mixed into the launch greeting
  zenPanels: { plan: boolean; timer: boolean; checkin: boolean; insights: boolean };
  uiZoom: number; // 100–200 (%)
  fontPair: FontPair;
  customFontName: string | null; // family name registered from an uploaded font file
  reminderLeadMin: number;
  pomodoroMin: number;
  breakMin: number;
  countdownMin: number;
  notifyEnabled: boolean;
  soundEnabled?: boolean;
  soundFeedback?: boolean;
  showHabitsInTasks?: boolean;
  onboardingTourSeen?: boolean;
  tagOrder?: string[]; // ordered list of tag names
  taskSortMode?: "manual" | "due" | "priority";
  soundscape?: string;
  soundscapeVolume?: number; // 0..1
  dashboardWidgets?: Record<string, boolean>;
  reportWidgets: Record<string, boolean>;
  shortcuts: Record<string, string>; // action → key (lowercase; "space" for spacebar)
  /* Accessibility */
  reduceMotion: boolean;
  reduceTransparency: boolean;
  highContrast: boolean;
  /* Time format preference */
  timeFormat?: "12h" | "24h";
  /* User-defined LifeLog categories */
  customLifeLogCategories?: LifeLogCategory[];
  /* Enable or hide the LifeLog stream project */
  showLifeLogProject?: boolean;
  /* Gentle Milestone Support Coffee Prompt */
  lastSupportPromptShownAt?: number;
  muteSupportPrompt?: boolean;
  /* Zero-Cloud opt-in update check (off by default) */
  autoCheckUpdates?: boolean;
  /* Dual-mode sync setting (off | lan | relay) */
  syncMode?: "off" | "lan" | "relay";
  /* Auto-Contrast Eye-Comfort preset */
  eyeComfort?: "standard" | "soft" | "high";
  /* Compact UI density toggle */
  compactDensity?: boolean;
  /* Version skipped by user in UpdateModal */
  skippedUpdateVersion?: string | null;
}

/** Standard project ID dedicated to general life tracking / vibe coding / entertainment / learning */
export const LIFE_LOG_PROJECT_ID = "life-log-stream";

export interface LifeLogCategory {
  id: string;
  emoji: string;
  label: string;
  tag: string;
  type: "routine" | "learning" | "entertainment" | "creation" | "health";
}

export const LIFE_LOG_CATEGORIES: LifeLogCategory[] = [
  { id: "sleep", emoji: "😴", label: "Sleep / Rest", tag: "sleep", type: "health" },
  { id: "routine", emoji: "🧘", label: "Morning / Night Routine", tag: "routine", type: "routine" },
  { id: "watch", emoji: "📺", label: "Watch / YouTube", tag: "watch", type: "entertainment" },
  { id: "read", emoji: "📖", label: "Read / Research", tag: "read", type: "learning" },
  { id: "build", emoji: "🛠", label: "Build / Vibe Coding", tag: "build", type: "creation" },
  { id: "think", emoji: "💭", label: "Journal / Think", tag: "think", type: "routine" },
  { id: "move", emoji: "🏃", label: "Workout / Exercise", tag: "move", type: "health" },
  { id: "rest", emoji: "😌", label: "Rest / Leisure", tag: "rest", type: "routine" },
  { id: "social", emoji: "👥", label: "Social / Hangout", tag: "social", type: "routine" },
];

export const SHORTCUT_ACTIONS: { action: string; label: string }[] = [
  { action: "openDashboard", label: "Go to Dashboard" },
  { action: "openTasks", label: "Go to Tasks" },
  { action: "openFocus", label: "Go to Focus" },
  { action: "openCalendar", label: "Go to Calendar" },
  { action: "openHabits", label: "Go to Habits" },
  { action: "openNotes", label: "Go to Notes" },
  { action: "openDayLog", label: "Go to Day Log" },
  { action: "openReports", label: "Go to Reports" },
  { action: "openReview", label: "Go to Review" },
  { action: "openSettings", label: "Go to Settings" },
  { action: "newTask", label: "New task / Log entry" },
  { action: "newNote", label: "New note" },
  { action: "commandPalette", label: "Command Palette / Quick search" },
  { action: "togglePause", label: "Pause / resume running timer" },
  { action: "help", label: "Show shortcut help" },
];

export const DEFAULT_SHORTCUTS: Record<string, string> = {
  openDashboard: "H",
  openTasks: "T",
  openFocus: "F",
  openCalendar: "C",
  openHabits: "B",
  openNotes: "E",
  openDayLog: "D",
  openReports: "R",
  openReview: "V",
  openSettings: "S",
  newTask: "N",
  newNote: "M",
  commandPalette: "K",
  togglePause: "space",
  help: "?",
};

export interface Meta {
  createdAt: number;
  lastGreetingDay: string | null;
  hasSeenWelcome?: boolean;
  hasCompletedNamePrompt?: boolean;
  sundayResetFocus?: { text: string; weekStart: string; updatedAt: number } | null;
}

export interface State {
  version: number;
  projects: Project[];
  tasks: Task[];
  habits: Habit[];
  folders: Folder[];
  notes: Note[];
  sessions: Session[];
  dayLogs: Record<string, DayLog>;
  tagColors: Record<string, string>; // tag name (exact casing) → hex colour
  settings: Settings;
  meta: Meta;
  deleted?: {
    notes?: Record<string, number>; // id -> deletedAt epoch ms
    tasks?: Record<string, number>;
    projects?: Record<string, number>;
    habits?: Record<string, number>;
  };
}

export const REPORT_WIDGETS: { key: string; label: string; desc: string }[] = [
  { key: "timeOfDay", label: "Time-of-day rhythm", desc: "When during the day you actually work" },
  { key: "projects", label: "Projects breakdown", desc: "Tracked time per project in range" },
  { key: "tags", label: "Tags breakdown", desc: "Tracked time per tag in range" },
  { key: "estimates", label: "Estimate vs actual", desc: "Planned (estimates) vs tracked, clearly labeled" },
  { key: "estimateTasks", label: "Estimate calibration", desc: "Exactly which tasks / projects / tags ran over or under estimate" },
  { key: "streaks", label: "Habit streaks", desc: "Current, longest, shortest and skipping streaks" },
  { key: "energy", label: "Energy & mood", desc: "Daily check-ins across the range" },
  { key: "sessionQuality", label: "Session quality", desc: "Average & longest session, pauses" },
  { key: "weekdays", label: "Busiest weekdays", desc: "When during the week you work most" },
  { key: "topTags", label: "Top tags", desc: "Tracked time attributed via task tags" },
  { key: "insights", label: "Productivity insights", desc: "Auto-generated patterns from your history" },
  { key: "analytics", label: "Productivity analytics", desc: "Weekly focus trend with deltas vs last week" },
];

export const DEFAULT_SETTINGS: Settings = {
  layout: "planify",
  mobileLayout: "classic",
  uiMode: "softhour",
  uiEngine: "bento",
  softhourTheme: "midnight",
  ambientScene: "auto",
  themeMode: "dark",
  accent: "#FF4D3D",
  bgDark: "#090A0E",
  bgLight: "#F7F6F3",
  tokens: {},
  eyeComfort: "standard",
  compactDensity: false,
  greeting: "daily",
  profileName: "",
  customQuotes: [],
  zenPanels: { plan: true, timer: true, checkin: true, insights: true },
  uiZoom: 100,
  fontPair: "inter",
  customFontName: null,
  reminderLeadMin: 10,
  pomodoroMin: 25,
  breakMin: 5,
  countdownMin: 45,
  notifyEnabled: false,
  soundEnabled: true,
  soundFeedback: true,
  showHabitsInTasks: true,
  onboardingTourSeen: false,
  tagOrder: [],
  taskSortMode: "manual",
  soundscape: "none",
  soundscapeVolume: 0.5,
  dashboardWidgets: {
    greeting: true,
    focusMetric: true,
    quickTasks: true,
    upcomingSchedule: false,
    habitsRadar: true,
    dayCheckin: true,
    weeklyProgress: true,
    dailyNote: false,
    flashback: true,
  },
  showLifeLogProject: true,
  reportWidgets: {
    timeOfDay: true,
    projects: true,
    tags: true,
    estimates: true,
    streaks: true,
    energy: true,
    sessionQuality: true,
    weekdays: true,
    topTags: true,
    insights: true,
    estimateTasks: true,
    analytics: true,
  },
  shortcuts: { ...DEFAULT_SHORTCUTS },
  reduceMotion: false,
  reduceTransparency: false,
  highContrast: false,
  timeFormat: "12h",
  customLifeLogCategories: [],
  muteSupportPrompt: false,
  lastSupportPromptShownAt: 0,
  autoCheckUpdates: false,
  syncMode: "off",
  skippedUpdateVersion: null,
};

declare const __APP_VERSION__: string | undefined;
export const APP_VERSION = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "2.0.0";

export interface AppVersionInfo {
  version: string;
  releaseDate: string;
  minRequiredVersion?: string;
  changelog: string[];
  downloads: {
    windows?: string;
    windowsPortable?: string;
    mac?: string;
    macZip?: string;
    linux?: string;
    linuxDeb?: string;
    linuxTar?: string;
    android?: string;
  };
}

export const STATE_VERSION = 1;

/** Built-in motivational lines mixed with the user's own quotes at launch. */
export const QUOTES: string[] = [
  "Small hours, honestly logged, become a life you can look back on.",
  "You don't find time. You decide what it was for.",
  "Focus is a place. Go there on purpose.",
  "The streak you protect today protects you tomorrow.",
  "Done is a fact. Perfect is a rumour.",
  "What you measure, you can remember. What you remember, you can improve.",
  "One honest block of deep work beats ten busy ones.",
  "Your future self reads this log. Make it worth reading.",
  "Motion is not progress — but progress is motion, logged.",
  "Energy is a budget. Spend it where it compounds.",
  "The calendar is a promise. The log is the receipt.",
  "Show up. Start the timer. Let the record speak.",
  "Rest is a task too — schedule it like you mean it.",
  "A day reviewed is a day twice lived.",
];

/** Local bundled & crisp native OS font stacks (zero external CDN requests). */
export const FONT_PAIRS: Record<FontPair, { label: string; family: string }> = {
  inter: { label: "Inter (default)", family: "'Inter', system-ui, sans-serif" },
  manrope: { label: "Geometric Sans", family: "'Inter', 'Avenir Next', 'Segoe UI', system-ui, sans-serif" },
  sora: { label: "Modern Display", family: "'Inter', 'SF Pro Display', system-ui, sans-serif" },
  outfit: { label: "Rounded UI", family: "ui-rounded, 'SF Pro Rounded', 'Inter', system-ui, sans-serif" },
  plex: { label: "Editorial Sans", family: "'Inter', 'Helvetica Neue', Arial, sans-serif" },
  jakarta: { label: "Humanist Sans", family: "'Inter', 'Segoe UI', Ubuntu, system-ui, sans-serif" },
  nunito: { label: "Soft Sans", family: "ui-rounded, 'Inter', system-ui, sans-serif" },
  system: { label: "System Default (Native OS)", family: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Ubuntu, Cantarell, sans-serif" },
};

export interface SqliteAllData {
  meta: { key: string; value: string }[];
  tasks: { id: string; project_id?: string; updated_at: number; is_deleted: number; encrypted_payload: string }[];
  notes: { id: string; folder_id?: string; updated_at: number; is_deleted: number; encrypted_payload: string }[];
  attachments: { id: string; note_id: string; mime_type?: string; byte_size?: number; created_at?: number; encrypted_blob: string }[];
  habits: { id: string; updated_at: number; is_deleted: number; encrypted_payload: string }[];
  projects: { id: string; updated_at: number; is_deleted: number; encrypted_payload: string }[];
  folders: { id: string; updated_at: number; encrypted_payload: string }[];
  sessions: { id: string; started_at?: number; updated_at: number; encrypted_payload: string }[];
  dayLogs: { day_iso: string; updated_at: number; encrypted_payload: string }[];
  appSettings: { id: string; encrypted_payload: string }[];
}

export interface ElectronAPI {
  isElectron: boolean;
  platform: string;
  saveVault: (data: string) => Promise<{ success: boolean; path?: string; error?: string }>;
  loadVault: () => Promise<string | null>;
  saveAttachment: (id: string, data: string) => Promise<{ success: boolean; path?: string; error?: string }>;
  loadAttachment: (id: string) => Promise<string | null>;
  deleteAttachment: (id: string) => Promise<{ success: boolean; error?: string }>;
  getStorageInfo: () => Promise<{ dir: string; file: string; sqliteFile?: string; attachmentsDir?: string; platform: string }>;
  openStorageFolder: () => Promise<boolean>;
  openTimerPopout: () => Promise<boolean>;
  focusMainWindow?: () => Promise<boolean>;
  hideMainWindow?: () => Promise<boolean>;

  // SQLite IPC methods
  dbInit: () => Promise<{ success: boolean; path?: string; error?: string }>;
  dbLoadAll: () => Promise<SqliteAllData | null>;
  dbSaveRow: (table: string, row: Record<string, unknown>) => Promise<{ success: boolean; error?: string }>;
  dbDeleteRow: (table: string, id: string) => Promise<{ success: boolean; error?: string }>;
  dbBatchSave: (table: string, rows: Record<string, unknown>[]) => Promise<{ success: boolean; error?: string }>;
  dbReconcile: (table: string, activeIds: string[], idCol?: string) => Promise<{ success: boolean; error?: string }>;
  dbWipeAll: () => Promise<{ success: boolean; error?: string }>;
  dbExportBackup: () => Promise<{ success?: boolean; path?: string; canceled?: boolean; error?: string }>;
  dbImportBackup: () => Promise<{ success?: boolean; canceled?: boolean; error?: string }>;

  // Same-WiFi Direct LAN Sync IPC
  lanSyncStart: () => Promise<{
    running: boolean;
    lanIp: string;
    port: number;
    roomId: string;
    token: string;
    pubKeyB64: string;
    qrPayload: string;
    paired: boolean;
    peerName: string | null;
    startedAt: number;
    lastActivityAt: number;
  }>;
  lanSyncStop: () => Promise<{ running: boolean }>;
  lanSyncStatus: () => Promise<{
    running: boolean;
    lanIp: string;
    port: number;
    roomId: string;
    token: string;
    pubKeyB64: string;
    qrPayload: string;
    paired: boolean;
    peerName: string | null;
    startedAt: number;
    lastActivityAt: number;
  }>;
  lanSyncPushDelta: (payload: unknown) => Promise<{ ok: boolean; updatedAt: number }>;
  lanSyncPullIncoming?: () => Promise<unknown[]>;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
