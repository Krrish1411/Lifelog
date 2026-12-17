# Decisions

- Relative WASM path (`./${file}`) + `sql-wasm-browser.wasm` in `public/`: Fixes `sql.js` 1.14 WASM boot errors and supports GitHub Pages `/Lifelog/` subpath.
- Official `actions/deploy-pages@v4` in `.github/workflows/deploy.yml`: Deploys Pages directly inside this repo from `main` without external personal tokens.
- Tag-only `v*` triggers for Android & Linux only: Prevents wasted CI minutes on branch pushes, skips Windows/macOS builds, and publishes `SHA256SUMS` release checksums without filename collisions.
- `GITHUB_TOKEN` + `--keep 10` in `cleanup-storage.yml`: Automatically cleans old runs, artifacts, and excess caches daily across the repo without needing extra secrets.
- Lazy-loaded routes + `manualChunks` + `MotionConfig`: Keeps the main entry bundle around 324 kB (< 400 kB), avoids mobile GPU lag, and respects `reduceMotion`.
- Vitest (`vitest.config.ts`) in `node` environment: Fast, zero-browser unit test runner for crypto, recurrence, streaks, calendar math, notice filtering, auto-contrast, and cascade deletion (35 tests).
- Capacitor `Filesystem` + `Share` for native Android `.lifelog` export: Replaces broken browser `<a download>` on Android WebView so encrypted backups share cleanly.
- `Symbol.for` `globalThis` React Contexts + `import.meta.env.PROD` Service Worker gating (`src/store.tsx`, `src/context/TimerTickContext.tsx`, `src/main.tsx`, `public/sw.js`): Prevents Vite dev/HMR `?t=` cache mismatches and stale Service Worker caches from splitting React Context identity (`useApp outside provider`).
- Zero `backdrop-blur` / `backdropFilter` solid matte surfaces: Eliminates GPU compositing lag and fan noise on 8 GB RAM PCs and mobile devices while delivering a crisp Obsidian Matte & Warm Alabaster aesthetic.
- Keep-alive `<div hidden={view !== id}>` core view cache: Preserves scroll position, decrypted note text, and expanded folders with instant sub-16ms view switching and zero `<ViewSkeleton>` reload flash.
- Pure Node.js `http` + `crypto` for Same-WiFi direct LAN sync (`electron/lanSync.cjs`): Zero extra npm dependencies, zero internet calls, and ephemeral 30-minute auto-timeout for total local sovereignty.
- Mathematical WCAG 2.1 AAA auto-contrast solver (`src/utils/autoContrast.ts`): Replaces 728 lines of manual hex tokens with automated contrast guarantees (≥ 7:1 text, ≥ 4.5:1 buttons) across all custom user accent colors.
