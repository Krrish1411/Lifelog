# AGENTS.md — LifeLog OS Execution & Governance Contract

> **MANDATORY READ FOR ALL CODING AGENTS (Helium, AI Studio, Antigravity, or any automated worker).**
> Violating any rule in this file invalidates the phase commit. Read this file and `memory/STATE.md` at the start of EVERY session.

---

## 1. Project Identity & Ownership
* **Project:** LifeLog OS (`krrish1411/Lifelog`)
* **Type:** 100% Local-First, Encrypted Personal Operating System (Web PWA + Tauri v2 Desktop + Capacitor 8 Android)
* **Architecture Authority:** `MASTER_BLUEPRINT.md`, `DESIGN.md`, `docs/specs/*.md`, and `PHASES/PHASE_XX.md`
* **Human Founder:** Non-coder product lead who verifies via live preview, test outputs, and GitHub Actions cloud builds.

---

## 2. Mandatory Proof-of-Read Protocol (Session Start)
Before editing or creating ANY file in a new chat session, you MUST:
1. Read `AGENTS.md` (this file).
2. Read `memory/STATE.md` and `memory/DO_NOT_BREAK.md`.
3. Read the assigned `PHASES/PHASE_XX.md` file completely.
4. Output a concise **Proof-of-Read Block** (5–8 lines max) listing:
   * Current completed phase & next target task ID (e.g., `T1.1`).
   * Exact files you will create/edit in this step.
   * The Hard Gate commands you will run before committing.
5. **NEVER** invent features, rename schema fields, or skip tasks outside the active Phase file.

---

## 3. Phase-by-Phase Execution & Zero-Skip Protocol
1. Execute **strictly ONE Phase (or assigned Sub-Task group) at a time**.
2. Complete ALL files and wiring in that phase — never leave `TODO` stubs, uncalled helper functions, or orphaned components.
3. Run the Phase's **Hard Shell Gate** (typecheck, lint, unit tests, production build, and file/grep assertions).
4. Update `memory/STATE.md`, `memory/PROJECT_MAP.md` (if files added), and append one entry to `memory/CHANGELOG.md`.
5. Make a clean **local `git commit`** (`feat(phase-XX): ...`).
6. **STOP and report completion** (list changed files, commit SHA, and exact gate outputs). **DO NOT** run `git push` or create release tags unless the founder explicitly instructs you to push.

---

## 4. Hardware & Low-RAM Host Guardrails (8 GB RAM Limit)
* **NEVER run `cargo build`, `cargo tauri build`, `./gradlew assembleRelease`, or heavy native compilers locally.** They exhaust RAM and freeze the host machine.
* **Local validation MUST use ONLY:**
  ```bash
  npm run typecheck
  npm run lint
  npm test
  npm run build
  ```
* All native Rust (Tauri v2) and Android (Capacitor 8 / Gradle) compilation runs exclusively in **GitHub Actions CI**.
* **Lockfile Hygiene:** Use `npm` (`package-lock.json`) ONLY. NEVER introduce `bun.lock`, `yarn.lock`, or `pnpm-lock.yaml` (mixed lockfiles break cross-platform Rollup/esbuild optional binaries in CI).

---

## 5. Non-Negotiable Architecture & Code Quality Rules

### A. State & Performance Rules
1. **ZERO Monolithic React Contexts:** Never create a giant `AppContext` holding tasks, notes, focus state, and UI flags together. Use decoupled **Zustand** domain stores (`src/stores/useTaskStore.ts`, `useHabitStore.ts`, `useFocusStore.ts`, etc.) with granular selectors.
2. **True `React.lazy()` Code Splitting:** Every OS module (`TaskOS`, `HabitOS`, `FocusOS`, `CalendarOS`, `NotesOS`, `ReviewOS`, `LifeLogOS`, `ReportsOS`), heavy modal, `demoData`, and export libraries (`jspdf`, `exceljs`, `html-to-image`) MUST be dynamically imported. Never add a static sibling import that defeats code splitting.
3. **Virtualized Large Lists:** Any list capable of exceeding 150 rows (Tasks, Focus History, Notes Tree, LifeLog Timeline) MUST use progressive slicing or `@tanstack/react-virtual`.
4. **Zero Heavy Chart/Screenshot Bloat:** NEVER install `recharts`, `chart.js`, `d3`, or `html2canvas`. Use our custom responsive SVG chart primitives (`src/components/charts/`) with `useContainerWidth` (`ResizeObserver`) and `html-to-image` for visual exports.
5. **Latin-Only Local Fonts:** NEVER load Google Fonts from external CDNs at runtime. Load local Latin-subset `.woff2` Inter and JetBrains Mono via `src/styles/fonts.css` (`U+20B9` included).
6. **File Size Discipline (Token & Anti-Breakage Guard):**
   * Target **<= 300 lines** (hard cap **350 lines**) for `.tsx` UI components and `.ts` logic/store files, enforced by `npm run check:lines` (`scripts/check-lines.mjs`).
   * **Exemptions (soft cap ~650 lines):** `types.ts`, `featureFlags.ts`, `wordlist.ts`, `sampleWorkspaceGenerator.ts`, and `*.test.ts(x)`.
   * Split cleanly by responsibility (pure logic `.ts` vs UI `.tsx`) — never over-fragment into tiny 15-line files.
