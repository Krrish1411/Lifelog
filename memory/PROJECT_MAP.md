# Project Map

## Tech Stack
- Frontend: React 18 + TypeScript + Vite 6 + Tailwind CSS v4 + Framer Motion
- Database: `sql.js` (SQLite WASM + IndexedDB in browser), native SQLite in Electron, Capacitor on Android
- Testing: Vitest (`vitest run` on Node environment)
- Packaging: GitHub Pages (web), Electron (`electron/`), Capacitor (`android/`)

## Folder Structure
- `src/`: React views, components, store, crypto, P2P sync, SQLite drivers
  - `src/utils/motion.ts`: Spring presets, route/modal variants, `useEscapeLayer` LIFO Escape stack
  - `src/views/settings/`: Modular Settings tabs (`AppearanceTab`, `SecurityTab`, `DataBackupTab`, `ShortcutsTab`, `AboutTab`, `shared`)
  - `src/__tests__/`: Vitest unit tests (`syncCrypto`, `calendarGeometry`, `calendarSync`, `habitStreaks`, `cascadeDelete`, `recurringTasks`)
- `public/`: Static assets (`sql-wasm-browser.wasm`, `sql-wasm.wasm`, `manifest.json`, `sw.js`, icons)
- `electron/`: Desktop main/preload/db files
- `android/`: Capacitor Android project (`MainActivity.java` edge-to-edge insets, ProGuard rules)
- `.github/workflows/`: GitHub Actions (Pages deploy on `main`, Android APK + Linux Electron on `v*` tags with SHA256SUMS, daily cleanup)
- `scripts/`: `cleanup-storage.py` and helper scripts

## Connections
- `src/store.tsx` connects UI views (`src/views/*`, lazy-loaded from `src/components/Shell.tsx`) with SQLite drivers (`src/db/database.ts` -> `src/db/webSqlite.ts`, Electron IPC, or Capacitor native export).
- `src/db/webSqlite.ts` loads `./sql-wasm-browser.wasm` from `public/` and persists binary snapshots to IndexedDB.
