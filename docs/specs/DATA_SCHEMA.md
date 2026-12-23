# LifeLog OS — Data Schema, Encryption & Migration Specification

> **Document Authority:** Exact TypeScript interfaces and IndexedDB contracts for `src/core/db/` and `src/core/crypto/`.
> **Zero-Guesswork Rule for Helium:** Copy these type names, union values, and ID prefixes verbatim. NEVER rename fields, add `"today"` to `TaskStatus`, or store plaintext user records in IndexedDB.

---

## 1. Universal Entity Identity & Base Contract

Every persisted domain entity uses a **prefixed UUIDv4** so cross-OS references, Knowledge Graph edges, and debug logs are self-describing:

| Entity | Prefix | Example |
|---|---|---|
| Area | `area_` | `area_8f3e...` |
| Project | `prj_` | `prj_4c91...` |
| Section | `sec_` | `sec_2a70...` |
| Task / Subtask / Micro-step | `tsk_` | `tsk_9b12...` |
| Habit | `hab_` | `hab_5d44...` |
| Habit Log | `hlg_` | `hlg_1e08...` |
| Focus Session | `foc_` | `foc_7f65...` |
| Calendar Event | `cal_` | `cal_3c22...` |
| Reminder Trigger | `rem_` | `rem_6a19...` |
| Note Folder | `fld_` | `fld_0b81...` |
| Note | `not_` | `not_9d33...` |
| Note Revision | `nrv_` | `nrv_4e11...` |
| Note Template | `tpl_` | `tpl_2c55...` |
| Media Attachment | `med_` | `med_8a77...` |
| Review Record | `rev_` | `rev_5f20...` |
| LifeLog Entry | `log_` | `log_1b99...` |
| Entity Link (Graph Edge) | `lnk_` | `lnk_7c41...` |
| Global Tag | `tag_` | `tag_3e62...` |

```ts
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
  schemaVersion: number;      // Current = 1
  createdAt: number;          // Epoch ms (UTC)
  updatedAt: number;          // Epoch ms (UTC) — drives Smart Merge & stateSig
  deletedAt: number | null;   // Soft-delete tombstone (auto-purged after 30 days)
  isDemoData?: boolean;       // True ONLY for lazy Sample Workspace records
}
```

---

## 2. Vault Cryptography & Record-Level AES-256-GCM Envelope

### 2.1 Master DEK + Dual Wrapper Architecture
* All domain records are encrypted with a single randomly generated 256-bit **DEK (Data Encryption Key)** using **AES-256-GCM** with a fresh 96-bit random IV per write.
* Adding, changing, or removing a vault password **ONLY re-wraps the 32-byte DEK** — never re-encrypts database records.

```ts
export type VaultProtectionMode = 'password' | 'os_keyring';

export interface WrappedDekPayload {
  alg: 'AES-256-GCM';
  ivB64: string;              // 12-byte random IV (base64)
  ciphertextB64: string;      // Wrapped 32-byte raw DEK
}

export interface PasswordKdfParams {
  kdf: 'PBKDF2-SHA256';
  iterations: 600000;
  saltB64: string;            // 16-byte random salt (base64)
}

export interface VaultHeaderRecord {
  id: 'vault_header';
  vaultVersion: 1;
  vaultId: string;            // UUID identifying this workspace
  protectionMode: VaultProtectionMode;
  passwordKdf?: PasswordKdfParams;
  passwordWrappedDek?: WrappedDekPayload;
  recoveryKdf?: PasswordKdfParams;
  recoveryWrappedDek?: WrappedDekPayload; // Optional 24-word local recovery phrase
  biometricEnabled: boolean;  // Android BIOMETRIC_STRONG flag
  backupOnlyPasswordEnabled: boolean;     // Optional backup password when protectionMode === 'os_keyring'
  backupOnlyKdf?: PasswordKdfParams;
  backupOnlyVerifierB64?: string;
  createdAt: number;
  updatedAt: number;
}
```

