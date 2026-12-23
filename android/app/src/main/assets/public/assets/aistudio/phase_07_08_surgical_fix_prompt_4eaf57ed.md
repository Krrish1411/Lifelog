# Phase 07 & Phase 08 — Zero-Guesswork Surgical Fix Prompt (for Helium)

**Target Commit:** `0173ef8` (`feat: Complete Phase 07 and Phase 08 for Review and Reports OS`)  
**Goal:** Resolve all **4 QA Blockers** blocking Phase 07 & Phase 08 `GO` sign-off, restore `npm ci` compatibility, route all Report exports through `PlatformBridge`, eliminate subtask double-counting, and fix High-Contrast donut hatching.

> **Strict Guardrails:**
> - **NEVER** use `bun` or commit `bun.lock`. Use `npm` and `package-lock.json` ONLY.
> - **DO NOT** run `cargo build`, `cargo tauri build`, or `./gradlew` locally (8 GB RAM limit).
> - Keep every touched file `<= 300` lines soft / `<= 350` lines hard (`npm run check:lines`).
> - Do NOT refactor unrelated files or add any new dependencies.

---

## Fix 1 — Delete `bun.lock` & Sync `package-lock.json` (CRITICAL CI BLOCKER)

**Root Cause:** `package.json` added `exceljs`, `html-to-image`, and `jspdf`, but `bun.lock` was generated instead of updating `package-lock.json`. GitHub Actions CI runs `npm ci`, which fails when `package.json` and `package-lock.json` are out of sync.

**Exact Actions:**
1. Delete `bun.lock` from the repo root:
   ```bash
   rm -f bun.lock
   ```
2. Regenerate `package-lock.json` cleanly using npm:
   ```bash
   npm install
   ```
3. Verify `git status` shows `bun.lock` deleted and `package-lock.json` updated (no `bun.lock` untracked or staged).

---

## Fix 2 — Route All Report Exports Through `PlatformBridge` + Fix Dark PDF `.dark` Class

**File:** `src/core/exports/reportExporter.ts`

**Root Cause:**
1. `exportVisualReportPdf` (line 114) calls `pdf.save(...)` directly, and `exportAnalyticsExcel` (line 207) / `exportAnalyticsCsv` (line 215) call raw `<a download>` via `downloadBlob(...)`. Both silently fail on Android Capacitor WebView and Tauri Desktop. All manual exports MUST use `(await getPlatformBridge()).files.saveManualFile(filename, content, mimeType)`.
2. Lines `61–63`: when exporting `dark_screen` PDF while the user is in Light mode, `root.setAttribute('data-mode', 'dark')` is set without `root.classList.add('dark')`, leaving Tailwind `dark:` utilities unstyled.

**Exact Code Changes in `src/core/exports/reportExporter.ts`:**
1. Add import at top of file:
   ```ts
   import { getPlatformBridge } from '../../platform/PlatformBridge';
   ```
2. **Delete** the unused `downloadBlob(...)` helper (lines 9–18).
3. In `exportVisualReportPdf` (lines 61–63), replace:
   ```ts
    } else if (savedDataMode !== 'dark') {
      root.setAttribute('data-mode', 'dark');
    }
   ```
   with:
   ```ts
    } else {
      root.classList.add('dark');
      root.setAttribute('data-mode', 'dark');
    }
   ```
4. In `exportVisualReportPdf` (line 114), replace:
   ```ts
    pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
   ```
   with:
   ```ts
    const safeName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
    const bytes = new Uint8Array(pdf.output('arraybuffer'));
    const bridge = await getPlatformBridge();
    await bridge.files.saveManualFile(safeName, bytes, 'application/pdf');
   ```
