# LifeLog — Master A-to-Z Audit, Interconnectivity & Execution Prompt (v1.1.8 → v2.0 OS)

> **Target Repository:** `krrish1411/Lifelog` (Audited at `v1.1.8`, commit `e84cd030`)
> **Audience:** Any AI Coding Agent (including smaller/worker-tier models) + Human Maintainer
> **Execution Mode:** Strict Worker Mode — Follow every ticket in order. Do **NOT** invent architecture, do **NOT** skip verification steps, and do **NOT** deviate from the constraints below.

---

## 0. Mandatory Worker Rules & Hard Constraints (READ FIRST)

1. **NO Tauri Migration:** Keep the current **React + Vite + TypeScript + Electron + Capacitor (Android)** stack. Do **NOT** touch Tauri, Rust, or Cargo.
2. **8 GB RAM Hardware Limit (Local Commands):** NEVER run local Android Gradle builds (`./gradlew`), `electron-builder`, or full APK/AppImage packaging on the local machine. After every ticket, run ONLY:
   ```bash
   npm run typecheck
   npm run build
   ```
   (Plus `npm test` once Phase 6 adds Vitest.) Heavy platform builds run strictly on GitHub Actions CI.
3. **One Ticket at a Time:** Complete tickets sequentially from `T-01` to `T-42`. Before moving to the next ticket, verify that `npm run typecheck` exits with `0` errors and that the ticket's **Acceptance Check** passes.
4. **Zero Silent Failures:** Never wrap a broken write/decrypt/sync path in an empty `catch {}`. Every error must either recover safely or surface an actionable toast/modal.
5. **Zero Placeholders:** Write complete, compilable TypeScript/CSS/Java/Groovy code. Never leave `// TODO: implement later`.
6. **Platform Parity:** Every feature must work cleanly on Web (including GitHub Pages subpath `/Lifelog-Releases/`), Electron Desktop, and Android WebView (Capacitor).

---

## 1. Master Execution Roadmap & Score Impact

| Phase | Scope | Tickets | Current Score | Target Score |
| :--- | :--- | :--- | :---: | :---: |
| **Phase 0** | Repo Hygiene, Dead Deps & Subpath/UTC Fixes | T-01 – T-05 | 38 / 100 | 95 / 100 |
| **Phase 1** | Security, Sync E2EE, Master Password, Electron & Zero-Cloud | T-06 – T-12 | 28 / 100 | 96 / 100 |
| **Phase 2** | Core Store Graph, Cascading Integrity & Performance | T-13 – T-18 | 44 / 100 | 92 / 100 |
| **Phase 3** | Calendar Pointer-Event Engine & Focus-Calendar Sync | T-19 – T-24 | 36 / 100 | 94 / 100 |
| **Phase 4** | All 8 Individual OS Apps & Deep Cross-App Interconnectivity | T-25 – T-34 | 45 / 100 | 93 / 100 |
| **Phase 5** | Bespoke Non-AI UI Redraft, Framer-Motion Physics & Code-Splitting | T-35 – T-39 | 32 / 100 | 94 / 100 |
| **Phase 6** | Android Edge-to-Edge, Native Export, CI & Automated Tests | T-40 – T-42 | 35 / 100 | 92 / 100 |

---

## 2. Full Cross-App Interconnectivity Contract (How Every OS App MUST Connect)

Every entity in LifeLog must behave as a node in one unified personal operating system—never as isolated CRUD tabs:

| From App | Action / Trigger | Connected Target App(s) | Required Exact Behavior |
| :--- | :--- | :--- | :--- |
| **Tasks / Subtasks** | Click "Focus" on a Task or Subtask | **Focus OS** | Launches Focus pre-selected to `(taskId, subtaskId)` without auto-starting; shows subtask title & inline "Mark Subtask Done" button. |
| **Tasks / Subtasks** | Drag Task or Subtask onto Calendar grid | **Calendar OS** | Creates a `TaskTimeBlock` (with optional `subtaskId`) on exact dropped `(date, time)` without clobbering other blocks. |
| **Tasks** | Complete a Recurring Task (`toggleDone`) | **Calendar OS + Tasks OS** | Preserves `dueTime`, resets all `subtasks` to `done: false, doneAt: null`, and advances `timeBlocks` dates by the recurrence interval. |
| **Calendar** | Drag/Resize Day 1 block past midnight or drag Day 2 `(cont.)` back | **Calendar OS + Tasks OS** | Overnight split tags Day 2 as `isContinuation: true`; dragging Day 2 moves the block cleanly to Day 2 and allows dragging back to Day 1 without resetting Day 1 to `00:00`. |
| **Calendar** | Click empty time slot to create task | **TaskDialog + Tasks OS** | Passes `presetDate` AND `presetTime` cleanly through `openTaskDialog()` into `TaskDialog`. |
| **Focus** | Finish or stop a Focus session | **Calendar OS + DayLog + Reports** | Logs `Session` (with optional reflection `note` and `timeBlockId`); adds a non-destructive time block without overwriting existing scheduled `dueTime` or `timeBlocks`. |
| **Notes** | Type `[[Note]]`, `[[@Task]]`, `[[#Project]]` or click a wiki link | **Notes OS + Tasks OS** | Opens or creates target note in a valid existing folder with valid `EncBlob`; opens target TaskDialog; switches to Tasks view AND filters to that `projectId`. |
| **Notes** | Select text → "Convert to Task" | **Tasks OS + Notes OS** | Creates Task linked to current note via `linkedNoteIds`, replaces/annotates selection with `[[@Task Title]]`, and updates Backlinks tray immediately. |
| **Habits** | Set scheduled time + duration + weekdays on Habit | **Calendar OS + DayLog + Dashboard** | Renders Habit on Calendar only on active scheduled weekdays at its exact `(time, durationMin)`; dragging on Calendar updates `habit.time` safely. |
| **Any Delete** | Delete Task, Project, Note, Folder, or Habit | **Entire Store + SQLite** | Cascades cleanly: strips dead `linkedNoteIds`, reassigns orphaned notes to valid folder, stops any running timer for deleted task, removes attachments from SQLite/disk. |
| **Command Palette** | `Ctrl/Cmd + K` → select any Note, Task, Subtask, Habit, or Action | **All OS Apps** | Opens exact target entity via reactive store state (`pendingNoteId` / `pendingProjectFilterId`) — zero `setTimeout` race conditions. |

---

## 3. PHASE 0 — Repo Hygiene, Dead Dependencies & Base Runtime Fixes

### T-01 [P0] Remove 15,711 Tracked `node_modules/` Files & Resolve Case Collision
- **Where:** Git index (`node_modules/**`), root `PROGRESS.md` (8 KB) and `progress.md` (50 KB).
- **Why (User + Coder):** `node_modules/` is listed in `.gitignore:2` but 15,711 stale files were committed before `.gitignore` took effect. Fresh clones fail `npm run typecheck` (14 TS errors) and `npm run build` (missing `javascript-obfuscator`). Having both `PROGRESS.md` and `progress.md` breaks Windows/macOS case-insensitive filesystems.
- **Exact Steps:**
  1. Run:
     ```bash
     git rm -r --cached node_modules
     ```
  2. Merge any unique lines from `PROGRESS.md` into `progress.md`, then remove `PROGRESS.md`:
     ```bash
     git rm PROGRESS.md
     ```
  3. Verify `.gitignore` contains `node_modules/`, `dist/`, `release/`, `*.keystore`, `.env`, `.env.*`.
  4. Reinstall cleanly:
     ```bash
     rm -rf node_modules && npm ci
     ```
- **Acceptance Check:** `git ls-files node_modules | wc -l` outputs `0`. `ls -1 | grep -i progress.md` outputs only `progress.md`. `npm run typecheck` exits `0`.

### T-02 [P1] Strip Unused Zero-Import Dependencies (Keep `framer-motion`)
- **Where:** `package.json` (`dependencies` section).
- **Why:** `@supabase/supabase-js` contradicts the Zero-Cloud claim and adds supply-chain surface. `date-fns`, `recharts`, `canvas-confetti`, `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, `react-router-dom`, and `uuid` have **0 imports** across `src/`. Keep `framer-motion` because Phase 5 wires it across the entire UI.
- **Exact Steps:**
  1. Run:
     ```bash
     npm uninstall @supabase/supabase-js date-fns recharts canvas-confetti @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities react-router-dom uuid
     ```
  2. Verify `package.json` no longer lists any of those 9 packages, while `framer-motion` remains installed.
- **Acceptance Check:** `npm run typecheck && npm run build` succeeds with `0` errors.

### T-03 [P0] Fix Hardcoded Root Path for SQLite WASM on Subpath Deployments
- **Where:** `src/db/webSqlite.ts:17-24` (`getSqlJs`) and `src/store.tsx:589-599` (notification icons).
- **Why:** `locateFile: (file) => \`/${file}\`` tries to load `https://www.google.com/search?q=https://krrish1411.github.io/sql-wasm.wasm` instead of `https://krrish1411.github.io/Lifelog-Releases/sql-wasm.wasm`, returning HTTP 404 and breaking SQLite on GitHub Pages. Same issue for `/icon-192.png`.
- **Exact Steps:**
  1. In `src/db/webSqlite.ts:20`, change:
     ```ts
     locateFile: (file) => `${import.meta.env.BASE_URL}${file}`,
     ```
  2. In `src/store.tsx:589-599`, replace `"/icon-192.png"` with:
     ```ts
     `${import.meta.env.BASE_URL}icon-192.png`
     ```