### 2.2 Encrypted IndexedDB Storage Envelope
Every entity table stores records wrapped in this exact envelope. Minimal non-sensitive sync metadata (`id`, `updatedAt`, `deletedAt`) remains indexed so fast queries, trash pruning, and `stateSig` computation work cleanly while **100% of user content** stays AES-256-GCM ciphertext.

```ts
export interface EncryptedRecordEnvelope {
  id: string;                 // Primary key (e.g., "tsk_...")
  updatedAt: number;          // Indexed for delta/merge & stateSig
  deletedAt: number | null;   // Indexed for 30-day trash purge
  ivB64: string;              // Unique 96-bit AES-GCM IV per write
  ciphertextB64: string;      // AES-256-GCM(UTF-8 JSON of entity, AAD = `${storeName}:${id}`)
}
```

> **AAD Binding Security Rule:** Always pass `additionalData = UTF8("${storeName}:${id}")` into `crypto.subtle.encrypt` / `decrypt` to prevent record-swapping attacks across IndexedDB object stores.

---

## 3. Domain Entity Schemas (All 9 OS Modules)

### 3.1 Global Tags & Bidirectional Entity Links (Unified Graph)
```ts
export interface GlobalTag extends BaseEntity {
  id: `tag_${string}`;
  name: string;               // Lowercase normalized slug, e.g. "ca-final"
  displayName: string;        // e.g. "CA Final"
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
```

### 3.2 Task OS (`Area`, `Project`, `Section`, `Task`)
> **CRITICAL LOCK:** `TaskStatus` MUST NEVER contain `"today"`. `Today` is strictly a dynamic smart view!

```ts
export type TaskStatus =
  | 'inbox'
  | 'todo'
  | 'in_progress'
  | 'waiting'
  | 'done'
  | 'cancelled';

export type TaskPriority = 1 | 2 | 3 | 4; // 1 = Urgent/P1, 4 = Low/P4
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
  interval: number;           // e.g. every 1 week, or 5 days after completion
  weekdays?: number[];        // 0 (Sun) - 6 (Sat) for fixed weekly
  monthDay?: number;          // 1 - 31 for fixed monthly
  endDate?: string | null;    // YYYY-MM-DD optional end
}

export interface Task extends BaseEntity {
  id: `tsk_${string}`;
  title: string;
  descriptionMd: string;
  status: TaskStatus;
  priority: TaskPriority;
  projectId: `prj_${string}` | null;
  sectionId: `sec_${string}` | null;

  // Hierarchy: 0 = Root Task, 1 = Subtask, 2 = Micro-step (toggleable in Feature Flags)
  parentId: `tsk_${string}` | null;
  depth: 0 | 1 | 2;

  // Scheduling & Time-Blocking (Single Source of Truth for Calendar OS)
  dueDate: string | null;          // Local YYYY-MM-DD
  scheduledStart: number | null;   // Epoch ms
  scheduledEnd: number | null;     // Epoch ms
  doToday: boolean;                // Explicit "Pin to Today" flag

  // Estimates & Rollup
  estimatedMinutes: number | null;
  estimateIsManualOverride: boolean; // If false and has children, UI displays sum of child estimates
  actualFocusSeconds: number;        // Cached aggregate updated by Focus OS events

  // Eisenhower & Productivity Metadata
  urgent: boolean;
  important: boolean;
  energyLevel: EnergyLevel | null;
  defaultFocusPresetId: string | null;
  blockedBy: `tsk_${string}`[];      // Task dependencies
  tagIds: `tag_${string}`[];

  // Recurrence & Completion
  recurrence: RecurrenceRule | null;
  missedDates: string[];             // Local YYYY-MM-DD dates missed (no duplicate overdue spam)
  completedAt: number | null;
  sortOrder: number;
}
```

