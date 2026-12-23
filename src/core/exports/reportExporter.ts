import type { FocusSession, Habit, Task } from '../db/types';
import type { EstimateVsActualReport, FocusSummary, VelocityAndAdherenceReport } from '../analytics/analyticsEngine';
import { useNoteStore } from '../../stores/useNoteStore';
import { toLocalDateKey } from '../utils/dateKeys';
import { formatSafeCsvRow, pdfSafeText, sanitizeSpreadsheetCell } from './exportSanitizers';
import { getPlatformBridge } from '../../platform/PlatformBridge';

export type PdfExportMode = 'white_paper' | 'dark_screen';

function waitTwoFrames(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

function fmtMin(sec: number): string {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
}

/**
 * Dual-mode visual PDF export strictly using dynamic imports (`html-to-image` + `jspdf`).
 * Restores all root theme/mode/class attributes inside `finally {}` no matter what.
 */
export async function exportVisualReportPdf(
  containerEl: HTMLElement,
  mode: PdfExportMode,
  filename: string,
): Promise<void> {
  const [{ toPng }, { jsPDF }] = await Promise.all([
    import('html-to-image'),
    import('jspdf'),
  ]);

  const root = document.documentElement;
  const savedHadDarkClass = root.classList.contains('dark');
  const savedDataMode = root.getAttribute('data-mode');
  const savedDataTheme = root.getAttribute('data-theme');

  try {
    root.classList.add('pdf-capturing');
    if (mode === 'white_paper') {
      root.classList.remove('dark');
      root.setAttribute('data-mode', 'light');
      if (savedDataTheme === 'amoled_black') {
        root.setAttribute('data-theme', 'clean_minimal');
      }
    } else {
      root.classList.add('dark');
      root.setAttribute('data-mode', 'dark');
    }

    await waitTwoFrames();

    const bgColor = mode === 'white_paper' ? '#FFFFFF' : '#0F1115';
    const dataUrl = await toPng(containerEl, {
      pixelRatio: 2,
      cacheBust: true,
      backgroundColor: bgColor,
    });

    const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const margin = 24;
    const usableW = pageW - margin * 2;
    const usableH = pageH - margin * 2 - 20;

    const paintPageBg = () => {
      if (mode === 'dark_screen') {
        pdf.setFillColor(15, 17, 21);
        pdf.rect(0, 0, pageW, pageH, 'F');
      }
    };

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load rendered report image.'));
      el.src = dataUrl;
    });

    const renderH = (img.height * usableW) / Math.max(1, img.width);
    let heightLeft = renderH;
    let positionY = margin + 20;

    paintPageBg();
    pdf.setFontSize(10);
    pdf.setTextColor(mode === 'dark_screen' ? 200 : 80);
    pdf.text(pdfSafeText(`LifeLog OS Report - ${filename.replace(/\.pdf$/i, '')}`), margin, margin + 8);
    pdf.addImage(dataUrl, 'PNG', margin, positionY, usableW, renderH);
    heightLeft -= usableH;

    while (heightLeft > 0) {
      pdf.addPage();
      paintPageBg();
      positionY = margin - (renderH - heightLeft);
      pdf.addImage(dataUrl, 'PNG', margin, positionY, usableW, renderH);
      heightLeft -= usableH;
    }

    const safeName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
    const bytes = new Uint8Array(pdf.output('arraybuffer'));
    const bridge = await getPlatformBridge();
    await bridge.files.saveManualFile(safeName, bytes, 'application/pdf');
  } finally {
    root.classList.remove('pdf-capturing');
    if (savedHadDarkClass) root.classList.add('dark');
    else root.classList.remove('dark');
    if (savedDataMode !== null) root.setAttribute('data-mode', savedDataMode);
    else root.removeAttribute('data-mode');
    if (savedDataTheme !== null) root.setAttribute('data-theme', savedDataTheme);
    else root.removeAttribute('data-theme');
  }
}

export interface AnalyticsExportBundle {
  rangeLabel: string;
  focusSummary: FocusSummary;
  estimateReport: EstimateVsActualReport;
  velocity: VelocityAndAdherenceReport;
  sessions: FocusSession[];
  tasks: Task[];
  habits: Habit[];
}

