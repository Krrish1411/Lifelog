# PHASE 08 — Reports & Insights OS (Offline Analytics, Custom SVG Charts & Hardened Exports)

> **Project:** LifeLog OS (`krrish1411/Lifelog`)
> **Prerequisite:** Phase 07 committed & green
> **Target Output:** Complete offline **Reports & Insights OS** aggregating Tasks, Habits, Focus (Net Work, Pauses, Breaks, Distractions), Calendar Adherence, and LifeLog (Sleep/Energy) into zero-bloat **Custom Responsive SVG Charts**, a rule-based **Offline Insights & Correlation Engine** (gated by `>= 7` sessions baseline), timeframe comparison deltas, Home Launcher KPI pinning, and dynamically imported **Dual-Mode Light/Dark PDF (`html-to-image` + `jsPDF`), Formula-Safe Excel/CSV (`exceljs`), and 1-Click Markdown Digest** exports.

---

## Strict Guardrails (DO NOT VIOLATE)
1. **ZERO Heavy Chart or Screenshot Bloat:** NEVER install `recharts`, `chart.js`, `d3`, or `html2canvas`. Build custom SVG primitives using `useContainerWidth` (`ResizeObserver`), NEVER setting `preserveAspectRatio="none"` on SVGs with `<text>` or `<circle>`.
2. **True Dynamic Import for Exports:** `jspdf`, `exceljs`, and `html-to-image` MUST be loaded via `await import(...)` strictly inside click handlers — NEVER statically imported at top level! Keep `external: ['html2canvas']` in `vite.config.ts`.
3. **Dual-Mode PDF Capture Hygiene:** When exporting White-Paper PDF from Dark/AMOLED mode, temporarily clear `.dark`, `data-mode="dark"`, and dark themes, add `.pdf-capturing` (disabling animations & `[data-pdf-hide]` buttons), wait 2 `requestAnimationFrame` ticks, capture at `pixelRatio: 2`, and restore ALL attributes inside `finally {}`. For Dark Screen PDFs, paint EVERY A4 page canvas dark on Page 1 and immediately after every `pdf.addPage()`.
4. **ASCII & Formula Injection Safety:** Pass all `jsPDF` text through `pdfSafeText` (`₹` → `Rs. `, strip unsupported emojis). Prefix every CSV/Excel cell matching `/^[=+\-@\t\r]/` with `'`.
5. **Exact Math Integrity:** Never double-count Subtasks (always aggregate from `focus_sessions`), strictly exclude unestimated tasks from Estimate Accuracy %, and never show `NaN` or `Infinity` on empty states.

---

## Master Sub-Task Checklist
- [ ] **T8.1:** Pure Offline Analytics Engine (`analyticsEngine.ts`: Focus/Pause/Break KPIs, Distraction Breakdown, Estimate vs Actual + Bias Factor, 24h×7d Heatmap, Project×Hour Peak Matrix, Task Velocity, Calendar Adherence, Habit×Focus×Sleep Correlations with 7-session baseline gate) + Exhaustive Unit Tests
- [ ] **T8.2:** Custom Responsive SVG Chart Primitives (`SvgBarLineChart.tsx`, `SvgDonutChart.tsx`, `SvgProductivityHeatmap.tsx`, `SvgEstimateComparisonChart.tsx` — zero-bar guard, `W < 420` mobile tick thinning, High-Contrast hatch patterns, Privacy Blur aware)
- [ ] **T8.3:** Reports & Insights OS UI (`ReportsOSModule.tsx`: Timeframe Selector + Previous-Period Delta Badges, Focus Hygiene Panel, Estimate vs Actual Report, Project/Task Breakdown, Habit & Sleep Correlation Insights Cards, Pin KPI to Launcher toggle)
- [ ] **T8.4:** Hardened Client-Side Export Engine (`reportExporter.ts`: Dual-Mode Light/Dark Visual PDF via `html-to-image` + `jsPDF`, Structured Vector PDF, Formula-Safe CSV & Excel via `exceljs`, 1-Click Markdown Digest to Notes OS) + Launcher Pinned KPIs Wiring

---

## T8.1: Pure Offline Analytics & Correlation Engine

### Exact Files to Create
* `src/core/analytics/analyticsEngine.ts`
* `src/core/analytics/correlationEngine.ts`
* `src/core/analytics/__tests__/analyticsEngine.test.ts`

