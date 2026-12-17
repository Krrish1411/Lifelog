# Decisions

- Relative WASM path (`./${file}`) + `sql-wasm-browser.wasm` in `public/`: Fixes `sql.js` 1.14 WASM boot errors and supports GitHub Pages `/Lifelog/` subpath.
- Official `actions/deploy-pages@v4` in `.github/workflows/deploy.yml`: Deploys Pages directly inside this repo from `main` without external personal tokens.
- Tag-only `v*` triggers for Android & Linux only: Prevents wasted CI minutes on branch pushes, skips Windows/macOS builds, and publishes `SHA256SUMS` release checksums without filename collisions.
- `GITHUB_TOKEN` + `--keep 10` in `cleanup-storage.yml`: Automatically cleans old runs, artifacts, and excess caches daily across the repo without needing extra secrets.
- Lazy-loaded routes + `manualChunks` + `MotionConfig`: Keeps the main entry bundle around 309 kB (< 400 kB), avoids mobile GPU lag (`<= 12px` desktop blur, solid matte mobile), and respects `reduceMotion`.
- Vitest (`vitest.config.ts`) in `node` environment: Fast, zero-browser unit test runner for crypto, recurrence, streaks, calendar math, and cascade deletion.
- Capacitor `Filesystem` + `Share` for native Android `.lifelog` export: Replaces broken browser `<a download>` on Android WebView so encrypted backups share cleanly.
- `Symbol.for` `globalThis` React Contexts + `import.meta.env.PROD` Service Worker gating (`src/store.tsx`, `src/context/TimerTickContext.tsx`, `src/main.tsx`, `public/sw.js`): Prevents Vite dev/HMR `?t=` cache mismatches and stale Service Worker caches from splitting React Context identity (`useApp outside provider`).