- **Acceptance Check:** Search `src/` for `locateFile` and `"/icon-192.png"` — zero hardcoded root `/` paths remain.

### T-04 [P2] Fix UTC Date-Shift Bugs (`toISOString().slice(0, 10)`)
- **Where:** `src/components/MobileDrawer.tsx:71`, `src/db/database.ts:499`, `src/utils/updater.ts:103`, `electron/main.cjs:550`.
- **Why:** In IST (UTC+5:30) and other non-UTC timezones, `new Date().toISOString().slice(0, 10)` returns **yesterday's date** between 00:00 and 05:30 AM local time, breaking daily task counts, backup filenames, and update checks.
- **Exact Steps:**
  1. In `src/components/MobileDrawer.tsx:71`, `src/db/database.ts:499`, and `src/utils/updater.ts:103`, import `todayIso` from `../utils/core` and replace `new Date().toISOString().slice(0, 10)` with `todayIso()`.
  2. In `electron/main.cjs:550`, replace `new Date().toISOString().slice(0, 10)` with a local date helper:
     ```js
     const d = new Date();
     const localIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
     ```
- **Acceptance Check:** `grep -rn "toISOString().slice(0, 10)" src/ electron/` returns `0` hits.

### T-05 [P3] Fix Support Link Typos (`krish1411` → `Krrish1411`)
- **Where:** `src/components/SyncDialog.tsx:780`, `src/views/Welcome.tsx:1565`, `src/views/Settings.tsx:1788`.
- **Why:** Single-`r` `buymeacoffee.com/krish1411` points to the wrong account instead of `buymeacoffee.com/Krrish1411`.
- **Exact Steps:** Replace every occurrence of `buymeacoffee.com/krish1411` with `buymeacoffee.com/Krrish1411`.
- **Acceptance Check:** `grep -rn "buymeacoffee.com/krish1411" src/` returns `0` hits.

---

## 4. PHASE 1 — Security, Sync E2EE, Master Password, Electron & Zero-Cloud Sovereignty

### T-06 [P0] Replace Broken Plaintext Relay Sync with True Zero-Knowledge ECDH P-256 E2EE
- **Where:** `src/sync/syncCrypto.ts`, `src/sync/syncEngine.ts:555-650`, `src/components/SyncDialog.tsx:128-210`.
- **Why (Critical Security Breach vs. `BIODATA.md:19`):**
  1. `SyncDialog.tsx:133` generates a 6-digit PIN with `Math.random()` (only 900,000 values, non-cryptographic).
  2. `syncEngine.ts:564-573` POSTs `{ pin, secret: this.sharedSecret, hostPeer, sdpOffer }` in **plaintext** to public unauthenticated `ntfy.sh` / `ntfy.envs.net` topic `lifelog-sync-${pin}-meta` — the exact same relay storing encrypted vault packets fetched via `?since=all`. Anyone polling that topic steals `sharedSecret` and decrypts the user's entire vault.
