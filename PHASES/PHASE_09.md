# PHASE 09 — 7-Day Rolling Auto-Backup, Smart Merge Restore, Custom Shortcuts, Lazy Demo & 12h Notice/Update Engine

> **Project:** LifeLog OS (`krrish1411/Lifelog`)
> **Prerequisite:** Phase 08 committed & green
> **Target Output:** Complete **7-Day Rolling Offline Auto-Backup** (same-day in-place rewrite, `stateSig` dedup, clamped `5..30` retention default 7, dual encrypted/plaintext payload modes, strict Web anti-download guard), **3 Manual Export Modes** (Encrypted `.lifelog`, Plaintext `.json`, Human-Readable `.md+.csv` `.zip`), **Full Replace + Smart Merge Restore**, **Custom Click-to-Record Keyboard Shortcuts Mapper**, **Strictly Lazy-Loaded Sample Workspace** (1-click Load & Clear), and the **12-Hour Cooldown GitHub Notice & Update Engine** with `*` offline disclosure badge.

---

## Strict Guardrails (DO NOT VIOLATE)
1. **Strict Web Anti-Spam Auto-Backup Guard:** On Web browsers, `flushPendingAutoBackup('close' | 'lock' | 'background' | 'debounced')` MUST NEVER trigger an automatic `<a download>` popup! Only `reason === 'manual'` may trigger browser downloads.
2. **Same-Day Rewrite & `stateSig` Dedup:** Filename is deterministic local calendar date `LifeLog-AutoBackup-YYYY-MM-DD.<ext>`. If `staged.stateSig === lastSavedSig`, skip disk write cleanly. Clear `staged = null` immediately on vault lock.
3. **Retention Clamping:** `DEFAULT_AUTO_BACKUP_LIMIT = 7`, `MIN = 5`, `MAX = 30`. Invalid/corrupt values clamp safely without wiping backups.
4. **True Lazy Demo Data:** `src/core/demo/sampleWorkspaceGenerator.ts` MUST NEVER be statically imported anywhere in `src/` — load ONLY via `await import(...)` when the user clicks **"Load Sample Workspace"**.
5. **12-Hour Update/Notice Cooldown & Transparency:** Only query `api.github.com/repos/krrish1411/Lifelog/releases/latest`, `krrish1411.github.io/Lifelog/notice.json`, and raw fallback. Never hit network if `autoCheckUpdatesAndNotices === false` (unless user clicks manual **"Check Now"**).

---

## Master Sub-Task Checklist
- [ ] **T9.1:** 7-Day Rolling Auto-Backup Engine (`rollingBackupService.ts`: retention clamp, dual encrypted/plaintext staging, `stateSig` dedup, lifecycle flush hooks) + Full Replace & Deterministic Smart Merge Restore Engine (`restoreEngine.ts`) + Round-Trip Unit Tests
- [ ] **T9.2:** Backup & Restore Settings UI (Auto-backup toggle, Retention slider 5–30, Desktop Folder Picker + Safe Open Folder, Backup-Only Password toggle for Password-Skip users, 3 Manual Export buttons, Import Modal with Full Replace vs Smart Merge diff preview)
- [ ] **T9.3:** Custom Keyboard Shortcuts Engine (`shortcutManager.ts`: click-to-record mapper, duplicate conflict detector, per-key & global reset, Cheat Sheet Modal)
- [ ] **T9.4:** Strictly Lazy-Loaded Sample Workspace (`sampleWorkspaceGenerator.ts`: realistic Tasks, Subtasks, Habits, 14 days of Focus Sessions with Pauses/Breaks, Calendar Events, Linked Notes & Daily Reviews + 1-click Clear Sample Data) wired into Onboarding & Settings
- [ ] **T9.5:** 12-Hour Cooldown **Notice & Update Engine** (`updateService.ts`, `UpdateAvailableModal.tsx` with OS-aware 1-line Linux/Win/Mac/Android commands, `DeveloperNoticeModal.tsx` with version-keyed dismissal, and Settings → About `*` Offline Disclosure)

---

## T9.1: 7-Day Rolling Auto-Backup & Smart Merge Restore Engines