### 3.3 Habit OS (`Habit`, `HabitLogEntry`, `VacationWindow`)
```ts
export type HabitArchetype = 'binary' | 'numeric' | 'duration' | 'quit';
export type HabitRoutine = 'morning' | 'afternoon' | 'evening' | 'anytime';

export interface HabitFrequency {
  type: 'daily' | 'weekdays' | 'times_per_week' | 'every_n_days';
  weekdays?: number[];        // 0-6
  timesPerWeek?: number;      // 1-7
  everyNDays?: number;        // >= 2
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
  targetValue: number;        // 1 for binary/quit, N for numeric, minutes for duration
  miniTargetValue: number | null; // Optional partial credit threshold that preserves streak
  unitLabel?: string;         // e.g. "pages", "glasses", "mins"

  // Optional Calendar Time-Block Overlay
  calendarStartMinutes?: number | null; // Minutes from midnight (0-1439)
  calendarDurationMinutes?: number | null;

  tagIds: `tag_${string}`[];
  archived: boolean;
  sortOrder: number;
}

export type HabitLogStatus =
  | 'completed'
  | 'partial'                 // Met miniTargetValue
  | 'skipped_rest'            // Planned rest day (preserves streak)
  | 'vacation_freeze'         // Global vacation/sick freeze
  | 'relapsed'                // For 'quit' habits (shame-free trigger log)
  | 'missed';

export interface HabitLogEntry extends BaseEntity {
  id: `hlg_${string}`;
  habitId: `hab_${string}`;
  dateKey: string;            // Local YYYY-MM-DD (unique per habitId + dateKey)
  status: HabitLogStatus;
  value: number;              // Achieved count or minutes
  note?: string;              // Optional 1-line check-in or relapse trigger note
  linkedFocusSessionId?: `foc_${string}` | null;
}

export interface VacationWindow {
  id: string;
  startDate: string;          // Local YYYY-MM-DD
  endDate: string;            // Local YYYY-MM-DD
  reason?: string;
  active: boolean;
}
```

### 3.4 Focus OS (`FocusSession`, `PauseEvent`, `BreakEvent`)
> **CRITICAL LOCK:** `pauseEvents` and `breakEvents` MUST remain strictly separate arrays. `projectSnapshotName` and `taskSnapshotTitle` MUST preserve `"Deleted_<OriginalName>"` if the parent project/task is later deleted.

```ts
export type FocusMode = 'pomodoro' | 'countdown' | 'flow';
export type DistractionTag = 'phone' | 'people' | 'fatigue' | 'bio' | 'context_switch' | 'urgent' | 'other';
export type BreakType = 'short' | 'long' | 'flow_recovery' | 'converted_pause';
export type FlowRating = 'distracted' | 'normal' | 'deep_flow';

export interface PauseEvent {
  startedAt: number;          // Epoch ms
  endedAt: number | null;     // Null while currently paused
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
  startedAt: number;          // Wall-clock epoch ms
  endedAt: number | null;     // Null if active (for crash recovery)
  dateKey: string;            // Local YYYY-MM-DD of startedAt

  // Target Linking + Deletion-Proof Snapshots
  linkedTaskId: `tsk_${string}` | null;
  linkedProjectId: `prj_${string}` | null;
  linkedHabitId: `hab_${string}` | null;
  taskSnapshotTitle: string | null;     // Updated to "Deleted_<Title>" on task delete
  projectSnapshotName: string | null;   // Updated to "Deleted_<Name>" on project delete
  tagIds: `tag_${string}`[];

  // Exact Separated Durations (seconds)
  targetWorkSec: number | null;         // Null in pure flow mode
  netWorkSec: number;                   // Pure focused work excluding pauses & breaks
  totalPauseSec: number;
  totalBreakSec: number;
  pauseEvents: PauseEvent[];
  breakEvents: BreakEvent[];
  overtimeSec: number;                  // Countdown overtime-to-flow seconds

  // Metadata
  completed: boolean;
  aborted: boolean;                     // True if explicitly saved < 2m attempt
  manualEntry: boolean;
  flowRating: FlowRating | null;
  sessionNote?: string;
}

export interface FocusPreset {
  id: string;
  name: string;               // e.g. "Classic 25/5", "Deep 50/10"
  workMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  cyclesBeforeLongBreak: number;
  autoStartBreak: boolean;
  autoStartWork: boolean;
}
```

