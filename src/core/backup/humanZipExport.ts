import type { FocusSession, Habit, Note, Task } from '../db/types';
import { getAllEncrypted } from '../db/vaultDb';
import { formatSafeCsvRow } from '../exports/exportSanitizers';
import { getPlatformBridge } from '../../platform/PlatformBridge';
import { toLocalDateKey } from '../utils/dateKeys';

function safeFileSlug(title: string): string {
  const cleaned = title.replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  return cleaned || 'note';
}

/**
 * Exports a human-readable ZIP archive (Notes as .md + Tasks/Habits/Focus as sanitized .csv).
 * Strictly lazily imports `fflate` so it stays out of the initial bundle.
 */
export async function exportHumanReadableZip(dek: CryptoKey): Promise<string> {
  const [{ zipSync, strToU8 }, notes, tasks, habits, sessions, bridge] = await Promise.all([
    import('fflate'),
    getAllEncrypted<Note>(dek, 'notes', false),
    getAllEncrypted<Task>(dek, 'tasks', false),
    getAllEncrypted<Habit>(dek, 'habits', false),
    getAllEncrypted<FocusSession>(dek, 'focus_sessions', false),
    getPlatformBridge(),
  ]);

  const files: Record<string, Uint8Array> = {};
  const usedNames = new Map<string, number>();

  for (const n of notes) {
    const base = safeFileSlug(n.title);
    const count = usedNames.get(base) ?? 0;
    usedNames.set(base, count + 1);
    const suffix = count > 0 ? `-${count}` : '';
    const path = `notes/${base}${suffix}.md`;
    files[path] = strToU8(`# ${n.title}\n\n${n.contentMd}`);
  }

  const taskRows: unknown[][] = [
    ['ID', 'Title', 'Status', 'Priority', 'Due Date', 'Est Min', 'Actual Focus Min', 'Parent ID'],
    ...tasks.map((t) => [
      t.id,
      t.title,
      t.status,
      t.priority,
      t.dueDate ?? '',
      t.estimatedMinutes ?? '',
      Math.round(t.actualFocusSeconds / 60),
      t.parentId ?? '',
    ]),
  ];
  files['csv/tasks.csv'] = strToU8(taskRows.map(formatSafeCsvRow).join('\n'));

  const habitRows: unknown[][] = [
    ['ID', 'Name', 'Archetype', 'Routine', 'Target', 'Unit', 'Archived'],
    ...habits.map((h) => [h.id, h.name, h.archetype, h.routine, h.targetValue, h.unitLabel ?? '', h.archived ? 'Yes' : 'No']),
  ];
  files['csv/habits.csv'] = strToU8(habitRows.map(formatSafeCsvRow).join('\n'));

  const focusRows: unknown[][] = [
    ['ID', 'Date', 'Mode', 'Task/Snapshot', 'Project/Snapshot', 'Net Min', 'Pause Min', 'Break Min', 'Completed'],
    ...sessions.map((s) => [
      s.id,
      s.dateKey,
      s.mode,
      s.taskSnapshotTitle ?? s.linkedTaskId ?? '',
      s.projectSnapshotName ?? s.linkedProjectId ?? '',
      Math.round(s.netWorkSec / 60),
      Math.round(s.totalPauseSec / 60),
      Math.round(s.totalBreakSec / 60),
      s.completed ? 'Yes' : 'No',
    ]),
  ];
  files['csv/focus_sessions.csv'] = strToU8(focusRows.map(formatSafeCsvRow).join('\n'));

  files['README.txt'] = strToU8(
    `LifeLog OS Human-Readable Export (${toLocalDateKey()})\nContains ${notes.length} Markdown notes and CSV spreadsheets for Tasks, Habits, and Focus Sessions.\n`,
  );

  const zipBytes = zipSync(files, { level: 6 });
  const filename = `LifeLog-Export-${toLocalDateKey()}.zip`;
  await bridge.files.saveManualFile(filename, zipBytes, 'application/zip');
  return filename;
}