### Exact Implementation Spec
1. `computeFocusSummary(sessions: FocusSession[])`:
   * Returns `{ totalNetWorkSec, completedSessionCount, abortedSessionCount, avgFocusSec, longestSessionSec, totalBreakSec, avgBreakSec, totalPauseCount, totalPauseSec, avgPauseSec, pauseToFocusRatioPct, pauseLimitBreaches, distractionBreakdown: Record<DistractionTag, { count: number; totalSec: number }> }`.
   * Zero-data safe: returns `0` (never `NaN` or `Infinity`) when `sessions.length === 0`.
2. `computeEstimateVsActual(tasks: Task[], sessions: FocusSession[], projects: Project[])`:
   * Computes per-task, per-subtask, per-project, and per-tag `estimatedMin` vs `actualMin`.
   * Separates `unestimatedLoggedMinutes` into its own bucket so it NEVER corrupts accuracy math.
   * Computes `overallAccuracyPct` and `optimismBiasFactor` (e.g. `1.28` → *"On average you take 28% longer than estimated — apply a 1.28x buffer"*).
   * Preserves `Deleted_<ProjectName>` / `Deleted_<TaskTitle>` buckets cleanly from session snapshots!
3. `computeHourlyHeatmap(sessions: FocusSession[])`:
   * Builds `7 × 24` matrix scoring each hour by `netWorkMinutes * (1 - Math.min(0.6, pauseRatio))` and identifies the top **Peak Productivity Window** (e.g., `"09:00–12:00"`).
4. `computeProjectTimeOfDayMatrix(sessions: FocusSession[])`:
   * Buckets Morning (`05–11`), Afternoon (`12–16`), Evening (`17–21`), Night (`22–04`) per Project/Tag to surface best-fit task timing.
5. `computeTaskVelocityAndAdherence(tasks: Task[], sessions: FocusSession[], range)`:
   * Created vs Completed count trend + Calendar Schedule Adherence % (overlap between scheduled task blocks and actual focus/completed status).
6. `computeCorrelations(sessions, habits, habitLogs, lifelogs)`:
   * **Baseline Gate:** Returns `{ ready: false, currentSessions, requiredSessions: 7, insights: [] }` whenever `completedSessions < 7` so noisy/fake insights never mislead the user.
   * When `>= 7` sessions exist, computes statistically clear plain-English insight cards:
     * **Habit × Focus Lift:** Compares avg daily net focus & pause rate on days a habit was completed vs missed (requires `>= 3` days in each bucket).
     * **Sleep × Focus Lift:** Compares avg focus on `>= 7h` sleep days vs `< 7h` sleep days when LifeLog Sleep data exists.
     * **Habit × Mood/Energy:** Highlights habits associated with higher daily energy ratings.
7. `computePeriodComparison(current, previous)`: returns clean percentage deltas (`+14%`, `-8%`, or `null` when previous = 0).

### Hard Task Gate (`T8.1`)
```bash
test -f src/core/analytics/analyticsEngine.ts && test -f src/core/analytics/correlationEngine.ts && test -f src/core/analytics/__tests__/analyticsEngine.test.ts
npm run typecheck && npm run lint && npm test
```

---

## T8.2: Custom Zero-Dependency Responsive SVG Charts

### Exact Files to Create
* `src/components/charts/SvgBarLineChart.tsx` (daily Focus vs Break/Pause bar + velocity line combo)
* `src/components/charts/SvgDonutChart.tsx` (Project Time Share + Distraction Tag breakdown)
* `src/components/charts/SvgProductivityHeatmap.tsx` (7-day × 24-hour intensity matrix with crisp hover/tap tooltip)
* `src/components/charts/SvgEstimateComparisonChart.tsx` (grouped Estimated vs Actual horizontal/vertical bars)
* `src/components/charts/__tests__/chartsGuard.test.ts`

### Exact Implementation Spec
1. Every chart uses `useContainerWidth(ref)` and sets `viewBox={`0 0 ${W} ${H}`}` without `preserveAspectRatio="none"`.
2. Zero-value bar guard: `value > 0 ? Math.max(2, barHeight) : 0`.
3. Compact mobile mode (`W < 420`): reduce X-axis tick density and left padding automatically.
4. High-Contrast mode: include SVG `<pattern>` diagonal hatches alongside fill colors + crisp value labels.

