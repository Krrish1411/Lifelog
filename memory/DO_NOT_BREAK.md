# Do Not Break

- Keep `package.json` (`"dev": "vite"`) and `vite.config.js` (`base: "./"`) compatible with local PC, GitHub Pages, Electron, and Capacitor Android.
- Keep `public/sql-wasm-browser.wasm` and `public/sql-wasm.wasm` synced with the installed `sql.js` version, and keep relative `./` loading in `src/db/webSqlite.ts` for subpath deployments (`/Lifelog/`).
- Deploy GitHub Pages strictly from `main` branch inside this repo (`.github/workflows/deploy.yml`).
- Trigger Android APK (`.github/workflows/build-apk.yml`) and Linux Electron (`.github/workflows/build-electron.yml`) builds strictly on `v*` tag pushes only, keeping `SHA256SUMS-android.txt` / `SHA256SUMS-linux.txt` release checksums intact.
- Keep daily repo cleanup (`.github/workflows/cleanup-storage.yml`) preserving only the latest 10 workflow runs and their artifacts.
- Keep all date formatting local (`isoDate()` / `todayIso()`, never UTC `toISOString().slice(0, 10)`), and keep weekly empty-`byWeekday` recurrence anchored to the task's weekday (`src/utils/core.ts`).
- Keep glass `backdrop-filter` blur capped at `<= 12px` on desktop, solid matte surfaces on mobile (`max-width: 767px`), `dvh` viewport units (no `90vh`), and lazy-loaded routes keeping the main entry chunk under `400 kB`.
- Keep first-run onboarding modals (`WelcomeView` -> `NamePrompt` -> `OnboardingTour` -> `Greeting`) sequential via `Shell.tsx` and Escape dismissal managed by `useEscapeLayer` (`src/utils/motion.ts`).
- Keep Android edge-to-edge `WindowInsetsCompat` padding in `MainActivity.java` (with `--status-bar-height: 0px` in `src/utils/native.ts`), Capacitor Filesystem+Share `.lifelog` export in `src/db/database.ts`, and `vitest` test suite (`npm test`) passing cleanly alongside `npm run typecheck` and `npm run build`.
- Keep `Ctx` (`src/store.tsx`) and tick contexts (`src/context/TimerTickContext.tsx`) stored on `globalThis` via `Symbol.for`, keep `public/sw.js` disabled/purged in `import.meta.env.DEV` (`src/main.tsx`), and keep Vite dev/HMR paths (`/src/`, `/node_modules/`, `/@`, `?t=`, `?v=`) bypassed in `public/sw.js` so stale cached modules never break React Context.