5. In `exportAnalyticsExcel` (lines 206–210), replace:
   ```ts
   const buffer = await wb.xlsx.writeBuffer();
   downloadBlob(
     new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
     filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`,
   );
   ```
   with:
   ```ts
   const buffer = await wb.xlsx.writeBuffer();
   const bytes = new Uint8Array(buffer as ArrayBuffer);
   const safeName = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
   const bridge = await getPlatformBridge();
   await bridge.files.saveManualFile(
     safeName,
     bytes,
     'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
   );
   ```
6. In `exportAnalyticsCsv` (lines 213–219), convert to `async` and route through `PlatformBridge`:
   ```ts
   export async function exportAnalyticsCsv(rows: unknown[][], filename: string): Promise<void> {
     const csv = rows.map(formatSafeCsvRow).join('\n');
     const safeName = filename.endsWith('.csv') ? filename : `${filename}.csv`;
     const bridge = await getPlatformBridge();
     await bridge.files.saveManualFile(safeName, csv, 'text/csv;charset=utf-8');
   }
   ```
   *(Note: `ReportsOSModule.tsx:164` already wraps `exportAnalyticsCsv(...)` inside `runExport(...)`, which awaits the callback.)*

---

## Fix 3 — Prevent Subtask Double-Counting in Analytics & Review Metrics

**Files:**
- `src/core/analytics/analyticsTimeSeries.ts`
- `src/core/review/reviewMetrics.ts`

**Root Cause:** `PHASES/PHASE_08.md` (T8.1) mandates *"Never double-count subtasks"*. Currently, `computeTaskVelocityAndAdherence`, `computeDailySeries`, and `reviewMetrics.ts` count both parent tasks and their subtasks (`t.parentId !== null`), inflating task velocity and review completion counts.

**Exact Code Changes:**
1. In `src/core/analytics/analyticsTimeSeries.ts`:
   - Line 190 (`computeTaskVelocityAndAdherence`), change:
     ```ts
     const activeTasks = tasks.filter((t) => t.deletedAt === null);
     ```
     to:
     ```ts
     const activeTasks = tasks.filter((t) => t.deletedAt === null && t.parentId === null);
     ```
   - Line 240 (`computeDailySeries`), change:
     ```ts
     if (t.deletedAt !== null || t.status !== 'done' || !t.completedAt) continue;
     ```
     to:
     ```ts
     if (t.deletedAt !== null || t.parentId !== null || t.status !== 'done' || !t.completedAt) continue;
     ```
2. In `src/core/review/reviewMetrics.ts`:
   - Line 147 (`computeDailyRecap`), add `t.parentId === null &&` inside the `completedTasks` filter:
     ```ts
     const completedTasks = activeTasks.filter(
       (t) => t.parentId === null && t.status === 'done' && t.completedAt !== null && dateKeyFromMs(t.completedAt) === dateKey,
     );
     ```
   - Line 200 (`computeWeeklyRecap`), add `t.parentId === null &&` inside the `completedTasks` filter.
   - Lines 245 & 248 (`computeMonthlyRecap`), add `t.parentId === null &&` inside both `monthTasks` and `prevTasks` filters.
3. Add a focused unit test in `src/core/analytics/__tests__/analyticsEngine.test.ts` verifying that a parent task + 2 completed subtasks count as `completedCount === 1` (and `createdCount === 1`) in `computeTaskVelocityAndAdherence` and `completedTasks === 1` in `computeDailySeries`.

---

## Fix 4 — Overlay High-Contrast Hatch Pattern in `SvgDonutChart.tsx` (Instead of Replacing Slice Fill)

**File:** `src/components/charts/SvgDonutChart.tsx`

**Root Cause:** Line 73 replaces `seg.slice.colorHex` with `url(#donut_hatch_${uid})` on odd slices in High-Contrast mode. Because the pattern has no background fill, odd slices turn transparent with faint lines instead of retaining their slice color + hatch overlay (unlike `SvgBarLineChart.tsx:73-79`).

**Exact Code Change in `src/components/charts/SvgDonutChart.tsx` (lines 66–81):**
Replace:
```tsx
        {segments.map((seg, idx) => (
          <circle
            key={seg.slice.key}
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={highContrast && idx % 2 === 1 ? `url(#donut_hatch_${uid})` : seg.slice.colorHex}
            strokeWidth={stroke}
            strokeDasharray={`${Math.max(1, seg.dashLen)} ${c}`}
            strokeDashoffset={seg.offset}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          >
            <title>{`${seg.slice.label}: ${seg.slice.value} (${seg.pct}%)`}</title>
          </circle>
        ))}
```
with:
```tsx
        {segments.map((seg, idx) => (
          <g key={seg.slice.key}>
            <circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={seg.slice.colorHex}
              strokeWidth={stroke}
              strokeDasharray={`${Math.max(1, seg.dashLen)} ${c}`}
              strokeDashoffset={seg.offset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            >
              <title>{`${seg.slice.label}: ${seg.slice.value} (${seg.pct}%)`}</title>
            </circle>
            {highContrast && idx % 2 === 1 && (
              <circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={`url(#donut_hatch_${uid})`}
                strokeWidth={stroke}
                strokeDasharray={`${Math.max(1, seg.dashLen)} ${c}`}
                strokeDashoffset={seg.offset}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
                pointerEvents="none"
              />
            )}
          </g>
        ))}
```

---

## Final Verification Gate (Run Before Commit & Push)

Run all 5 commands locally and confirm **100% PASS** with zero warnings/errors:

```bash
npm run typecheck && npm run lint && npm run check:lines && npm test && npm run build
```

Then verify:
1. `bun.lock` does **NOT** exist (`test ! -f bun.lock`).
2. `git status` includes updated `package-lock.json` and only the 4 targeted fix files + test update.
3. Commit with message: `fix(phase-07-08): sync package-lock, route exports via PlatformBridge, prevent subtask double-count, fix high-contrast donut` and push to `main`.
