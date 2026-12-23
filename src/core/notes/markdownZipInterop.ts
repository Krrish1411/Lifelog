import type { Note, NoteFolder } from '../db/types';

function sanitizePathSegment(name: string): string {
  return name.replace(/[<>:"/\\|?*]/g, '_').replace(/\s+/g, ' ').trim() || 'Untitled';
}

function buildYamlFrontmatter(note: Note): string {
  const lines = [
    '---',
    `id: ${note.id}`,
    `title: "${note.title.replace(/"/g, '\\"')}"`,
    note.dateKey ? `date: ${note.dateKey}` : null,
    `pinned: ${note.pinned ? 'true' : 'false'}`,
    `updatedAt: ${new Date(note.updatedAt).toISOString()}`,
    '---',
    '',
  ].filter((l): l is string => l !== null);
  return lines.join('\n');
}

export function parseFrontmatterAndBody(raw: string, fallbackTitle: string): {
  title: string;
  dateKey: string | null;
  body: string;
} {
  const normalized = raw.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    return { title: fallbackTitle, dateKey: null, body: normalized };
  }
  const endIdx = normalized.indexOf('\n---\n', 4);
  if (endIdx === -1) {
    return { title: fallbackTitle, dateKey: null, body: normalized };
  }
  const fm = normalized.slice(4, endIdx);
  const body = normalized.slice(endIdx + 5);
  const titleMatch = fm.match(/^title:\s*"?(.*?)"?\s*$/m);
  const dateMatch = fm.match(/^date:\s*(\d{4}-\d{2}-\d{2})\s*$/m);
  return {
    title: titleMatch?.[1]?.replace(/\\"/g, '"').trim() || fallbackTitle,
    dateKey: dateMatch?.[1] ?? null,
    body,
  };
}

/**
 * Dynamically imports `fflate` to export all active notes and folder hierarchy
 * as clean unencrypted Markdown files with YAML frontmatter in a `.zip`.
 */
export async function exportNotesToMarkdownZip(notes: Note[], folders: NoteFolder[]): Promise<Uint8Array> {
  const { strToU8, zipSync } = await import('fflate');
  const folderById = new Map(folders.filter((f) => f.deletedAt === null).map((f) => [f.id, f]));
  const files: Record<string, Uint8Array> = {};
  const usedPaths = new Set<string>();

  for (const note of notes) {
    if (note.deletedAt !== null) continue;
    const folder = note.folderId ? folderById.get(note.folderId) : undefined;
    const folderPrefix = folder ? `${sanitizePathSegment(folder.name)}/` : '';
    const baseName = sanitizePathSegment(note.title);
    let path = `${folderPrefix}${baseName}.md`;
    let suffix = 2;
    while (usedPaths.has(path.toLowerCase())) {
      path = `${folderPrefix}${baseName} (${suffix++}).md`;
    }
    usedPaths.add(path.toLowerCase());
    files[path] = strToU8(`${buildYamlFrontmatter(note)}${note.contentMd}`);
  }

  return zipSync(files, { level: 6 });
}

export interface ImportedMarkdownNote {
  title: string;
  folderName: string | null;
  dateKey: string | null;
  contentMd: string;
}

/** Parses either a single `.md` file or a `.zip` archive of `.md` notes via lazy `fflate`. */
export async function importMarkdownOrZip(
  fileName: string,
  bytes: Uint8Array,
): Promise<ImportedMarkdownNote[]> {
  if (fileName.toLowerCase().endsWith('.md') || fileName.toLowerCase().endsWith('.markdown')) {
    const text = new TextDecoder().decode(bytes);
    const fallbackTitle = fileName.replace(/\.(md|markdown)$/i, '');
    const parsed = parseFrontmatterAndBody(text, fallbackTitle);
    return [{ title: parsed.title, folderName: null, dateKey: parsed.dateKey, contentMd: parsed.body }];
  }

  const { strFromU8, unzipSync } = await import('fflate');
  const entries = unzipSync(bytes);
  const imported: ImportedMarkdownNote[] = [];

  for (const [entryPath, data] of Object.entries(entries)) {
    if (!/\.(md|markdown)$/i.test(entryPath)) continue;
    const parts = entryPath.split('/').filter(Boolean);
    const rawFile = parts.pop() ?? 'Untitled.md';
    const folderName = parts.length > 0 ? parts.join('/') : null;
    const fallbackTitle = rawFile.replace(/\.(md|markdown)$/i, '');
    const parsed = parseFrontmatterAndBody(strFromU8(data), fallbackTitle);
    imported.push({ title: parsed.title, folderName, dateKey: parsed.dateKey, contentMd: parsed.body });
  }
  return imported;
}