### 3.5 Calendar OS & Unlimited Reminders
```ts
export interface CalendarEvent extends BaseEntity {
  id: `cal_${string}`;
  title: string;
  description?: string;
  startAt: number;            // Epoch ms
  endAt: number;              // Epoch ms
  allDay: boolean;
  colorHex: string;
  location?: string;
  recurrence: RecurrenceRule | null;
  tagIds: `tag_${string}`[];
  icsUid?: string;            // Preserved for RFC 5545 .ics round-trips
}

export interface ReminderTrigger extends BaseEntity {
  id: `rem_${string}`;
  entityType: 'task' | 'calendar_event' | 'habit' | 'review';
  entityId: string;           // Unbounded count per entity in DB!
  triggerAt: number;          // Epoch ms (next scheduled fire time)
  offsetMinutes: number | null; // e.g. -30 (30m before start), 0 (at start)
  label?: string;
  firedAt: number | null;
  snoozedUntil: number | null;
  dismissed: boolean;
}
```

### 3.6 Notes OS, Templates, Revisions & Media
```ts
export type SystemFolderKey = 'daily_notes' | 'reviews_weekly' | 'reviews_monthly' | 'templates';

export interface NoteFolder extends BaseEntity {
  id: `fld_${string}`;
  name: string;
  parentId: `fld_${string}` | null;
  systemKey?: SystemFolderKey | null; // Protected auto-managed folders
  sortOrder: number;
}

export interface Note extends BaseEntity {
  id: `not_${string}`;
  title: string;
  folderId: `fld_${string}` | null;
  contentMd: string;
  dateKey?: string | null;    // Set for Daily Notes ("YYYY-MM-DD")
  pinned: boolean;
  tagIds: `tag_${string}`[];
  wordCount: number;
  readingTimeMin: number;
}

export interface NoteRevision extends BaseEntity {
  id: `nrv_${string}`;
  noteId: `not_${string}`;
  titleSnapshot: string;
  contentMdSnapshot: string;  // Kept to last 10 revisions per note
}

export interface NoteTemplate extends BaseEntity {
  id: `tpl_${string}`;
  name: string;
  description?: string;
  contentMd: string;          // Supports {{date}}, {{day}}, {{completed_tasks}}, {{completed_habits}}, {{focus_summary}}
}

export interface MediaBlobRecord extends BaseEntity {
  id: `med_${string}`;
  noteId: `not_${string}`;
  fileName: string;
  mimeType: string;           // e.g. "image/webp" or original MIME
  compressed: boolean;        // Always true on Web; user choice on Desktop/Android
  sizeBytes: number;
  dataB64: string;            // Encrypted inside AES-256-GCM envelope in IndexedDB
}
```

### 3.7 Review OS & Zero-Fatigue LifeLog OS
> **PRIVACY LOCK:** `LifeLogEntry` MUST NEVER contain GPS coordinates (`lat`, `lng`, `geolocation`). Context tags are strictly manual user chips.

