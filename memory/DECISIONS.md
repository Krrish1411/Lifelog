# LifeLog OS — Architecture Decision Records (`memory/DECISIONS.md`)

Append major architectural choices here with rationale so future sessions never accidentally reverse locked design decisions.

| ID | Date | Decision | Rationale |
|---|---|---|---|
| ADR-001 | 2026-12-23 | **Tauri v2 (Desktop) + Capacitor 8 (Android)** behind `PlatformBridge` (No Electron, No Tauri Mobile) | Avoids Electron RAM bloat while keeping Capacitor 8's proven Android 15/16 IME, `BIOMETRIC_STRONG`, and `MediaStore.Downloads` plugins simple for Helium. |
| ADR-002 | 2026-12-23 | **Record-Level AES-256-GCM + Master DEK Dual Wrapper** (`password` OR `os_keyring`) | Enables instant password add/change/remove without re-encrypting the database and zero typing lag in Notes OS. |
| ADR-003 | 2026-12-23 | **Strict Removal of `today` from `TaskStatus`** | `Today` is a dynamic view aggregating due/scheduled/pinned/`in_progress` tasks so a task can be in `Today` AND `in_progress`/`waiting` simultaneously. |
| ADR-004 | 2026-12-23 | **First-Class Habit OS + Cross-OS Interlinking** | Separates identity consistency (Habits) from project work (Tasks) while connecting timed habits to Focus OS and correlations to Reports OS. |
| ADR-005 | 2026-12-23 | **2-Option Safe Project Delete Modal + `Deleted_<Name>` Snapshots** | Protects tasks from accidental wipe (default moves to Inbox) while preserving historical Focus/Report attribution. |
| ADR-006 | 2026-12-23 | **Zero-Ghost Note RAM Draft Buffer** | Daily Notes and New Notes persist to IndexedDB only once real content exists or Daily Review submits, eliminating empty file clutter. |
| ADR-007 | 2026-12-23 | **Unlimited DB Reminders + 14-Day Rolling OS Scheduler** | Grants unlimited reminders per entity without crashing Android's ~500 concurrent alarm limit. |
| ADR-008 | 2026-12-23 | **Custom Responsive SVG Charts + Latin-Only Local WOFF2 Fonts** | Eliminates ~430 KB Recharts and ~500 KB font bloat; guarantees crisp 360px rendering and 100% offline operation. |
| ADR-009 | 2026-12-23 | **Media Policy: Desktop/Android User Choice, Web Always Compressed + Notice** | Prevents IndexedDB browser quota exhaustion on Web while letting native users store uncompressed originals. |
| ADR-010 | 2026-12-23 | **12-Hour Cooldown GitHub Release & `notice.json` Checker** | Keeps app 100% offline/zero-telemetry with transparent `*` disclosure, toggleable startup check, and zero API rate-limit risk. |
| ADR-011 | 2026-12-23 | **Clean Minimal Default + Static-Chrome-Only iOS Liquid Glass** | Delivers calm first-boot ergonomics while guaranteeing 60fps scrolling on budget Android and 8 GB RAM Linux. |