### Exact Files to Create
* `src/core/backup/retentionConfig.ts` (`DEFAULT_AUTO_BACKUP_LIMIT = 7`, `MIN = 5`, `MAX = 30`, `clampRetentionCount`, `formatAutoBackupFilename(date, encrypted)`)
* `src/core/backup/rollingBackupService.ts` (pre-stages serialized snapshot on debounced `data:mutated`, encrypts with Vault Password OR Backup-Only Password when enabled else clean versioned `.json`, deduplicates via `stateSig`, flushes on `lock` / `close` / `background` strictly via `PlatformBridge`, wipes `staged = null` on lock)
* `src/core/backup/restoreEngine.ts` (`inspectBackupFile(text)`, `decryptBackupIfNeeded(envelope, password)`, `restoreFullReplace(snapshot)` with automatic pre-restore safety backup, `restoreSmartMerge(snapshot)` using deterministic `updatedAt` resolution across all collections + `(habitId, dateKey)` dedup)
* `src/core/backup/__tests__/rollingBackup.test.ts`
* `src/core/backup/__tests__/smartMergeRestore.test.ts`

### Exact Implementation Spec
1. Unit tests MUST verify:
   * `clampRetentionCount` bounds (`-1 -> 7`, `2 -> 5`, `99 -> 30`, `14 -> 14`, `NaN -> 7`).
   * Same-day filename is identical across multiple edits (`LifeLog-AutoBackup-2026-12-23.lifelog` / `.json`) and second flush with unchanged `stateSig` performs 0 writes.
   * Web runtime never calls browser download on `'close'`/`'lock'`/`'background'`.
   * Full Backup → Restore roundtrip succeeds for BOTH encrypted `.lifelog` and plaintext `.json`.
   * Smart Merge merges non-overlapping Linux + Android edits, applies newer `updatedAt` wins (including `deletedAt` soft deletes), and stays idempotent if the same file is imported twice.

### Hard Task Gate (`T9.1`)
```bash
test -f src/core/backup/rollingBackupService.ts && test -f src/core/backup/restoreEngine.ts
npm run typecheck && npm run lint && npm test
```

---

## T9.2: Backup, Restore & Portability Settings UI

### Exact Files to Create / Edit
* `src/modules/settings/components/BackupSettingsPanel.tsx`
  * Auto-backup toggle, Retention selector (`5`–`30` days, default `7`), Include Media toggle, Last Backup status timestamp & filename.
  * Desktop-only: Backup Folder path selector + **"Open Backup Folder"** button (`bridge.files.openBackupFolder`).
  * If `protectionMode === 'os_keyring'`: clear toggle to set an optional **Backup-Only Password** (with explanation that without it, auto-backups save as plaintext `.json` for effortless new-device restore).
  * **3 Manual Export Buttons:** (1) Encrypted `.lifelog`, (2) Unencrypted `.json` (with warning badge), (3) Human-Readable `.zip` (Notes `.md` + Tasks/Focus/Habits `.csv`).
  * **Restore Button:** Uses `bridge.files.pickImportFile(['.lifelog', '.json'])` (wrapped in `beginSystemDialog()` / `endSystemDialog()` + Android `accept="*/*"`), shows Backup Preview Card (record counts, export date, encrypted badge), password input if needed, and choice of **Smart Merge (Recommended for Cross-Device)** vs **Full Replace** (`HoldToConfirmButton`).
* `src/modules/settings/SettingsModule.tsx` (mount `BackupSettingsPanel`)

### Hard Task Gate (`T9.2`)
```bash
test -f src/modules/settings/components/BackupSettingsPanel.tsx
grep -q "beginSystemDialog" src/modules/settings/components/BackupSettingsPanel.tsx
npm run typecheck && npm run lint && npm test
```

---

## T9.3: Custom Keyboard Shortcuts Mapper & Cheat Sheet

### Exact Files to Create / Edit
* `src/core/config/shortcuts.ts` (default bindings for `global.command_palette`, `global.quick_capture`, `global.privacy_blur`, `global.undo`, `global.redo`, `focus.toggle_pause`, `notes.daily_note`, `nav.os_1`..`nav.os_8`, `shortcuts.cheatsheet`; key combo normalizer `normalizeKeyEvent(e)` handling `Mod` = `Ctrl`/`Cmd`)
* `src/core/config/shortcutListener.ts` (global keydown dispatcher ignoring active `<input>`/`<textarea>`/`contentEditable` except explicit `Mod+K` / `Escape`)
* `src/modules/settings/components/ShortcutsSettingsPanel.tsx` (click-to-record binding button, live duplicate conflict warning with *"Replace Existing"* confirmation, individual reset + *"Reset All Defaults"*)
* `src/components/common/ShortcutCheatSheetModal.tsx` (`?` or `Mod+/` quick overlay)
* `src/core/config/__tests__/shortcuts.test.ts`