```ts
export type ReviewPeriodType = 'morning' | 'daily' | 'weekly' | 'monthly';

export interface ReviewRecord extends BaseEntity {
  id: `rev_${string}`;
  periodType: ReviewPeriodType;
  periodKey: string;          // "YYYY-MM-DD" | "YYYY-WXX" | "YYYY-MM"
  mitTaskIds: `tsk_${string}`[]; // Top 3 Most Important Tasks
  reflectionMd: string;
  winsMd?: string;
  lessonsMd?: string;
  dayRating: 1 | 2 | 3 | 4 | 5 | null;
  energyRating: 1 | 2 | 3 | 4 | 5 | null;
  moodRating: 1 | 2 | 3 | 4 | 5 | null;
  linkedNoteId: `not_${string}` | null; // Auto-written Markdown digest note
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
  dateKey: string;            // Local YYYY-MM-DD
  timestamp: number;          // Epoch ms
  category: LifeLogCategory;

  // Sleep fields (category === 'sleep')
  sleepStartAt?: number | null;
  wakeAt?: number | null;
  sleepDurationMin?: number | null;

  // Mood & Energy fields (category === 'mood_energy')
  moodScore?: 1 | 2 | 3 | 4 | 5 | null;
  energyScore?: 1 | 2 | 3 | 4 | 5 | null;

  // Quick Event or Manual Context Tag
  text?: string;
  contextLabel?: string;      // e.g. "Home", "Desk", "Library", "Travel" (NO GPS)
  tagIds: `tag_${string}`[];
}
```

### 3.8 User Settings, UI Engine, Shortcuts, Backup & Updates
```ts
export type LayoutShellId = 'launcher_grid' | 'sidebar_studio' | 'compact_mobile';
export type VisualThemeId = 'clean_minimal' | 'liquid_glass' | 'warm_paper' | 'high_contrast' | 'amoled_black';
export type ColorMode = 'light' | 'dark' | 'system';
export type MotionLevel = 'fluid' | 'snappy' | 'none';
export type DensityLevel = 'compact' | 'comfortable' | 'spacious';

export interface ShortcutBinding {
  actionId: string;           // e.g. "global.command_palette", "focus.toggle_pause"
  keys: string;               // Normalized combo e.g. "Mod+K", "Mod+Shift+P"
  isCustom: boolean;
}

export interface UserSettings {
  id: 'user_settings';
  schemaVersion: number;
  onboardingCompleted: boolean;
  appMode: 'essentials' | 'pro';
  featureFlags: Record<string, boolean>; // See FEATURE_FLAGS.md

  // UI Customization
  layoutShell: LayoutShellId;
  visualTheme: VisualThemeId; // First-boot default: 'clean_minimal'
  colorMode: ColorMode;
  accentHex: string;          // Default calm blue/indigo e.g. "#3B82F6"
  perModuleAccentTint: boolean;
  fontFamily: 'inter' | 'system' | 'serif' | 'custom';
  customFontName?: string | null;
  fontSizePx: number;         // 13 to 18 (default 15)
  density: DensityLevel;
  motionLevel: MotionLevel;   // Default: 'snappy'
  hapticsEnabled: boolean;
  privacyBlurActive: boolean;

  // Focus & Workflow Preferences
  weekStartsOn: 0 | 1;        // 1 = Monday (default), 0 = Sunday
  dailyWipTaskLimit: number;  // Default 8
  dailyWipHoursLimit: number; // Default 6
  pauseLimitAlertMinutes: number; // Default 10
  afkIdleMinutes: number;     // Default 10
  activeFocusPresetId: string;
  focusPresets: FocusPreset[];
  mediaCompressionDesktopMobile: 'compressed' | 'uncompressed';
  autoBackupIncludeMedia: boolean;

  // Security & Rolling Auto-Backup
  autoLockMinutes: 0 | 1 | 5 | 15 | 30 | -1; // 0=Immediate, -1=Never
  autoBackupEnabled: boolean; // Default true
  autoBackupRetentionDays: number; // Clamped 5..30, default 7
  desktopBackupFolderPath: string | null;

  // Notice & Update Check (12h Cooldown)
  autoCheckUpdatesAndNotices: boolean; // Default true (toggleable)
  lastUpdateCheckAt: number | null;
  skippedReleaseTag: string | null;
  dismissedNoticeIds: string[];

  // Customization
  shortcuts: ShortcutBinding[];
  pinnedLauncherKpis: string[];
  vacationWindows: VacationWindow[];
  updatedAt: number;
}
```

