import { useMemo, useState } from 'react';
import {
  Calendar,
  Download,
  FilePlus2,
  FileText,
  FolderPlus,
  LayoutTemplate,
  Network,
  Pin,
  Search,
  Upload,
} from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import type { NoteTemplate } from '../../core/db/types';
import { exportNotesToMarkdownZip, importMarkdownOrZip } from '../../core/notes/markdownZipInterop';
import { renderTemplate } from '../../core/notes/templateEngine';
import type { GraphEntityType } from '../../core/graph/graphIndex';
import { getPlatformBridge } from '../../platform/PlatformBridge';
import { toLocalDateKey } from '../../core/utils/dateKeys';
import { useNoteStore } from '../../stores/useNoteStore';
import { useFeatureFlag } from '../../stores/useSettingsStore';
import { useUiStore } from '../../stores/useUiStore';
import { MODULE_TINT_HEX } from '../../ui/accents/moduleTints';
import { HybridMarkdownEditor } from './components/HybridMarkdownEditor';
import { KnowledgeGraphCanvas } from './components/KnowledgeGraphCanvas';
import { NoteInspectorSidebar } from './components/NoteInspectorSidebar';
import { TemplateManagerModal } from './components/TemplateManagerModal';

export function NotesOSModule() {
  const folders = useNoteStore((s) => s.folders);
  const notes = useNoteStore((s) => s.notes);
  const activeNoteId = useNoteStore((s) => s.activeNoteId);
  const activeDraft = useNoteStore((s) => s.activeDraft);
  const openNote = useNoteStore((s) => s.openNote);
  const openNewNoteDraft = useNoteStore((s) => s.openNewNoteDraft);
  const openDailyNoteDraft = useNoteStore((s) => s.openDailyNoteDraft);
  const updateDraftContent = useNoteStore((s) => s.updateDraftContent);
  const createFolder = useNoteStore((s) => s.createFolder);
  const upsertImportedNote = useNoteStore((s) => s.upsertImportedNote);
  const setActiveRoute = useUiStore((s) => s.setActiveRoute);
  const pushToast = useUiStore((s) => s.pushToast);

  const showGraph = useFeatureFlag('notes.knowledgeGraph');
  const showTemplates = useFeatureFlag('notes.templates');

  const [selectedFolderId, setSelectedFolderId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [showInspector, setShowInspector] = useState(true);
  const [zenMode, setZenMode] = useState(false);
  const [graphView, setGraphView] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);

  const sortedFolders = useMemo(
    () => folders.filter((f) => f.deletedAt === null).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [folders],
  );

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes
      .filter((n) => n.deletedAt === null)
      .filter((n) => selectedFolderId === 'all' || (selectedFolderId === 'unfiled' ? n.folderId === null : n.folderId === selectedFolderId))
      .filter((n) => !q || n.title.toLowerCase().includes(q) || n.contentMd.toLowerCase().includes(q))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
  }, [notes, selectedFolderId, searchQuery]);

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    const created = await createFolder(newFolderName.trim());
    if (created) {
      setSelectedFolderId(created.id);
      setNewFolderName('');
    }
  };

  const handleJumpToEntity = (entityType: GraphEntityType, entityId: string) => {
    if (entityType === 'note') {
      setGraphView(false);
      openNote(entityId as `not_${string}`);
    } else if (entityType === 'task' || entityType === 'project' || entityType === 'tag') {
      setActiveRoute('tasks');
    } else if (entityType === 'habit') {
      setActiveRoute('habits');
    }
  };

  const handleWikiJump = (target: string) => {
    const lower = target.trim().toLowerCase();
    const existing = notes.find((n) => n.deletedAt === null && n.title.toLowerCase() === lower);
    if (existing) {
      openNote(existing.id);
      return;
    }
    openNewNoteDraft(selectedFolderId !== 'all' && selectedFolderId !== 'unfiled' ? (selectedFolderId as `fld_${string}`) : null, target.trim());
  };

  const handleExportZip = async () => {
    const zipBytes = await exportNotesToMarkdownZip(notes, folders);
    const bridge = await getPlatformBridge();
    const stamp = toLocalDateKey();
    const res = await bridge.files.saveManualFile(`lifelog-notes-${stamp}.zip`, zipBytes, 'application/zip');
    if (res.ok) pushToast({ message: `Exported ${notes.length} notes to clean Markdown ZIP.`, tone: 'success' });
  };

  const handleImportMdZip = async () => {
    const bridge = await getPlatformBridge();
    bridge.dialogs.beginSystemDialog();
    try {
      const picked = await bridge.files.pickImportFile(['.md', '.markdown', '.zip']);
      if (!picked) return;
      const imported = await importMarkdownOrZip(picked.name, picked.bytes);
      for (const item of imported) {
        await upsertImportedNote(item.title, item.contentMd, item.folderName, item.dateKey);
      }
      pushToast({ message: `Imported ${imported.length} Markdown note${imported.length === 1 ? '' : 's'}.`, tone: 'success' });
    } finally {
      bridge.dialogs.endSystemDialog();
    }
  };

  const handleInsertTemplate = (tpl: NoteTemplate) => {
    const expanded = renderTemplate(tpl.contentMd, { date: toLocalDateKey() });
    if (!activeDraft) {
      openNewNoteDraft(null, tpl.name);
      window.setTimeout(() => void updateDraftContent(expanded), 0);
      return;
    }
    void updateDraftContent(`${activeDraft.contentMd}${activeDraft.contentMd ? '\n\n' : ''}${expanded}`);
  };

  return (
    <div className={`${zenMode ? 'fixed inset-0 z-50 bg-[var(--canvas)]' : 'h-full min-h-[calc(100vh-140px)]'} flex flex-col`}>
      {!zenMode && (
        <div className="border-b border-[var(--border-subtle)] bg-[var(--surface-1)] px-4 py-3">
          <PageHeader
            title="Notes OS"
            subtitle="Pure Markdown • Zero-Ghost drafts • Bidirectional links"
            icon={<FileText className="w-5 h-5" />}
            tintHex={MODULE_TINT_HEX.notes}
            actions={
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => { setGraphView(false); openDailyNoteDraft(); }}
                  className="inline-flex items-center gap-1 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-1.5 font-medium hover:opacity-90"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Today&apos;s Note</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGraphView(false);
                    openNewNoteDraft(selectedFolderId !== 'all' && selectedFolderId !== 'unfiled' ? (selectedFolderId as `fld_${string}`) : null);
                  }}
                  className="inline-flex items-center gap-1 rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-2.5 py-1.5 font-medium hover:opacity-90 tactile-press"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>New Note</span>
                </button>
                {showTemplates && (
                  <button type="button" onClick={() => setTemplatesOpen(true)} className="inline-flex items-center gap-1 rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-2.5 py-1.5 hover:bg-[var(--surface-2)]">
                    <LayoutTemplate className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Templates</span>
                  </button>
                )}
                {showGraph && (
                  <button
                    type="button"
                    onClick={() => setGraphView((g) => !g)}
                    className={`inline-flex items-center gap-1 rounded-[var(--radius-input)] border px-2.5 py-1.5 ${graphView ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-medium' : 'border-[var(--border-subtle)] hover:bg-[var(--surface-2)]'}`}
                  >
                    <Network className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Graph</span>
                  </button>
                )}
                <button type="button" aria-label="Import Markdown or ZIP" onClick={() => void handleImportMdZip()} className="inline-flex items-center gap-1 rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-2 py-1.5 hover:bg-[var(--surface-2)]">
                  <Upload className="w-3.5 h-3.5" />
                </button>
                <button type="button" aria-label="Export Markdown ZIP" onClick={() => void handleExportZip()} className="inline-flex items-center gap-1 rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-2 py-1.5 hover:bg-[var(--surface-2)]">
                  <Download className="w-3.5 h-3.5" />
                </button>
              </div>
            }
          />
        </div>
      )}

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {!zenMode && (
          <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)] bg-[var(--canvas)] p-3 flex flex-col gap-3 max-h-72 lg:max-h-none overflow-y-auto">
            <div className="flex items-center gap-1.5 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-2.5 py-1.5 text-xs">
              <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search notes..."
                className="flex-1 min-w-0 bg-transparent outline-none"
              />
            </div>

            <div className="space-y-1 text-xs">
              <button
                type="button"
                onClick={() => setSelectedFolderId('all')}
                className={`w-full text-left rounded px-2 py-1 ${selectedFolderId === 'all' ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium' : 'hover:bg-[var(--surface-2)]'}`}
              >
                All Notes ({notes.filter((n) => n.deletedAt === null).length})
              </button>
              {sortedFolders.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSelectedFolderId(f.id)}
                  className={`w-full text-left truncate rounded px-2 py-1 ${selectedFolderId === f.id ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium' : 'hover:bg-[var(--surface-2)]'}`}
                >
                  {f.name}
                </button>
              ))}
              <div className="flex gap-1 pt-1">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void handleCreateFolder()}
                  placeholder="New folder..."
                  className="flex-1 min-w-0 rounded border border-[var(--border-subtle)] bg-[var(--surface-1)] px-2 py-1 text-[11px] outline-none"
                />
                <button type="button" aria-label="Create folder" onClick={() => void handleCreateFolder()} className="rounded border border-[var(--border-subtle)] px-2 py-1 hover:bg-[var(--surface-2)]">
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-1 border-t border-[var(--border-subtle)] pt-2">
              {filteredNotes.length === 0 ? (
                <p className="text-[11px] text-[var(--ink-muted)] px-2 py-2">No notes here yet.</p>
              ) : filteredNotes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => { setGraphView(false); openNote(n.id); }}
                  className={`w-full text-left rounded-[var(--radius-input)] px-2.5 py-2 text-xs ${
                    activeNoteId === n.id && !graphView ? 'bg-[var(--surface-1)] border border-[var(--accent)]' : 'hover:bg-[var(--surface-2)] border border-transparent'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-medium truncate">{n.title}</span>
                    {n.pinned && <Pin className="w-3 h-3 text-[var(--accent)] shrink-0" />}
                  </div>
                  <p className="text-[10px] text-[var(--ink-muted)] truncate mt-0.5">{n.wordCount} words</p>
                </button>
              ))}
            </div>
          </aside>
        )}

        <main className="flex-1 min-w-0 flex flex-col">
          {graphView && showGraph ? (
            <div className="p-4 space-y-2 flex-1">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Global Knowledge Graph</h2>
                <button type="button" onClick={() => setGraphView(false)} className="text-xs text-[var(--accent)] hover:underline">Back to Editor</button>
              </div>
              <KnowledgeGraphCanvas height={460} onJumpToEntity={handleJumpToEntity} />
            </div>
          ) : (
            <HybridMarkdownEditor
              zenMode={zenMode}
              onToggleZen={() => setZenMode((z) => !z)}
              onToggleInspector={() => setShowInspector((v) => !v)}
              onWikiJump={handleWikiJump}
            />
          )}
        </main>

        {!zenMode && showInspector && !graphView && (
          <NoteInspectorSidebar
            onOpenNote={(id) => openNote(id)}
            onJumpToEntity={handleJumpToEntity}
          />
        )}
      </div>

      <TemplateManagerModal
        open={templatesOpen}
        onClose={() => setTemplatesOpen(false)}
        onInsertTemplate={handleInsertTemplate}
      />
    </div>
  );
}