### Hard Task Gate (`T8.2`)
```bash
test -f src/components/charts/SvgBarLineChart.tsx && test -f src/components/charts/SvgDonutChart.tsx && test -f src/components/charts/SvgProductivityHeatmap.tsx
! grep -rn 'preserveAspectRatio="none"' src/components/charts/
npm run typecheck && npm run lint && npm test
```

---

## T8.3: Reports & Insights OS UI & Launcher KPI Pinning

### Exact Files to Create / Edit
* `src/modules/reports/ReportsOSModule.tsx` (lazy-loaded root: Timeframe selector `Today | Week | Month | 30d | 90d | Custom` + Compare toggle, Export toolbar, Tab switcher via `useSlidingPill`: `Overview & Insights`, `Focus & Pauses`, `Estimate vs Actual`, `Projects & Tasks`, `Habits & LifeLog`)
* `src/modules/reports/components/KpiStatCard.tsx` (`tabular-nums`, fluid `clamp(...)` sizing for 360px safety, previous-period delta pill, Pin-to-Launcher bookmark button)
* `src/modules/reports/components/InsightsPanel.tsx` (renders baseline progress bar `3/7 sessions` before threshold, then actionable plain-English insight cards)
* `src/modules/launcher/LauncherHome.tsx` (render user's `settings.pinnedLauncherKpis` live cards cleanly at top of Launcher Grid!)
* `src/App.tsx` (wire lazy `ReportsOSModule`)

### Hard Task Gate (`T8.3`)
```bash
test -f src/modules/reports/ReportsOSModule.tsx && test -f src/modules/reports/components/KpiStatCard.tsx
grep -q "ReportsOSModule" src/App.tsx
npm run typecheck && npm run lint && npm test
```

---

## T8.4: Hardened Dynamic PDF, Excel, CSV & Markdown Digest Exports

### Exact Files to Create
* `src/core/exports/exportSanitizers.ts` (`sanitizeSpreadsheetCell(val)` prefixing `/^[=+\-@\t\r]/` with `'`; `pdfSafeText(str)` mapping `₹` → `Rs. ` and stripping non-Latin1 glyphs for standard `jsPDF` fonts)
* `src/core/exports/reportExporter.ts` (ALL heavy libs strictly dynamically imported via `await import('jspdf')`, `await import('exceljs')`, `await import('html-to-image')`:
  * `exportVisualReportPdf(containerEl, mode: 'white_paper' | 'dark_screen', filename)` — handles dual-mode theme switching + `.pdf-capturing` + 2 `requestAnimationFrame` waits + `finally {}` full attribute restore + dark page background painting after every `pdf.addPage()`
  * `exportAnalyticsExcel(data, filename)` — multi-sheet workbook (*Summary*, *Focus Sessions*, *Tasks*, *Habits*) with formula-sanitized cells
  * `exportAnalyticsCsv(rows, filename)` — formula-sanitized CSV
  * `saveReportDigestToNotes(summary, rangeLabel)` — writes clean Markdown report note into Notes OS)
* `src/core/exports/__tests__/exportSanitizers.test.ts`

### Exact Implementation Spec
1. Install `jspdf`, `exceljs`, `html-to-image`, `fflate` via `npm` (`package-lock.json` only).
2. Confirm `dist/assets` keeps `jspdf`, `exceljs`, and `html-to-image` in separate lazy chunks (NEVER inside main entry chunk!).
3. Unit tests verify formula injection strings (`"=CMD|'/C calc'!A0"`, `"+1+1"`, `"-2+3"`, `"@SUM(A1)"`) are all safely prefixed with `'`, and `pdfSafeText("₹500 🎯")` yields `"Rs. 500"`.

### Hard Phase 08 Final Gate (MUST PASS BEFORE COMMIT)
```bash
test -f src/core/exports/exportSanitizers.ts && test -f src/core/exports/reportExporter.ts
! grep -rn "^import .*['\"]jspdf['\"]\|^import .*['\"]exceljs['\"]\|^import .*['\"]html-to-image['\"]" src/
npm run typecheck && npm run lint && npm test && npm run build
```
