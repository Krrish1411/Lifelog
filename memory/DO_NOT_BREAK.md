# LifeLog OS — Critical Invariants (`memory/DO_NOT_BREAK.md`)

> **STOP AND CHECK THIS LIST BEFORE EVERY COMMIT.** Breaking any item below is an automatic QA Blocker.

1. **NEVER run `cargo build`, `cargo tauri build`, or `./gradlew` locally** on the 8 GB RAM host. Use GitHub Actions CI only.
2. **NEVER mix package managers:** Keep `npm` (`package-lock.json`) strictly; zero `bun.lock`, `yarn.lock`, or `pnpm-lock.yaml`.
3. **NEVER add `"today"` to `TaskStatus`.** Statuses are strictly `inbox | todo | in_progress | waiting | done | cancelled`.
4. **NEVER delete historical Focus Sessions when deleting a Project or Task.** Always preserve `projectSnapshotName: "Deleted_<Name>"` and `taskSnapshotTitle: "Deleted_<Title>"`, and ALWAYS show the 2-option modal when deleting a Project.
5. **NEVER combine `pauseEvents` and `breakEvents`** into one metric or array. Pause (unplanned) and Break (planned) MUST stay separate.
6. **NEVER persist blank Daily Notes or blank New Notes.** Hold untouched drafts in RAM until content is typed or Daily Review submits.
7. **NEVER apply `backdrop-filter: blur(...)` to scrolling list rows** in iOS Liquid Glass or any other theme.
8. **NEVER use `preserveAspectRatio="none"`** on custom SVG charts containing `<text>` or `<circle>`. Always use `useContainerWidth`.
9. **NEVER trigger automatic browser `<a download>` popups** during rolling auto-backups on Web.
10. **NEVER use `dangerouslySetInnerHTML`, `innerHTML`, or `document.write`** for Markdown rendering.
11. **NEVER add GPS / geolocation APIs** anywhere in LifeLog OS or Android permissions.
12. **NEVER add `WEBKIT_DISABLE_DMABUF_RENDERER=1` or `WEBKIT_DISABLE_COMPOSITING_MODE=1`** to Linux/Tauri configs.
13. **NEVER attach a manual `ViewCompat.setOnApplyWindowInsetsListener` in Capacitor 8 `MainActivity.java`** (causes double-IME keyboard bug).
14. **NEVER use `| head` under `set -o pipefail`** in GitHub Actions scripts (causes SIGPIPE exit 141 — use `| sed -n '1,15p'`).
15. **NEVER statically import `@tauri-apps/api/*`, heavy export libs (`jspdf`, `exceljs`, `html-to-image`), or `demoData`** at module top level in shared UI code.
16. **NEVER hardcode `appMode === 'pro'`** inside components for sub-features — always check `useFeatureFlag(...)` so granular user toggles work.
17. **Enforce File Size Cap (`<= 300` target / `<= 350` hard cap for `.ts`/`.tsx` logic & UI; exempt types/registries/demo/tests).** Run `npm run check:lines` before every commit.
18. **Treat Neon-approved core files (`types.ts`, `vaultCrypto.ts`, `vaultDb.ts`, `eventBus.ts`, `featureFlags.ts`) as read-only** unless the active Phase file explicitly instructs modifying them.