7. **Token-Saving Execution Discipline:**
   * Apply **targeted surgical edits** on existing files; NEVER rewrite an entire file for a small fix.
   * NEVER paste full source code back into chat replies; report ONLY changed file paths, commit SHA, and concise gate outputs.
   * Use quiet verification reporters (`npx vitest run --reporter=dot`, `npm run build -- --logLevel warn`) unless debugging a failure.

### B. Cross-Platform Bridge Rules
1. **Runtime Guard ALL Native Imports:** Never statically import `@tauri-apps/api/*` or Capacitor native plugins at top-level in shared UI code without guarding behind `PlatformBridge` (`'__TAURI_INTERNALS__' in window` / `Capacitor.isNativePlatform()`).
2. **No Linux Software-Rendering Hacks:** NEVER add `WEBKIT_DISABLE_DMABUF_RENDERER=1` or `WEBKIT_DISABLE_COMPOSITING_MODE=1` anywhere in Rust, shell scripts, or desktop files.
3. **Android Capacitor 8 IME Rule:** NEVER attach a manual `ViewCompat.setOnApplyWindowInsetsListener` in `MainActivity.java` on Capacitor 8 (collides with built-in `SystemBars` and doubles keyboard height). Keep `android:windowSoftInputMode="adjustNothing"` and `max-h-[96%]` (never `dvh`) on scrollable modals.
4. **Android Custom Extension Picker Rule:** Always set `accept="*/*"` on file `<input>` elements when running on Android WebView, and validate file extension + JSON/header schema in TypeScript.
5. **System Dialog Lock Guard:** Wrap every native file picker / folder picker / print dialog with `beginSystemDialog()` / `endSystemDialog()` so inactivity or blur listeners never falsely lock the vault.

### C. Security, Privacy & Backup Rules
1. **Zero Telemetry / Strict Offline:** No analytics SDKs, no crash reporters, no remote fonts, no external network calls except the user-toggleable 12-hour **Update & Notice Checker** hitting `api.github.com/repos/krrish1411/Lifelog/releases/latest` and `krrish1411.github.io/Lifelog/notice.json` (plus raw GitHub fallback).
2. **Zero Unsafe HTML Sinks:** NEVER use `dangerouslySetInnerHTML`, `innerHTML`, or `document.write` for user Markdown or notes. Render Markdown strictly via safe AST/React nodes.
3. **Formula Injection Sanitization:** Every CSV/Excel export cell starting with `=`, `+`, `-`, `@`, `\t`, or `\r` MUST be prefixed with `'`.
4. **Web Auto-Download Ban:** Rolling 7-day auto-backups MUST NEVER trigger automatic browser `<a download>` popups on unload, blur, close, or lock. Auto-writes run ONLY on Tauri Desktop, Capacitor Android, or an explicitly granted File System Access handle.
5. **Zero Secrets in Git:** Never commit `.jks`, `.keystore`, `keystore.properties`, API keys, or local `.env` secrets.

### D. UI, Motion & Accessibility Rules
1. **Semantic Tokens Only:** Never invent undefined Tailwind classes (e.g., `bg-brand-500` without defining it in CSS tokens). All 5 visual themes (`Clean Minimal`, `iOS Liquid Glass`, `Warm Paper`, `High Contrast`, `AMOLED True Black`) MUST work cleanly with WCAG AA+ contrast.
2. **Liquid Glass Performance Law:** NEVER apply `backdrop-filter: blur(...)` to scrolling list rows or large table containers. Reserve glass blur strictly for static chrome (dock, top header, floating timer pill, modals, and pinned hero cards).
3. **Motion Hygiene:** Never animate high-frequency typing, command palette arrow navigation, or fast checkbox clicks beyond micro-feedback (`<= 150ms`). Always respect `@media (prefers-reduced-motion: reduce)` and the user's `motionLevel` setting (`fluid | snappy | none`).
4. **360px Mobile Rule:** Every screen and modal MUST render cleanly at `360px` viewport width with zero horizontal overflow and `>= 44px` touch targets.
5. **No Ghost Notes:** Daily Notes and New Notes stay in RAM draft state until non-empty content is written or Daily Review is submitted.

---

## 6. Hard Gate Command Reference
Every phase commit MUST pass:
```bash
npm run typecheck && npm run lint && npm run check:lines && npm test && npm run build
```
If ANY check fails, fix the root cause before committing. Never silence TypeScript with `@ts-ignore` or `any` unless strictly documented at a third-party boundary.