### Hard Task Gate (`T9.3`)
```bash
test -f src/core/config/shortcuts.ts && test -f src/modules/settings/components/ShortcutsSettingsPanel.tsx
npm run typecheck && npm run lint && npm test
```

---

## T9.4: Strictly Lazy-Loaded Sample Workspace (`Load` & `Clear`)

### Exact Files to Create / Edit
* `src/core/demo/sampleWorkspaceGenerator.ts` (creates a rich, realistic 14-day dataset — ALL records marked `isDemoData: true`: 2 Areas, 3 Projects, 18 Tasks & Subtasks with estimates, 5 Habits across all 4 archetypes with 14 days of logs, 16 Focus Sessions with realistic Pauses/Distraction tags/Breaks so Reports Insights immediately unlock `>= 7` baseline, 4 Calendar Events, 6 Interlinked Notes with `[[Wiki-Links]]` & Daily Notes, 2 Reviews, and 7 days of LifeLog Sleep/Mood entries!)
* `src/core/demo/sampleWorkspaceService.ts` (tiny wrapper exposing `loadSampleWorkspace()` using `await import('./sampleWorkspaceGenerator')` and `clearSampleWorkspace()` purging ONLY records where `isDemoData === true` without touching real user data!)
* `src/modules/onboarding/OnboardingWizard.tsx` (add optional 1-click **"Load Sample Workspace"** checkbox/button on final step)
* `src/modules/settings/SettingsModule.tsx` & `src/ui/shells/ShellRouter.tsx` (show a calm removable banner `"Sample Data Active — Clear Sample Data"` whenever demo records exist)

### Hard Task Gate (`T9.4`)
```bash
test -f src/core/demo/sampleWorkspaceGenerator.ts && test -f src/core/demo/sampleWorkspaceService.ts
! grep -rn "^import .*sampleWorkspaceGenerator" src/
npm run typecheck && npm run lint && npm test
```

---

## T9.5: 12-Hour Cooldown Notice & Update Engine (`krrish1411/Lifelog`)

### Exact Files to Create / Edit
* `src/core/updates/updateService.ts`
  * Constants:
    * `UPDATE_COOLDOWN_MS = 12 * 60 * 60 * 1000` (12 hours)
    * `GITHUB_RELEASE_URL = 'https://api.github.com/repos/krrish1411/Lifelog/releases/latest'`
    * `NOTICE_PRIMARY_URL = 'https://krrish1411.github.io/Lifelog/notice.json'`
    * `NOTICE_FALLBACK_URL = 'https://raw.githubusercontent.com/krrish1411/Lifelog/main/public/notice.json'`
  * `compareSemver(a, b)`, `checkUpdatesAndNotices({ force?: boolean })`: respects 12-hour cooldown unless `force: true`; fails silently when offline (never throws uncaught errors!).
  * `buildPlatformInstallAdvice(hostOs: HostOsInfo, releaseAssets)`: returns exact 1-line Arch (`sudo pacman -U`), Fedora (`sudo dnf install`), Debian/Ubuntu (`curl + sudo apt install`), Windows (`.exe`/`.msi`), macOS (`.dmg` + Right-Click → Open note), Android (`.apk`), or AppImage fallback.
* `src/components/common/UpdateAvailableModal.tsx` (release notes, copyable OS-specific command/download button, *Update Now* / *Remind Later* / *Skip This Version*)
* `src/components/common/DeveloperNoticeModal.tsx` (severity badge `info|warning|critical`, optional external action link, *Dismiss* storing `notice.id` in `settings.dismissedNoticeIds`)
* `src/modules/settings/components/AboutUpdatesPanel.tsx` (**"Auto-check Updates & Notices (12h cache)"** toggle, **"Check Now"** button, last checked timestamp, version display, and the mandatory **`*` Offline Transparency Disclosure**!)
* `src/App.tsx` (schedule non-blocking 4,000ms post-boot update/notice check)
* `src/core/updates/__tests__/updateService.test.ts`

### Hard Phase 09 Final Gate (MUST PASS BEFORE COMMIT)
```bash
test -f src/core/updates/updateService.ts && test -f src/components/common/UpdateAvailableModal.tsx && test -f src/components/common/DeveloperNoticeModal.tsx
grep -q "krrish1411/Lifelog" src/core/updates/updateService.ts
grep -q "12 \* 60 \* 60 \* 1000" src/core/updates/updateService.ts
npm run typecheck && npm run lint && npm test && npm run build
```