export async function exportAnalyticsExcel(
  bundle: AnalyticsExportBundle,
  filename: string,
): Promise<void> {
  const ExcelJS = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.creator = 'LifeLog OS';
  wb.created = new Date();

  const summary = wb.addWorksheet('Summary');
  summary.addRow([sanitizeSpreadsheetCell('Metric'), sanitizeSpreadsheetCell('Value')]);
  const summaryRows: [string, string | number][] = [
    ['Timeframe', bundle.rangeLabel],
    ['Net Focus', fmtMin(bundle.focusSummary.totalNetWorkSec)],
    ['Completed Sessions', bundle.focusSummary.completedSessionCount],
    ['Aborted Sessions', bundle.focusSummary.abortedSessionCount],
    ['Total Planned Break', fmtMin(bundle.focusSummary.totalBreakSec)],
    ['Total Unplanned Pause', fmtMin(bundle.focusSummary.totalPauseSec)],
    ['Pause Limit Breaches', bundle.focusSummary.pauseLimitBreaches],
    ['Pause-to-Focus Ratio (%)', bundle.focusSummary.pauseToFocusRatioPct],
    ['Tasks Created', bundle.velocity.createdCount],
    ['Tasks Completed', bundle.velocity.completedCount],
    ['Schedule Adherence (%)', bundle.velocity.scheduleAdherencePct ?? 'N/A'],
    ['Estimate Accuracy (%)', bundle.estimateReport.overallAccuracyPct ?? 'N/A'],
    ['Optimism Bias Factor', bundle.estimateReport.optimismBiasFactor ?? 'N/A'],
    ['Unestimated Logged (min)', bundle.estimateReport.unestimatedLoggedMinutes],
  ];
  for (const [k, v] of summaryRows) summary.addRow([sanitizeSpreadsheetCell(k), sanitizeSpreadsheetCell(v)]);

  const sessSheet = wb.addWorksheet('Focus Sessions');
  sessSheet.addRow(['Date', 'Mode', 'Task/Snapshot', 'Project/Snapshot', 'Net Min', 'Pause Min', 'Break Min', 'Completed']);
  for (const s of bundle.sessions.filter((x) => x.deletedAt === null)) {
    sessSheet.addRow([
      sanitizeSpreadsheetCell(s.dateKey),
      sanitizeSpreadsheetCell(s.mode),
      sanitizeSpreadsheetCell(s.taskSnapshotTitle ?? s.linkedTaskId ?? ''),
      sanitizeSpreadsheetCell(s.projectSnapshotName ?? s.linkedProjectId ?? ''),
      Math.round(s.netWorkSec / 60),
      Math.round(s.totalPauseSec / 60),
      Math.round(s.totalBreakSec / 60),
      s.completed ? 'Yes' : 'No',
    ]);
  }

  const taskSheet = wb.addWorksheet('Tasks');
  taskSheet.addRow(['Title', 'Status', 'Priority', 'Due Date', 'Est Min', 'Actual Focus Min']);
  for (const t of bundle.tasks.filter((x) => x.deletedAt === null)) {
    taskSheet.addRow([
      sanitizeSpreadsheetCell(t.title),
      sanitizeSpreadsheetCell(t.status),
      t.priority,
      sanitizeSpreadsheetCell(t.dueDate ?? ''),
      t.estimatedMinutes ?? '',
      Math.round(t.actualFocusSeconds / 60),
    ]);
  }

  const habitSheet = wb.addWorksheet('Habits');
  habitSheet.addRow(['Name', 'Archetype', 'Routine', 'Target', 'Unit', 'Archived']);
  for (const h of bundle.habits.filter((x) => x.deletedAt === null)) {
    habitSheet.addRow([
      sanitizeSpreadsheetCell(h.name),
      sanitizeSpreadsheetCell(h.archetype),
      sanitizeSpreadsheetCell(h.routine),
      h.targetValue,
      sanitizeSpreadsheetCell(h.unitLabel ?? ''),
      h.archived ? 'Yes' : 'No',
    ]);
  }

  const buffer = await wb.xlsx.writeBuffer();
  const bytes = new Uint8Array(buffer as ArrayBuffer);
  const safeName = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  const bridge = await getPlatformBridge();
  await bridge.files.saveManualFile(
    safeName,
    bytes,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
}

export async function exportAnalyticsCsv(rows: unknown[][], filename: string): Promise<void> {
  const csv = rows.map(formatSafeCsvRow).join('\n');
  const safeName = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  const bridge = await getPlatformBridge();
  await bridge.files.saveManualFile(safeName, csv, 'text/csv;charset=utf-8');
}

export async function saveReportDigestToNotes(
  bundle: AnalyticsExportBundle,
): Promise<boolean> {
  const { focusSummary: f, estimateReport: e, velocity: v, rangeLabel } = bundle;
  const md = [
    `# Productivity Report — ${rangeLabel}`,
    '',
    '## Key Metrics',
    `- **Net Focus:** ${fmtMin(f.totalNetWorkSec)} (${f.completedSessionCount} completed sessions)`,
    `- **Planned Break:** ${fmtMin(f.totalBreakSec)}`,
    `- **Unplanned Pause:** ${fmtMin(f.totalPauseSec)} (${f.pauseToFocusRatioPct}% ratio, ${f.pauseLimitBreaches} breaches)`,
    `- **Tasks:** ${v.completedCount} completed / ${v.createdCount} created`,
    v.scheduleAdherencePct !== null ? `- **Schedule Adherence:** ${v.scheduleAdherencePct}%` : null,
    e.overallAccuracyPct !== null ? `- **Estimate Accuracy:** ${e.overallAccuracyPct}%` : null,
    e.biasMessage ? `- **Calibration:** ${e.biasMessage}` : null,
    `- **Unestimated Focus:** ${e.unestimatedLoggedMinutes}m`,
    '',
    '## Top Projects (Actual vs Estimated)',
    ...e.perProject.slice(0, 6).map((p) => `- **${p.label}:** ${p.actualMin}m actual${p.estimatedMin > 0 ? ` / ${p.estimatedMin}m est` : ''}`),
  ]
    .filter((line): line is string => line !== null)
    .join('\n');

  const note = await useNoteStore.getState().upsertImportedNote(
    `Report — ${rangeLabel} (${toLocalDateKey()})`,
    md,
    'Reports',
    null,
  );
  return Boolean(note);
}