- **Exact Steps:**
  1. **Add ECDH P-256 + HKDF-SHA256 helpers in `src/sync/syncCrypto.ts`:**
     - `generateEphemeralKeyPair(): Promise<CryptoKeyPair>` using `crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])`.
     - `exportPublicKeyB64(pub: CryptoKey): Promise<string>` (raw 65-byte uncompressed point → Base64url).
     - `importPublicKeyB64(b64: string): Promise<CryptoKey>`.
     - `deriveSessionKey(myPrivate: CryptoKey, peerPublic: CryptoKey, saltBytes: Uint8Array): Promise<{ aesKey: CryptoKey; sasCode: string }>`:
       - Derive 256 bits via `ECDH`, then run `HKDF` (`SHA-256`, `salt: saltBytes`, `info: "lifelog-sync-v2-e2ee"`) to produce:
         - A 256-bit `AES-GCM` `CryptoKey` (never exported, never sent over network).
         - A 6-digit **Short Authentication String (SAS)** (`SHA-256(sorted(hostPub, joinerPub) || salt)` mod `1_000_000`, zero-padded to 6 digits) for MITM verification.
  2. **Upgrade Room ID & Pairing in `src/components/SyncDialog.tsx:128-145`:**
     - Replace `Math.random()` with `crypto.getRandomValues(new Uint8Array(16))` to generate a **128-bit CSPRNG `roomId`** (32 hex chars) + **128-bit `pairingSalt`**.
     - Encode QR payload as `lifelog-v2:${roomId}:${pairingSalt}:${hostPubB64}` (so scanning the QR pins the Host's exact public key out-of-band — zero MITM possible!).
     - For manual code entry (when camera isn't used): generate an **8-character Base32 CSPRNG Room Code** (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, ~40 bits) AND display the **6-digit SAS verification code** on both devices after ECDH handshake; require the user to click **"Codes Match — Approve Sync"** before ANY vault data is transmitted!
  3. **Remove `secret` from relay payloads in `src/sync/syncEngine.ts:564-574`:**
     - Host publishes ONLY `{ roomId, hostPeer, hostPubB64, sdpOffer, createdAt }` to `lifelog-v2-${roomId}-meta` (NEVER `sharedSecret`!).
     - Joiner publishes ONLY `{ joinerPeer, joinerPubB64, sdpAnswer }` to `lifelog-v2-${roomId}-j2h`.
     - Both peers independently compute `deriveSessionKey(myPriv, peerPub, salt)` locally.
     - Encrypt EVERY subsequent delta and full-state packet with `AES-GCM` using a fresh 12-byte CSPRNG IV and `additionalData = roomId`.
  4. **Never transmit plaintext vault packets** before SAS confirmation (for manual code) or QR public-key pin match (for QR scan).
- **Acceptance Check:** Inspect all `postRelay(...)` calls in `src/sync/syncEngine.ts`: zero `secret`, zero `sharedSecret`, zero raw AES keys appear anywhere in network payloads. `Math.random()` is completely absent from `SyncDialog.tsx` and `syncEngine.ts`.

### T-07 [P0] Remove Leaked Android Release Keystore & Hardcoded Passwords
- **Where:** `android/app/lifelog-release.keystore`, `android/app/build.gradle:22-26`, `.github/workflows/build-apk.yml`.
- **Why:** The release signing keystore and its passwords (`lifelog123`) are committed in public Git, allowing anyone to sign trojanized APK updates pretending to be official LifeLog releases.
- **Exact Steps:**
  1. Remove the tracked keystore from Git:
     ```bash
     git rm android/app/lifelog-release.keystore
     ```
  2. Replace `android/app/build.gradle:20-28` signing config to read strictly from environment variables:
     ```groovy
     signingConfigs {
         release {
             if (System.getenv("LIFELOG_KEYSTORE_PATH")) {
                 storeFile file(System.getenv("LIFELOG_KEYSTORE_PATH"))
                 storePassword System.getenv("LIFELOG_STORE_PASSWORD")
                 keyAlias System.getenv("LIFELOG_KEY_ALIAS")
                 keyPassword System.getenv("LIFELOG_KEY_PASSWORD")
             }
         }
     }
     ```
  3. In `.github/workflows/build-apk.yml`, decode `secrets.LIFELOG_KEYSTORE_BASE64` into `$RUNNER_TEMP/release.keystore` and pass `LIFELOG_KEYSTORE_PATH`, `LIFELOG_STORE_PASSWORD`, `LIFELOG_KEY_ALIAS`, `LIFELOG_KEY_PASSWORD` via `env:`.
  4. Add a note in `README.md` / release checklist reminding the maintainer to generate a brand-new release keystore locally and upload it to GitHub Repository Secrets.
- **Acceptance Check:** `grep -rn "lifelog123" android/ .github/` returns `0` hits. `git ls-files android/app/lifelog-release.keystore` returns empty.

### T-08 [P0] Fix Master Password Reload Lockout, Silent Wipe & Device-Key Bypass
- **Where:** `src/security/masterKey.ts:137-155, 225-245`, `src/db/database.ts:115-229, 449`, `src/store.tsx:253-311`, plus all 22 `getDeviceKey()` call sites (`TaskDialog.tsx`, `Notes.tsx`, `Dashboard.tsx`, `DayLog.tsx`, `Review.tsx`, `Settings.tsx`, `syncEngine.ts`, `idb.ts`).
- **Why (Data-Loss P0):**
  1. `masterKey.ts:141` exports the raw Master Key in plaintext Base64 to `localStorage` (defeating password protection against XSS/local inspection).
  2. On reload, `getActiveVaultKey()` (`masterKey.ts:232-236`) returns `getDeviceKey()` **BEFORE** checking if a Master Password is enabled!
  3. `database.ts:115-229` then fails to decrypt rows encrypted with the Master Password, returns empty arrays, and 400 ms later `saveFullStateToDb()` calls `reconcileDbTable()` — **permanently wiping the user's vault!**
  4. `unlockVaultWithPassword()` (`database.ts:449`) is never called anywhere in the UI.
  5. Notes, Private Task Notes, Daily Notes, and Backups still call `getDeviceKey()` directly instead of `getActiveVaultKey()`.
- **Exact Steps:**
  1. **Remove plaintext key caching in `src/security/masterKey.ts`:**
     - Delete `localStorage.setItem(CACHED_KEY_STORAGE, ...)` from `cacheMasterKeyOnDevice()`. Keep `activeMasterKey` strictly in RAM (`let activeMasterKey: CryptoKey | null = null`).
     - Add `isMasterPasswordEnabled(): Promise<boolean>` checking SQLite `meta` table (or `localStorage.getItem("lifelog.vault.locked") === "1"`).
     - Fix `getActiveVaultKey()` priority:
       ```ts
       export async function getActiveVaultKey(): Promise<CryptoKey> {
         const locked = await isMasterPasswordEnabled();
         if (locked) {
           if (!activeMasterKey) {
             throw new VaultLockedError("Vault is locked. Master password required.");
           }
           return activeMasterKey;
         }
         if (activeMasterKey) return activeMasterKey;
         const deviceKey = await getDeviceKey();
         if (deviceKey) return deviceKey;
         throw new Error("Unable to obtain local device encryption key");
       }
       ```
     - Export `class VaultLockedError extends Error { constructor(m: string) { super(m); this.name = "VaultLockedError"; } }`.
  2. **Add Vault Unlock Gate in `src/store.tsx:253-311`:**
     - Add `const [vaultLocked, setVaultLocked] = useState(false);` and `const [dbLoadFailed, setDbLoadFailed] = useState(false);`.
     - If `loadFullStateFromDb()` throws `VaultLockedError`, set `vaultLocked = true` and **DO NOT** fall back to `buildSeedState()` or `emptyState()`, and **DO NOT** run `saveFullStateToDb()`!
     - Render a clean `<VaultUnlockScreen />` modal/screen that calls `unlockVaultWithPassword(password)` (`database.ts:449`), and on success triggers the boot loader again.
     - Add a hard guard in `src/store.tsx:314-337`: NEVER run `saveFullStateToDb()` if `vaultLocked || dbLoadFailed`.
  3. **Safety Guard in `src/db/database.ts`:**
     - If `rows.length > 0` in SQLite but `decryptedRows.length === 0` (every single row failed decryption), throw `new Error("Decryption failed for existing vault rows — aborting load to prevent wipe")` instead of returning an empty array.
  4. **Unify Key Access Across the App:**
     - Replace `getDeviceKey()` with `getActiveVaultKey()` in: `src/views/Notes.tsx:127,211`, `src/components/TaskDialog.tsx:159,343`, `src/views/Dashboard.tsx:139,153`, `src/views/DayLog.tsx:150`, `src/views/Review.tsx:28,107`, `src/views/Settings.tsx:366,453`, `src/sync/syncEngine.ts:820,858`, `src/utils/idb.ts:47,71,85,168`.
     - Keep `getDeviceKey()` ONLY inside `masterKey.ts` and legacy migration (`migrateLegacy.ts`).
- **Acceptance Check:** Enable Master Password in Settings → hard reload page → Vault Unlock screen appears immediately → wrong password shows error without touching DB → right password unlocks and restores 100% of tasks, notes, and private task notes.

### T-09 [P0] Harden Electron IPC, SQLite Allowlists & Sandbox
- **Where:** `electron/main.cjs:178, 207-215, 495-568`, `electron/db.cjs:123-145, 182-251`, `electron/preload.cjs:21-29`, `src/types.ts:459-462`.
- **Why:** Renderer currently has raw `dbExec(sql)` and `dbQuery(sql)`, unvalidated `${table}` / `${columns}` SQL string interpolation, arbitrary `customPath` file read/write in backup IPC, `sandbox: false`, and `setWindowOpenHandler` allowing arbitrary popups.
- **Exact Steps:**
  1. **Enable Sandbox & Lock Navigation in `electron/main.cjs`:**
     - Set `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true` on BOTH main and popout `BrowserWindow` `webPreferences`.
     - In `setWindowOpenHandler(({ url }) => ...)`: allow ONLY `https://github.com/krrish1411/` and `https://buymeacoffee.com/Krrish1411` via `shell.openExternal(url)` and ALWAYS return `{ action: "deny" }`.
  2. **Delete Raw SQL IPC:**
     - Remove `dbExec` and `dbQuery` from `electron/preload.cjs`, `electron/main.cjs`, and `src/types.ts:459-460` (verify zero callers in `src/`).
  3. **Add Strict Table & Column Allowlists in `electron/db.cjs`:**
     - Define `const ALLOWED_TABLES = new Set(["meta", "tasks", "notes", "attachments", "habits", "projects", "folders", "sessions", "day_logs", "app_settings"]);`
     - Define `ALLOWED_COLUMNS` per table. Throw immediately if `table` or any column key is not in the allowlist before building parameterized `?` queries.
  4. **Remove Arbitrary `customPath` in Backup IPC (`electron/main.cjs:495-568`):**
     - Ignore any renderer-passed `customPath`. Always prompt the user with native `dialog.showSaveDialog` / `dialog.showOpenDialog` (filtering `.lifelog` extension) so a compromised renderer cannot read/overwrite arbitrary OS files.
- **Acceptance Check:** `grep -rn "dbExec\|dbQuery\|sandbox: false\|customPath" electron/ src/` returns `0` hits.

### T-10 [P1] Close All 3 Zero-Cloud Leaks (Android Cloud Backup, Google Fonts CDN, Silent GitHub Ping)
- **Where:** `android/app/src/main/AndroidManifest.xml:5`, `index.html:58-61, 72`, `src/components/Shell.tsx:1815`, `src/utils/updater.ts:99`, `src/types.ts:160-205`.
- **Why:**
  1. `android:allowBackup="true"` uploads app data to Google Drive Backup.
  2. `index.html:58-61` pings `fonts.googleapis.com` for 10 font families on every boot, leaking IP/usage to Google CDN and breaking offline aesthetics.
  3. `Shell.tsx:1815` silently pings GitHub every day via `updater.ts:99` without opt-in.
  4. `index.html:72` injects loading HTML via `innerHTML`.
- **Exact Steps:**
  1. In `android/app/src/main/AndroidManifest.xml:5`, set `android:allowBackup="false"` and `android:fullBackupContent="false"`.
  2. Install `@fontsource/inter` and `@fontsource/jetbrains-mono` (or bundle `.woff2` files in `public/fonts/`), import them in `src/main.tsx`, and **delete** all external `<link href="https://fonts.googleapis.com/...">` and `preconnect` tags from `index.html:58-61`. Update `FONT_PAIRS` in `src/types.ts` to use bundled local fonts + crisp system stacks (zero remote CDN calls).
  3. Add `autoCheckUpdates?: boolean` (default `false`) to `Settings` in `src/types.ts` & `DEFAULT_SETTINGS`. In `Shell.tsx:1815`, call `checkForUpdates()` ONLY if `state.settings.autoCheckUpdates === true`. Add an explicit **"Check for updates now"** button + opt-in toggle in `Settings.tsx`.
  4. In `index.html:72`, replace `innerHTML` with `textContent` / DOM `createElement`.
- **Acceptance Check:** Open DevTools Network tab on fresh load → **0 external network requests** (0 Google Fonts, 0 GitHub, 0 Supabase, 0 analytics).

### T-11 [P1] Add Content Security Policy (CSP) Meta Tag & Sanitize Markdown Link Protocols
- **Where:** `index.html`, `src/utils/markdown.tsx`.
- **Why:** Protects encrypted vault in WebView/Electron against injected `javascript:` links or external script loads.
- **Exact Steps:**
  1. Add a strict CSP `<meta http-equiv="Content-Security-Policy" ...>` in `index.html` permitting `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' https://ntfy.sh https://ntfy.envs.net https://raw.githubusercontent.com https://api.github.com;`.
  2. In `src/utils/markdown.tsx`, ensure every rendered `<a href=...>` validates protocol strictly against `^https?:\/\/|^mailto:` (rejecting `javascript:`, `data:`, `vbscript:`) and sets `target="_blank" rel="noopener noreferrer"`.
- **Acceptance Check:** Markdown `[click](javascript:alert(1))` renders as plain text, not an executable link.

### T-12 [P2] Remove `user-scalable=no` & Fix Accessibility Viewport
- **Where:** `index.html:5`.
- **Why:** `user-scalable=no` violates WCAG 2.1 AA and prevents mobile users from pinching to zoom dense Calendar/Notes views.
- **Exact Steps:** Change viewport meta to `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />`.
- **Acceptance Check:** `grep "user-scalable=no" index.html` returns `0` hits.

---

## 5. PHASE 2 — Core Store Graph, Cascading Integrity & Performance Engine

### T-13 [P1] Extract `liveTick` into Isolated `TimerTickContext` (Eliminate 1Hz Full-App Re-renders)
- **Where:** `src/store.tsx:114, 213-224, 732, 735`, `src/views/Dashboard.tsx:75,166,176`, `src/views/DayLog.tsx:46,66,70,92`, `src/views/Reports.tsx:15,50-121`, `src/views/Review.tsx:16,85`.
- **Why (Major Performance Bottleneck):** Every 1 second during a Focus timer, `liveTick` updates `AppCtx` value, forcing **every single component using `useApp()`** (Shell, Sidebar, TaskDialog, Calendar, Notes, Tasks) to re-render AND causing `Reports.tsx` to recompute 7 heavy `useMemo` aggregations every second.
- **Exact Steps:**
  1. Create `src/context/TimerTickContext.tsx`:
     - Exports `<TimerTickProvider hasRunningTimer={boolean}>` and `useTimerTick(): number` (ticks every 1000ms ONLY when `hasRunningTimer` is true) + `useMinuteTick(): number` (ticks every 15,000ms for Reports/Dashboard/DayLog charts).
  2. Remove `liveTick` from `AppCtx` in `src/store.tsx`.
  3. Wrap `{children}` in `AppProvider` with `<TimerTickProvider hasRunningTimer={hasRunningTimer}>`.
  4. Update `Focus.tsx` and `TimerPopout.tsx` (the actual 1-second clocks) to use `useTimerTick()`.
  5. Update `Dashboard.tsx`, `DayLog.tsx`, `Reports.tsx`, and `Review.tsx` to use `useMinuteTick()` (15s cadence instead of 1s!).
- **Acceptance Check:** Start a Focus timer → open React DevTools Profiler → typing in Notes or viewing Tasks triggers **0 re-renders per second**.

### T-14 [P1] Fix `openTaskDialog()` Dropping `presetTime` and `initialTitle`
- **Where:** `src/store.tsx:506-513`.
- **Why:** Clicking an empty 14:30 slot on Calendar or clicking an uncreated `[[@Task Name]]` wiki link in Notes passes `presetTime` / `initialTitle`, which `openTaskDialog` silently drops!
- **Exact Steps:** Update `src/store.tsx:506-513`:
  ```ts
  const openTaskDialog = useCallback((o?: Partial<TaskDialogState>) => {
    setTaskDialog({
      open: true,
      taskId: o?.taskId ?? null,
      projectId: o?.projectId,
      presetDate: o?.presetDate ?? null,
      presetTime: o?.presetTime ?? null,
      initialTitle: o?.initialTitle ?? undefined,
    });
  }, []);
  ```
- **Acceptance Check:** Click 14:30 on Calendar → TaskDialog opens with Time prefilled to `14:30`. Click `[[@Buy Milk]]` in Notes → TaskDialog opens with Title prefilled to `Buy Milk`.

### T-15 [P1] Fix Recurring Task `toggleDone()` Wiping `dueTime` & Keeping Subtasks Checked
- **Where:** `src/store.tsx:523-537`.
- **Why:** Checking off a daily 9:00 AM recurring task wipes `dueTime: null` (vanishing it from Calendar!) and leaves all `subtasks` permanently checked (`done: true`) on tomorrow's occurrence.
- **Exact Steps:** Update `src/store.tsx:529-536`:
  ```ts
  const dayDelta = Math.round(
    (new Date(`${nextDue}T00:00:00`).getTime() - new Date(`${anchor}T00:00:00`).getTime()) / 86400000
  );
  return {
    ...s,
    tasks: s.tasks.map((t) =>
      t.id === taskId
        ? {
            ...t,
            completions: [...t.completions, { at: Date.now() }],
            due: nextDue,
            // PRESERVE dueTime! Never wipe to null!
            dueTime: t.dueTime,
            // RESET subtasks for next occurrence
            subtasks: t.subtasks.map((st) => ({ ...st, done: false, doneAt: null })),
            // ADVANCE timeBlocks by dayDelta and reset done
            timeBlocks: t.timeBlocks?.map((b) => ({
              ...b,
              date: b.date ? addDaysIso(b.date, Math.max(1, dayDelta)) : nextDue,
              done: false,
              doneAt: null,
            })),
          }
        : t
    ),
  };
  ```
  (Import `addDaysIso` from `./utils/core`.)
- **Acceptance Check:** Create daily recurring task at `09:00` with 2 checked subtasks → check off task → task moves to tomorrow, stays at `09:00` on Calendar, and both subtasks reset to unchecked.

### T-16 [P1] Add Central Cascading Reference Cleanup on All Deletes
- **Where:** `src/store.tsx:428-478` (`set` wrapper).
- **Why:** Deleting a Note leaves dead IDs in `task.linkedNoteIds`; deleting a Project can leave orphaned tasks; deleting a Task leaves a running Focus timer stuck on a deleted `taskId`; deleting a Note leaks its attachments in SQLite/Electron disk.
- **Exact Steps:** Inside `set` in `src/store.tsx:428-478`, right after computing deleted IDs (`deletedNoteIds`, `deletedTaskIds`, `deletedProjectIds`, `deletedFolderIds`):
  1. If `deletedNoteIds.size > 0`: strip any ID in `deletedNoteIds` from every `task.linkedNoteIds` array, and trigger `deleteFromDb("attachments", ...)` for attachments belonging to those notes.
  2. If `deletedTaskIds.size > 0`: stop any `session` with `status === "running"` whose `taskId` is in `deletedTaskIds` (`status: "stopped", endedAt: now`).
  3. If `deletedFolderIds.size > 0`: ensure any note whose `folderId` was deleted is reassigned to `"f-daily"` (or first remaining folder).
  4. If `deletedProjectIds.size > 0`: reassign any surviving task with a deleted `projectId` to `LIFE_LOG_PROJECT_ID` (unless explicitly deleted alongside the project).
- **Acceptance Check:** Link a Note to a Task → delete the Note → open the Task → `Linked Notes (0)`, zero broken chips. Start Focus on a Task → delete the Task → Focus timer stops cleanly without crashing.

### T-17 [P1] Dirty-Table Persistence & Safe `pagehide` Flush in SQLite
- **Where:** `src/db/database.ts:249-396`, `src/db/webSqlite.ts:81-107`, `src/store.tsx:314-337`.
- **Why:**
  1. Every keystroke or checkbox triggers `saveFullStateToDb()` 400 ms later, re-encrypting **all 9 tables** and double-storing Note attachments inside both `notes.encrypted_payload` AND `attachments` table.
  2. `webSqlite.ts` has no `pagehide` / `beforeunload` flush — closing a tab within 400 ms of editing loses data.
  3. If IndexedDB binary is corrupt, `webSqlite.ts` silently creates a blank DB and overwrites the corrupt file on next save.
- **Exact Steps:**
  1. In `src/store.tsx:314-337`, track `lastSavedStateRef` and pass `(state, lastSavedStateRef.current)` to `saveFullStateToDb(state, prevState)` so `database.ts` ONLY encrypts & writes tables whose reference changed (`state.tasks !== prevState?.tasks`, etc.)!
  2. In `src/db/database.ts`, strip `attachments` binary `dataUrl` from `notes.encrypted_payload` when saving to SQLite (keep metadata `{ id, kind, name, size, createdAt }` on the note row and store the encrypted `dataUrl` ONLY once in the `attachments` table; rehydrate on load).
  3. In `src/db/webSqlite.ts`, register a `window.addEventListener("pagehide", ...)` and `visibilitychange` (`hidden`) flush that immediately persists any pending debounced SQLite binary write.
  4. If `new SQL.Database(bytes)` throws on boot, back up the raw bytes to IndexedDB key `lifelog_corrupt_backup_${Date.now()}` and surface an error toast instead of silently wiping.
- **Acceptance Check:** Edit 1 task → inspect console/profiler → ONLY the `tasks` table is encrypted and written, not `notes`, `sessions`, or `attachments`.

### T-18 [P1] Fix Reminder Scheduler `setTimeout` Leak & Android AlarmManager 25s Spam
- **Where:** `src/store.tsx:607-697`.
- **Why:** `checkReminders()` runs every 25 seconds via `setInterval` and pushes NEW `window.setTimeout` handles into `timers[]` on EVERY tick without clearing previous ones (hundreds of duplicate timers accumulate!) AND calls `scheduleTaskDueNotification()` on Android AlarmManager every 25 seconds for every task.
- **Exact Steps:**
  1. Maintain `let activeTimers: number[] = [];` and at the start of `checkReminders()`, clear and reset `activeTimers.forEach(clearTimeout); activeTimers = [];`.
  2. Maintain a `scheduledNativeAlarmsRef = useRef<Map<string, string>>(new Map())` mapping `alarmId -> "${due}|${dueTime}|${leadMin}"`. Call `scheduleTaskDueNotification()` ONLY when the signature actually changes (and call `cancelTaskDueNotification()` when removed/done).
- **Acceptance Check:** Leave app open for 5 minutes with 5 upcoming tasks → only 5 active timeouts exist, and Android `scheduleTaskDueNotification` is called once per task change, not every 25 seconds.

---

## 6. PHASE 3 — Calendar Pointer-Event Engine & Focus-Calendar Sync

### T-19 [P0] Rewrite Calendar Drag & Resize with Unified Pointer Events (Kill HTML5 `draggable` Bugs)
- **Where:** `src/views/Calendar.tsx:248-320, 865-930, 1855-2015`.
- **Why (User's #1 Reported Bug):**
  - Pulling a task downward shifts the original timeline; dragging to Day 2 fails or won't return cleanly; `onDragOver` (`1881`) clamps `H1*60 - dur` (so a 2-hour block cannot be dragged past 22:00); `onDrop` (`1892`) reads stale React `hover` state and falls back to `H0*60` (`00:00`); `useEffect([resizing])` (`248-319`) tears down and re-attaches 4 `window` listeners 60 times/sec; HTML5 `draggable` does not auto-scroll the calendar grid.
- **Exact Steps:**
  1. **Create `src/utils/calendarGeometry.ts`** with pure, unit-tested math functions:
     - `yToSnappedMinutes(clientY: number, gridTop: number, scrollTop: number, hourHeight: number, h0: number, snapMin = 15): number` — clamps to `[0, 1425]` (00:00–23:45), NEVER subtracts `dur` from `1440`!
     - `columnFromClientX(clientX: number, columnRects: { iso: string; left: number; right: number }[]): string | null`.
     - `computeOvernightSplit(item: CalendarBlockInput): CalendarSlice[]` — splits any block where `startMin + durationMin > 1440` into:
       - Slice 1 (`date`, `startMin`, `durationMin: 1440 - startMin`, `isContinuation: false`, `originalDate: item.date`, `originalStartMin: startMin`, `originalDurationMin: item.durationMin`).
       - Slice 2 (`addDaysIso(item.date, 1)`, `startMin: 0`, `durationMin: startMin + durationMin - 1440`, `isContinuation: true`, `originalDate: item.date`, `originalStartMin: startMin`, `originalDurationMin: item.durationMin`).
  2. **Replace HTML5 `draggable` + `useEffect([resizing])` in `src/views/Calendar.tsx` with Pointer Events:**
     - Create a `dragRef = useRef<DragSession | null>(null)` storing `{ mode: "move" | "resize-top" | "resize-bottom", taskId, blockId, isHabit, isContinuation, initialDate, initialStartMin, initialDur, pointerStartX, pointerStartY, grabOffsetY, currentDate, currentStartMin, currentDur }`.
     - Use a **single** React state `activeDragPreview` for rendering the floating ghost card (`will-change: transform`), while reading the latest `dragRef.current` inside `onPointerUp` — **ZERO stale state, ZERO `00:00` fallbacks!**
     - Attach `onPointerDown` on the block body (`mode: "move"`), top 8px handle (`mode: "resize-top"`), and bottom 8px handle (`mode: "resize-bottom"`), calling `e.currentTarget.setPointerCapture(e.pointerId)`.
     - **Auto-scroll:** During `onPointerMove`, if `e.clientY` is within 56px of the calendar scroll container's top or bottom edge, smoothly scroll `scrollContainerRef.current.scrollTop` via `requestAnimationFrame` and recompute `currentStartMin`.
     - **Hit-test target day column:** On every `onPointerMove` in `mode: "move"`, map `e.clientX` across all rendered day-column `DOMRect`s (`data-day-iso`) so dragging horizontally from Day 1 → Day 2 → Day 1 updates `currentDate` live at 60 FPS!
     - **Cancel with `Escape`:** Pressing `Escape` during a drag/resize aborts cleanly with zero state mutation.
- **Acceptance Check:** Drag any task from Day 1 10:00 → Day 2 22:30 → Day 1 08:15. Timeline stays locked, ghost follows cursor smoothly, auto-scrolls at edges, drops at exact 15-min slot every time.

### T-20 [P0] Fix Overnight Split & Day-2 `(cont.)` Mutation Bug
- **Where:** `src/views/Calendar.tsx:257, 282-302, 525-556`.
- **Why:** Previously, resizing or dragging the Day 2 `(cont.)` slice mutated `t.dueTime = "00:00"` and corrupted Day 1's original time!
- **Exact Steps:**
  1. When `dragRef.current.isContinuation === true`:
     - **If `mode === "move"`:** Treat it as moving the entire block cleanly to the dropped `(currentDate, currentStartMin)` with `originalDurationMin` preserved (if dropped on Day 2 at 09:00, the block moves cleanly to Day 2 09:00; if dragged back to Day 1 at 22:00, it returns cleanly to Day 1 22:00!).
     - **If `mode === "resize-bottom"`:** Adjust `originalDurationMin = (1440 - originalStartMin) + newDay2Dur` while keeping `date = originalDate` and `time = minToTime(originalStartMin)` UNCHANGED!
     - **If `mode === "resize-top"`:** Disable top-edge resize on a `(cont.)` slice (or visually show a subtle "Continued from yesterday" connector badge with no top resize handle).
  2. Cap `resize-bottom` duration at `Math.min(1440, Math.max(15, ...))` (max 24 hours, never infinite).
- **Acceptance Check:** Drag a 2-hour block to 23:00 on Day 1 → Day 2 shows 00:00–01:00 `(cont.)`. Drag Day 2 bottom edge to 02:00 → Day 1 stays at 23:00 and total duration becomes 3h. Drag Day 2 slice to Day 2 10:00 → block cleanly moves to Day 2 10:00. Drag it back to Day 1 15:00 → block returns cleanly to Day 1 15:00.

### T-21 [P1] Fix Habit Drag/Drop on Calendar & Respect Habit Duration
- **Where:** `src/views/Calendar.tsx:865-888`.
- **Why:** Dropping a Habit on a day column ignores the target day and uses a hardcoded duration instead of `habit.durationMin`.
- **Exact Steps:**
  1. Support `durationMin?: number` on `Habit` (default `30` min).
  2. When dragging a Habit vertically on the Calendar, update `habit.time = minToTime(currentStartMin)`.
  3. When resizing a Habit's bottom edge on the Calendar, update `habit.durationMin = currentDur`.
  4. When dragging a Habit to the All-Day header, set `habit.time = undefined`.
  5. Only render a Habit on day `iso` if `isHabitScheduledOnDay(habit, iso)` is true (wired in T-28).
- **Acceptance Check:** Drag a Habit to `07:30` and resize to `45m` → persists across reload and shows 07:30–08:15 on scheduled days.

### T-22 [P1] Fix `calendarSync.ts` Destructive Overwrites, Midnight Overlap & Push-Forward Wrap
- **Where:** `src/utils/calendarSync.ts:19-78, 83-175, 222-229`.
- **Why:**
  1. `autoBlockUnscheduledSession` checks `if (t.due === sDate)` BEFORE checking `t.timeBlocks`, and **overwrites** an existing scheduled `dueTime` (e.g., 16:00 gets destroyed when you do a Focus session at 11:00!).
  2. `detectScheduleConflict` breaks on midnight-crossing sessions (`23:45` → `00:15` produces `startMin = 1425, endMin = 15`).
  3. `push_forward` wraps `23:30 + 45m` to `00:15` on the **same day** without incrementing `date`!
- **Exact Steps:**
  1. In `detectScheduleConflict` (`lines 32-36`): compute `endMin = startMin + durationMin` (do NOT take `% 1440` before overlap comparison!).
  2. In `autoBlockUnscheduledSession` (`lines 107-174`):
     - **Rule 1:** If task already has `timeBlocks[]`, check if an existing block overlaps `[startMin, startMin + durationMin]` on `sDate`; if yes, mark that block `done: true`; if NO, **append** `newBlock` to `timeBlocks[]` (never overwrite another slot!).
     - **Rule 2:** If task has NO `timeBlocks[]` and has NO `dueTime` (truly unscheduled), set `due: sDate, dueTime: startHM, durationMin`.
     - **Rule 3:** If task already has a scheduled `(due, dueTime)` that does NOT overlap this Focus session, convert to `timeBlocks: [existingBlock, newBlock]` so the user's original schedule is **preserved**, never overwritten!
  3. In `resolveScheduleConflict` (`lines 222-229` `push_forward`):
     ```ts
     const newTotal = h * 60 + m + durationMin;
     const dayOverflow = Math.floor(newTotal / 1440);
     targetTime = minToTime(newTotal % 1440);
     targetDate = dayOverflow > 0 ? addDaysIso(origDate, dayOverflow) : origDate;
     ```
     Apply both `date: targetDate` and `time: targetTime` (or `due: targetDate, dueTime: targetTime`).
- **Acceptance Check:** Schedule Task A at 16:00 → run a 25m Focus session on Task A at 11:00 → Calendar shows BOTH the 11:00 completed Focus block AND the original 16:00 planned block intact.

### T-23 [P1] Upgrade Instant Sync `urgentDelta` for All Schedule & Subtask Fields
- **Where:** `src/store.tsx:369-374`.
- **Why:** Moving a task on Calendar (`dueTime`, `durationMin`, `timeBlocks`), toggling a `subtask`, or linking a note wasn't included in 0ms `urgentDelta` sync.
- **Exact Steps:** Replace line 373 with:
  ```ts
  return !p || p !== t;
  ```
  (Since Redux/React immutable updates create a new task object reference ONLY when that task actually changed, `p !== t` catches 100% of field changes in $O(1)$ without missing `dueTime`, `timeBlocks`, `subtasks`, `priority`, or `linkedNoteIds`!)
- **Acceptance Check:** Drag a Calendar block on Device A → Device B reflects the new time immediately via delta sync.

### T-24 [P2] Add Unscheduled Tray + Subtask Drag-to-Calendar
- **Where:** `src/views/Calendar.tsx` (sidebar tray).
- **Why:** Users want to drag either a full Task OR an individual Subtask from the Calendar's unscheduled tray onto a time slot.
- **Exact Steps:**
  1. Add an expandable subtask chevron on each task in the Calendar Unscheduled Tray.
  2. Dragging a subtask onto a day/time slot creates a `TaskTimeBlock` on the parent task with `{ id: uid(), date: iso, time: minToTime(min), durationMin: subtask.estimateMin || 30, label: subtask.title, subtaskId: subtask.id }`.
- **Acceptance Check:** Expand a task in Calendar tray → drag Subtask #2 to 15:00 → block appears labeled with Subtask #2's title and linked via `subtaskId`.

---

## 7. PHASE 4 — All 8 Individual OS Apps & Deep Cross-App Interconnectivity

### T-25 [P1] Upgrade Unified Data Schema in `src/types.ts` (Backward-Compatible Optional Fields)
- **Where:** `src/types.ts:41-155`.
- **Why:** All OS-grade features (subtask scheduling, habit weekdays/targets, note tags/backlinks, session reflections) need clean, strictly optional fields so existing v1.1.8 vaults load with zero migration friction.
- **Exact Steps:** Add ONLY optional fields to existing interfaces:
  - `TaskTimeBlock`: add `subtaskId?: string | null;`
  - `Subtask`: add `estimateMin?: number; due?: string | null; dueTime?: string | null;`
  - `Habit`: add `frequency?: "daily" | "weekdays" | "custom"; daysOfWeek?: number[]; durationMin?: number; targetCount?: number; dailyCounts?: Record<string, number>; linkedProjectId?: string | null; archived?: boolean;`
  - `Note`: add `tags?: string[]; icon?: string; parentNoteId?: string | null;`
  - `Session`: add `note?: string; timeBlockId?: string | null;`
  - `Settings`: add `autoCheckUpdates?: boolean;`
- **Acceptance Check:** `npm run typecheck` passes with `0` errors and existing vaults load without any schema errors.

### T-26 [P1] Tasks & Subtasks OS — Inline Subtask Focus, Project Filter Listener & NLP Quick-Add
- **Where:** `src/views/Tasks.tsx`, `src/components/TaskDialog.tsx`, `src/store.tsx`.
- **Why:**
  1. `Notes.tsx:1321` dispatches `lifelog:filter-project`, but `Tasks.tsx` has **0 listeners**, making `[[#Project]]` links dead!
  2. Users cannot start a Focus session directly on a specific Subtask from the Task card.
  3. Users cannot set an estimate or schedule a Subtask.
- **Exact Steps:**
  1. Add `pendingProjectFilterId` and `pendingNoteId` + `focusSubtaskId` to `AppCtx` in `src/store.tsx` (replacing fragile `CustomEvent` + `setTimeout(60)` hacks!).
  2. Update `requestFocus(taskId?: string | null, subtaskId?: string | null)` in `src/store.tsx` to store `focusSubtaskId` and pass it to `Focus.tsx`.
  3. In `Tasks.tsx`, consume `pendingProjectFilterId` on mount/change to select that project tab immediately and clear it.
  4. On every Subtask row in `Tasks.tsx:2382-2425`, add:
     - Inline estimate badge (click to cycle `15m / 30m / 45m / 60m`).
     - Inline **Play/Focus icon button** calling `requestFocus(t.id, s.id)`.
     - Inline **Calendar icon button** opening `QuickBlockSchedulerModal` prefilled with `subtaskId: s.id, label: s.title`.
  5. Wire `parseNaturalTask()` from `src/utils/nlp.ts` into the Quick-Add bar in `Tasks.tsx` with live parsed preview chips (due date, time, `#project`, `@tag`, `!priority`).
- **Acceptance Check:** Click `[[#Project]]` in Notes → switches to Tasks AND filters to that exact project. Click Focus on Subtask #2 → Focus view opens pre-locked to that exact Task + Subtask.

### T-27 [P0/P1] Obsidian-Grade Notes OS — Fix Corrupt Wiki-Create Bug, Slash Menu, Split Live-Preview & Real Two-Way Backlinks
- **Where:** `src/views/Notes.tsx:1280-1380`, `src/components/Shell.tsx:2211-2217`, `src/utils/markdown.tsx`.
- **Why:**
  1. **Critical Bug (`Notes.tsx:1293, 1296`):** Clicking a non-existent `[[Wiki Link]]` creates a note with `folderId: "f-inbox"` (may not exist!) and `blob: { ciphertext: "", iv: "", salt: "" }` (invalid `EncBlob` schema — `types.ts` uses `{ plain: "" }` or `{ iv, d }`!).
  2. **Dead Event (`Notes.tsx:1320-1321`):** Uses `window.location.hash = "tasks"` + unheard `lifelog:filter-project`.
  3. **Shortcut Conflict (`Notes.tsx:510`):** `Ctrl+K` collides with global Command Palette.
  4. **Surface-level UX:** Toggle-only Write/Preview feels clunky compared to Obsidian.
- **Exact Steps:**
  1. **Fix Wiki-Link Note Creation (`Notes.tsx:1285-1305`):**
     - Use `folderId: state.folders.find((f) => f.id !== "f-daily")?.id ?? state.folders[0]?.id ?? "f-daily"`.
     - Use valid `blob: { plain: "" }` (encrypted on first save with `getActiveVaultKey()`).
  2. **Fix Project Wiki-Link Click (`Notes.tsx:1315-1326`):** Call `setPendingProjectFilterId(proj.id); setView("tasks");` instead of `window.location.hash` + dead `CustomEvent`.
  3. **Fix Command Palette Note Open (`Shell.tsx:2211-2217`):** Call `setPendingNoteId(note.id); setView("notes");` instead of `setTimeout(..., 60)` + `CustomEvent`. Consume `pendingNoteId` inside `Notes.tsx` `useEffect`.
  4. **Fix `Ctrl+K` Conflict (`Notes.tsx:510`):** Change Markdown link shortcut to `Ctrl+Shift+L` so `Ctrl/Cmd+K` ALWAYS opens the global Command Palette.
  5. **Add Obsidian-Grade Features in `Notes.tsx`:**
     - **3-Mode View Switcher:** `Write` | `Split` (side-by-side live preview on desktop `>= lg`) | `Read`.
     - **Slash Command Menu (`/`):** Typing `/` at start of a line or after whitespace opens a floating keyboard-navigable menu (`Heading 1/2/3`, `Checklist`, `Callout Box`, `Code Block`, `Divider`, `Link Task`, `Insert Today's Date`, `Convert Line to Task`).
     - **Real Two-Way Backlinks Panel:** Compute BOTH:
       - *Linked Tasks* (`task.linkedNoteIds.includes(selNote.id)`)
       - *Incoming Note Mentions* (other notes whose title/cache references `[[selNote.title]]` — store a lightweight `outlinks?: string[]` array of target note titles on `Note` metadata upon save so scanning backlinks is instant without decrypting every note!).
     - **One-Click "Selection → Task":** Floating toolbar button when text is selected in Write mode: creates a new Task with the selected text as `title`, attaches `linkedNoteIds: [selNote.id]`, and inserts `[[@Task Title]]` right below.
     - **Note Tags (`#tag`) + Custom Page Icon Picker:** Inline tag pills in the metadata bar with click-to-filter in the sidebar.
- **Acceptance Check:** Click `[[New Architecture Idea]]` → creates valid encrypted note in existing folder. Switch to Split mode → live preview updates as you type. Select text → "Create Task" → Task appears in Tasks linked back to Note, and Note shows it in Linked Tasks tray.

### T-28 [P1] Streaks-Grade Habits OS — Frequencies, Calendar Time, Multi-Count & Grace Days
- **Where:** `src/views/Habits.tsx`, `src/utils/core.ts` (`streakStats`).
- **Why:** Habits is currently only 247 lines with no edit-time UI, no weekday scheduling, no duration, no multi-count (e.g., 8 glasses), and rigid daily-only streak math.
- **Exact Steps:**
  1. Add `isHabitScheduledOnDay(h: Habit, iso: string): boolean` in `src/utils/core.ts` (handles `daily`, `weekdays` Mon–Fri, and `custom` `daysOfWeek[]`).
  2. Upgrade `streakStats(completions, habit?)` in `src/utils/core.ts` so unscheduled rest days do NOT break streaks!
  3. Upgrade Habit Create/Edit Modal in `src/views/Habits.tsx` to include:
     - Frequency selector (`Every day`, `Weekdays`, `Custom days` with Mon–Sun pill toggles).
     - Optional Calendar Time (`HH:mm`) + Duration (`15m / 30m / 45m / 60m`) so Habits show up cleanly on Calendar.
     - Optional Daily Target Count (`1` default, up to `20`, e.g., `3/8` progress ring).
     - Optional Linked Project selector.
  4. Add a **Today Completion Ring** header (`4/6 Habits Done Today`), weekly adherence %, and an Archive toggle.
- **Acceptance Check:** Create a Mon/Wed/Fri gym habit at `07:00` for `60m` → appears on Calendar ONLY on Mon/Wed/Fri at 07:00–08:00; skipping Tuesday does NOT break the streak.

### T-29 [P1] Session-Grade Focus OS — Subtask Checkoff, Session Reflection & Keyboard Control
- **Where:** `src/views/Focus.tsx`, `src/components/TimerPopout.tsx`, `src/components/EditSessionModal.tsx`.
- **Why:** Focus is the strongest view (62/100) but lacks subtask checkoff mid-session, post-session reflection notes, and `timeBlockId` linkage.
- **Exact Steps:**
  1. Consume `focusSubtaskId` from `useApp()` so launching Focus from a Subtask pre-selects both Task and Subtask.
  2. While a session is running for a task with subtasks, show a compact **Subtask Checklist drawer/strip** right below the timer so the user can check off subtasks without leaving Focus.
  3. On session completion/stop, show a quick 1-line optional **"What did you accomplish?"** reflection input saved to `session.note` (displayed in DayLog and Reports).
  4. Add global Focus shortcuts when Focus view is active (`Space`: pause/resume, `Shift+S`: stop & log).
- **Acceptance Check:** Start Focus on a Subtask → check off subtask inside Focus → stop session with a reflection note → reflection appears in DayLog timeline.

### T-30 [P1] DayLog OS — Unified Chronological Life Timeline
- **Where:** `src/views/DayLog.tsx`.
- **Why:** DayLog should be the daily receipt uniting Mood/Energy, Completed Tasks, Completed Habits, Focus Sessions (with reflection notes), and that day's Daily Note.
- **Exact Steps:**
  1. Render a clean vertical chronological timeline for the selected `iso` date merging:
     - Focus Sessions (with duration, pause count, and `session.note`).
     - Completed Tasks (`doneAt` on that date).
     - Completed Habits for that date (with 1-click toggle).
     - Direct inline preview + "Open in Notes OS" button for that day's Daily Note (`n.daily && n.day === sel`).
  2. Replace `liveTick` with `useMinuteTick()`.
- **Acceptance Check:** Complete 1 task, 1 habit, and 1 focus session with a note → all 3 appear chronologically on DayLog for today.

### T-31 [P2] Reports & Review OS — Clickable Drill-Downs & Zero-Lag Aggregations
- **Where:** `src/views/Reports.tsx`, `src/views/Review.tsx`.
- **Why:** Charts and breakdowns are currently read-only dead ends and recompute every 1 second during active timers.
- **Exact Steps:**
  1. Switch both views from `liveTick` to `useMinuteTick()`.
  2. Make every Project bar and Tag bar in `Reports.tsx` clickable: clicking a Project sets `pendingProjectFilterId` and navigates to `Tasks` filtered to that project.
  3. In `Review.tsx`, add a 1-click **"Carry Over Unfinished Tasks to Tomorrow"** action button for incomplete overdue/today tasks.
- **Acceptance Check:** Click a project bar in Reports → opens Tasks filtered to that project.

### T-32 [P1] Dashboard OS — True Actionable Control Center
- **Where:** `src/views/Dashboard.tsx`.
- **Why:** Dashboard should let the user run their day in 1 click without bouncing across 4 tabs.
- **Exact Steps:**
  1. Replace `liveTick` with `useMinuteTick()`.
  2. Add a **"Now / Up Next" Hero Strip** showing the current or next Calendar time block with a 1-click **"Start Focus"** button.
  3. Allow expanding subtasks inline on Dashboard Quick Tasks and checking them off directly.
  4. Make clicking any Habit in Habits Radar toggle today's completion with spring feedback.
- **Acceptance Check:** From Dashboard, start Focus on the next scheduled block, toggle a habit, and check off a subtask without leaving Dashboard.

### T-33 [P1] Universal Command Palette (`Ctrl/Cmd + K`) — Search Everything, Zero Race Conditions
- **Where:** `src/components/CommandPalette.tsx`, `src/components/Shell.tsx`.
- **Why:** Currently only searches tasks, notes (title only), and views. Missing Subtasks, Habits, Projects, Note Tags, and Quick OS Actions.
- **Exact Steps:**
  1. Add searchable groups in `CommandPalette.tsx`: `Actions`, `Tasks`, `Subtasks` (shows `Parent Task › Subtask`, clicking opens TaskDialog or starts Focus), `Notes` (matches title OR `#tags`), `Habits` (clicking toggles today's completion right from palette!), `Projects` (clicking filters Tasks to that project), `Navigation`.
  2. Add Quick Actions: `Start Focus Timer`, `Open Today's Daily Note`, `Open Sync & Backup`, `Toggle Dark/Light Theme`, `Create Habit`.
  3. Remove `setTimeout(..., 60)` in `Shell.tsx:2214` (now handled by `pendingNoteId` in T-27).
- **Acceptance Check:** Press `Ctrl+K` → type a habit name → press Enter → habit toggles today with toast. Type a subtask name → press Enter → jumps directly to its task.

### T-34 [P2] Settings OS — Split 2,628-Line Monolith & Add Vault Diagnostics
- **Where:** `src/views/Settings.tsx` (split into `src/views/settings/{AppearanceTab.tsx, SecurityTab.tsx, DataBackupTab.tsx, ShortcutsTab.tsx, AboutTab.tsx}`).
- **Why:** `Settings.tsx` is 2,628 lines in a single file — impossible for low-level AIs or humans to maintain cleanly.
- **Exact Steps:**
  1. Split into clean tab modules under `src/views/settings/` while keeping `src/views/Settings.tsx` as the thin tab-router shell (<200 lines).
  2. Add a **Vault Health & Security Status** panel in `SecurityTab.tsx` showing: Master Password status (`Active` / `Not Set`), Encryption Algorithm (`AES-256-GCM`), Local DB Engine (`SQLite WASM` / `Native SQLite`), Auto-Update Ping (`Off — Zero-Cloud` / `Opt-In`), and a manual **"Check for Updates"** button.
- **Acceptance Check:** All Settings tabs render identically with zero missing controls, and `Settings.tsx` is under 250 lines.

---

## 8. PHASE 5 — Bespoke Non-AI UI Redraft, Framer-Motion Physics & Code-Splitting

### T-35 [P1] Eliminate "AI-Coded UI" Look — Bespoke Design Token & Surface System
- **Where:** `src/index.css`, `src/components/ui.tsx`.
- **Why:** Current UI relies on heavy `backdrop-filter: blur(28px)` (`ui.tsx:116`, kills mobile/8GB RAM GPU), inconsistent border radii, noisy gradients, and non-tabular shifting timer numbers.
- **Exact Steps:**
  1. **Cap Glass Blur & Refine Surfaces in `src/index.css` & `src/components/ui.tsx:116`:**
     - Replace `blur(28px)` with `blur(12px)` on desktop and solid matte translucent surfaces (`rgba(..., 0.94)` with `backdrop-filter: none`) on mobile / when `settings.reduceTransparency` is true.
     - Standardize 3 crisp elevation tiers: `--surface-base`, `--surface-raised`, `--surface-overlay` with razor-sharp `1px solid var(--line)` hairline borders (Linear / Things 3 aesthetic).
  2. **Enforce Tabular Numerals:** Add `.tabular-nums { font-variant-numeric: tabular-nums; }` to all timers, calendar time labels, streak counts, and KPI metrics so digits never jitter horizontally.
  3. **Fix Mobile Viewport Height (`src/components/ui.tsx:127`):** Replace every `max-h-[90vh]` / `h-[76vh]` with `max-h-[90dvh]` / `h-[76dvh]` so mobile keyboard & address bars never clip modals.
  4. **Consistent Micro-Typography:** Use `letter-spacing: -0.02em` on display headings, `13.5px–15px` crisp body text, and `11px` uppercase tracked labels (`0.06em`) for metadata — remove decorative gradient text and unnecessary emoji clutter on chrome buttons.
- **Acceptance Check:** Zero `blur(28px)` or `90vh` instances remain in `src/`. Timers tick with zero horizontal jitter.

### T-36 [P1] Create Central Framer-Motion Physics Library (`src/utils/motion.ts`)
- **Where:** New file `src/utils/motion.ts`.
- **Why:** `framer-motion` is installed in `package.json` but has **0 imports** across the entire codebase! Real OS feel comes from consistent, physics-based micro-interactions that respect `settings.reduceMotion`.
- **Exact Steps:** Create `src/utils/motion.ts` exporting:
  ```ts
  export const SPRING_SNAPPY = { type: "spring", stiffness: 460, damping: 32, mass: 0.8 } as const;
  export const SPRING_GENTLE = { type: "spring", stiffness: 300, damping: 28, mass: 0.9 } as const;
  export const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

  export const viewVariants = {
    initial: { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0, transition: { duration: 0.18, ease: EASE_OUT_EXPO } },
    exit: { opacity: 0, y: -4, transition: { duration: 0.12 } },
  };

  export const modalVariants = {
    initial: { opacity: 0, scale: 0.96, y: 8 },
    animate: { opacity: 1, scale: 1, y: 0, transition: SPRING_SNAPPY },
    exit: { opacity: 0, scale: 0.97, y: 6, transition: { duration: 0.12 } },
  };

  export const listItemVariants = {
    initial: { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0, transition: SPRING_GENTLE },
    exit: { opacity: 0, height: 0, marginBottom: 0, transition: { duration: 0.16 } },
  };
  ```
  Wrap the app root in `<MotionConfig reducedMotion={state.settings.reduceMotion ? "always" : "user"}>`.
- **Acceptance Check:** Toggling "Reduce Motion" in Settings instantly disables all Framer Motion animations globally.

### T-37 [P1] Wire Framer Motion Across Shell Navigation, Modals & Lists
- **Where:** `src/components/Shell.tsx`, `src/components/MobileBottomNav.tsx`, `src/components/ui.tsx`, `src/views/Tasks.tsx`, `src/views/Habits.tsx`.
- **Exact Steps:**
  1. **Sliding Active Tab Pill:** Add `layoutId="nav-active-pill"` (desktop sidebar) and `layoutId="mobile-nav-pill"` (mobile bottom nav) with `SPRING_SNAPPY` so switching OS apps glides smoothly.
  2. **View Transitions:** Wrap the active view container in `Shell.tsx` with `<AnimatePresence mode="wait"><motion.div key={view} variants={viewVariants} initial="initial" animate="animate" exit="exit">`.
  3. **Spring Modals & Drawers:** Upgrade `<Modal>` in `src/components/ui.tsx` to use `<AnimatePresence>` + `modalVariants` (backdrop fade + spring scale-in).
  4. **Tactile Checkboxes & Habit Rings:** On Task/Subtask checkoff and Habit completion, add a crisp `motion.button whileTap={{ scale: 0.92 }}` and `motion.span` checkmark spring pop (`scale: [0.6, 1.15, 1]`).
- **Acceptance Check:** Switch between Tasks, Calendar, Notes, Habits → smooth 180ms glide, sliding active pill, tactile checkbox pops, zero layout jank.

### T-38 [P1] Code-Split All 10 Views with `React.lazy()` & Remove Bundle Warning Mask
- **Where:** `src/components/Shell.tsx`, `vite.config.js:84`.
- **Why:** Currently `dist/assets/ll-*.js` is a **1,001.19 kB** single chunk (`265 kB` gzip) and `vite.config.js:84` hides the warning via `chunkSizeWarningLimit: 1200`.
- **Exact Steps:**
  1. Convert all view imports in `src/components/Shell.tsx` (`Dashboard`, `Tasks`, `Focus`, `Calendar`, `Habits`, `Notes`, `DayLog`, `Reports`, `Review`, `Settings`, `Welcome`) to `React.lazy(() => import(...))`.
  2. Wrap the view outlet in `<Suspense fallback={<ViewSkeleton />}>` (a clean lightweight pulse skeleton matching `--surface-raised`).
  3. In `vite.config.js:84`, restore `chunkSizeWarningLimit: 500` and configure `manualChunks` to split `vendor-react`, `vendor-motion` (`framer-motion`), and `vendor-icons` (`lucide-react`).
- **Acceptance Check:** Run `npm run build` → initial entry JS chunk drops below **400 kB** uncompressed, and each OS view builds into its own lazy chunk.

### T-39 [P2] Add Keyboard-First OS Polish & Focus-Visible Rings
- **Where:** `src/index.css`, `src/components/Shell.tsx`.
- **Why:** Premium desktop OS apps (Linear, Things 3, Obsidian) have crisp keyboard focus rings and predictable `Escape` dismissal.
- **Exact Steps:**
  1. Add global `:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 6px; }` in `src/index.css`.
  2. Ensure `Escape` closes the topmost open modal/drawer/palette cleanly (LIFO order).
- **Acceptance Check:** Tab through Sidebar, TaskDialog, and Command Palette → every interactive control shows a clean accent focus ring.

---

## 9. PHASE 6 — Android Edge-to-Edge, Native Export, CI Hardening & Test Suite

### T-40 [P1] Android 16 (`targetSdkVersion = 36`) Edge-to-Edge, ProGuard & Native `.lifelog` Export
- **Where:** `android/app/src/main/java/com/lifelog/app/MainActivity.java`, `android/app/proguard-rules.pro`, `src/db/database.ts:495-506`.
- **Why:**
  1. `targetSdkVersion = 36` enforces edge-to-edge; without `WindowInsetsCompat`, content hides behind the status bar and gesture bar.
  2. `proguard-rules.pro` lacks Capacitor plugin keep rules, risking release APK crashes when `minifyEnabled` is turned on.
  3. `database.ts:497-505` exports `.lifelog` backups via `<a download>`, which silently fails inside Android WebView!
- **Exact Steps:**
  1. In `MainActivity.java`, apply `ViewCompat.setOnApplyWindowInsetsListener` to pass `systemBars()` / `ime()` insets cleanly to the WebView container (or CSS `--safe-top` / `--safe-bottom` variables).
  2. In `android/app/proguard-rules.pro`, add:
     ```proguard
     -keep class com.getcapacitor.** { *; }
     -keep class com.capacitorjs.plugins.** { *; }
     -keepclassmembers class * { @com.getcapacitor.PluginMethod <methods>; }
     ```
  3. In `src/db/database.ts:495-506`, detect `isNative` (`Capacitor.isNativePlatform()`): on Android/iOS, write the base64 backup to `Directory.Cache` via `@capacitor/filesystem` and open the native share sheet via `@capacitor/share` (falling back to `<a download>` only on Web).
- **Acceptance Check:** `npm run typecheck && npm run build` passes; Android export path uses native Filesystem + Share when `isNative` is true.

### T-41 [P2] Harden GitHub Actions Release Workflows & Checksums
- **Where:** `.github/workflows/build-apk.yml:59,73`, `.github/workflows/build-electron.yml`.
- **Why:** `build-apk.yml` has stale `v1.1.4` fallback strings and releases lack `SHA256SUMS.txt` integrity hashes.
- **Exact Steps:**
  1. In `.github/workflows/build-apk.yml:59,73`, read version dynamically from `package.json` (`node -p "require('./package.json').version"`) and fail the job if missing (remove hardcoded `v1.1.4`).
  2. Add a checksum step in both release workflows:
     ```bash
     sha256sum <artifacts> > SHA256SUMS.txt
     ```
     and attach `SHA256SUMS.txt` to the GitHub Release assets.
- **Acceptance Check:** `grep -rn "1\.1\.4" .github/` returns `0` hits.

### T-42 [P1] Add Automated Vitest Unit Test Suite for Critical Engines
- **Where:** `package.json`, `vitest.config.ts`, `src/__tests__/*.test.ts`.
- **Why:** Repository currently has **0 automated tests**, allowing regressions like the Calendar Day-2 wipe and Sync plaintext leak to ship unnoticed.
- **Exact Steps:**
  1. Install `vitest` as a devDependency (`npm install -D vitest`) and add `"test": "vitest run"` to `package.json`.
  2. Write 6 focused unit test suites in `src/__tests__/`:
     - `syncCrypto.test.ts`: ECDH P-256 keypair generation, HKDF AES-GCM encrypt/decrypt roundtrip, identical SAS code on both peers, rejection on tampered ciphertext.
     - `calendarGeometry.test.ts`: `yToSnappedMinutes` (including 23:45), `computeOvernightSplit` (23:00 + 120m → Day 1 60m + Day 2 60m `(cont.)`), dragging Day 2 back to Day 1 without corrupting Day 1 time.
     - `calendarSync.test.ts`: `autoBlockUnscheduledSession` preserves existing scheduled `dueTime` and `timeBlocks`; `detectScheduleConflict` handles midnight crossing (`23:45` → `00:15`); `push_forward` past midnight increments `date`.
     - `recurringTasks.test.ts`: `toggleDone` preserves `dueTime`, resets all `subtasks` to `done: false`, advances `timeBlocks` dates.
     - `habitStreaks.test.ts`: `isHabitScheduledOnDay` & `streakStats` with Mon/Wed/Fri schedule (rest days do not break streak).
     - `cascadeDelete.test.ts`: deleting a Note strips `linkedNoteIds` from Tasks; deleting a Task stops its running Focus session.
- **Acceptance Check:** Run `npm test && npm run typecheck && npm run build` — **100% of tests pass, 0 TypeScript errors, clean production build.**

---

## 10. Final Verification Checklist (Worker MUST Run Before Reporting Done)

Run these commands in order and paste the exact outputs in your completion report:

```bash
git ls-files node_modules | wc -l          # Must be 0
grep -rn "lifelog123" android/ .github/    # Must be 0 hits
grep -rn "toISOString().slice(0, 10)" src/ electron/  # Must be 0 hits
grep -rn "buymeacoffee.com/krish1411" src/ # Must be 0 hits
npm test                                   # All 6 test suites PASS
npm run typecheck                          # Exit code 0
npm run build                              # Exit code 0, main chunk < 400 kB
```