---

## 4. IndexedDB Object Store Layout (`lifelog_os_vault_v1`)

| Object Store | Key Path | Indexes | Encryption |
|---|---|---|---|
| `vault_meta` | `id` | — | Header & wrapped DEKs (plaintext metadata + wrapped keys) |
| `settings` | `id` | — | Encrypted `EncryptedRecordEnvelope` |
| `areas` | `id` | `updatedAt`, `deletedAt` | Encrypted |
| `projects` | `id` | `updatedAt`, `deletedAt` | Encrypted |
| `sections` | `id` | `updatedAt`, `deletedAt` | Encrypted |
| `tasks` | `id` | `updatedAt`, `deletedAt` | Encrypted |
| `habits` | `id` | `updatedAt`, `deletedAt` | Encrypted |
| `habit_logs` | `id` | `updatedAt`, `deletedAt` | Encrypted |
| `focus_sessions` | `id` | `updatedAt`, `deletedAt` | Encrypted |
| `calendar_events` | `id` | `updatedAt`, `deletedAt` | Encrypted |
| `reminders` | `id` | `updatedAt`, `deletedAt` | Encrypted |
| `note_folders` | `id` | `updatedAt`, `deletedAt` | Encrypted |
| `notes` | `id` | `updatedAt`, `deletedAt` | Encrypted |
| `note_revisions` | `id` | `updatedAt`, `deletedAt` | Encrypted |
| `note_templates` | `id` | `updatedAt`, `deletedAt` | Encrypted |
| `media_blobs` | `id` | `updatedAt`, `deletedAt` | Encrypted (loaded lazily by noteId) |
| `reviews` | `id` | `updatedAt`, `deletedAt` | Encrypted |
| `lifelogs` | `id` | `updatedAt`, `deletedAt` | Encrypted |
| `entity_links` | `id` | `updatedAt`, `deletedAt` | Encrypted |
| `tags` | `id` | `updatedAt`, `deletedAt` | Encrypted |
| `custom_fonts` | `id` | — | Raw `.woff2`/`.ttf` ArrayBuffer (non-sensitive UI asset) |

---

## 5. Backup Envelope Formats & Smart Merge Rules

### 5.1 Backup File Envelopes (`.lifelog` Encrypted & `.json` Plaintext)
```ts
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
  ciphertextB64: string;      // AES-256-GCM encrypted JSON of PlaintextBackupEnvelope.collections + settings
}
```

### 5.2 Deterministic Smart Merge Algorithm (Cross-Device Linux ↔ Android)
When importing with `mode === 'smart_merge'`:
1. Always create an automatic pre-restore safety backup snapshot in memory/disk first.
2. Run `migrateBackupSnapshot(incoming)` if `incoming.schemaVersion < CURRENT_SCHEMA_VERSION`.
3. For each collection, iterate incoming records by `id`:
   * If `id` does not exist locally → **Insert** record.
   * If `id` exists locally → compare `incoming.updatedAt` vs `local.updatedAt`:
     * Newer `updatedAt` wins (including `deletedAt` tombstones so deletions sync cleanly).
     * Equal `updatedAt` → keep local (idempotent).
4. For `habit_logs`, also deduplicate on `(habitId, dateKey)` keeping the newer `updatedAt`.
5. Rebuild in-memory Search Index, Knowledge Graph Index, and 14-day Rolling Notifications after merge completes.

---

## 6. Schema Versioning & Auto-Migrator Contract
* `CURRENT_SCHEMA_VERSION = 1` stored in `src/core/db/migrations.ts`.
* On vault unlock (or backup import), if stored `schemaVersion < CURRENT_SCHEMA_VERSION`, run pure sequential migrations `v1 -> v2 -> ...` inside a transaction before hydrating Zustand stores.
* Every migration function MUST have a dedicated Vitest fixture test proving zero data loss.
