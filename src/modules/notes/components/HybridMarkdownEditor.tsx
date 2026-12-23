import { useRef, useState, type ChangeEvent } from 'react';
import { Eye, FileCode2, ImagePlus, Maximize2, Minimize2, PanelRight, Pin, Trash2, Columns2, X } from 'lucide-react';
import { computeWordAndReadStats } from '../../../core/notes/safeMarkdown';
import { renderTemplate } from '../../../core/notes/templateEngine';
import { detectRuntimePlatform, getPlatformBridge } from '../../../platform/PlatformBridge';
import { useNoteStore } from '../../../stores/useNoteStore';
import { useTaskStore } from '../../../stores/useTaskStore';
import { useHabitStore } from '../../../stores/useHabitStore';
import { useFocusStore } from '../../../stores/useFocusStore';
import { useFeatureFlag } from '../../../stores/useSettingsStore';
import { useUiStore } from '../../../stores/useUiStore';
import { toLocalDateKey } from '../../../core/utils/dateKeys';
import { SafeMarkdownRenderer } from './SafeMarkdownRenderer';
import { SlashCommandMenu, type SlashCommandItem } from './SlashCommandMenu';

type EditorMode = 'preview' | 'split' | 'raw';

interface HybridMarkdownEditorProps {
  zenMode: boolean;
  onToggleZen: () => void;
  onToggleInspector: () => void;
  onWikiJump: (target: string) => void;
}

export function HybridMarkdownEditor({ zenMode, onToggleZen, onToggleInspector, onWikiJump }: HybridMarkdownEditorProps) {
  const draft = useNoteStore((s) => s.activeDraft);
  const notes = useNoteStore((s) => s.notes);
  const templates = useNoteStore((s) => s.templates);
  const saveStatus = useNoteStore((s) => s.saveStatus);
  const updateDraftTitle = useNoteStore((s) => s.updateDraftTitle);
  const updateDraftContent = useNoteStore((s) => s.updateDraftContent);
  const attachMediaToActiveNote = useNoteStore((s) => s.attachMediaToActiveNote);
  const togglePinNote = useNoteStore((s) => s.togglePinNote);
  const deleteNote = useNoteStore((s) => s.deleteNote);
  const tasks = useTaskStore((s) => s.tasks);
  const habits = useHabitStore((s) => s.habits);
  const habitLogs = useHabitStore((s) => s.logs);
  const focusSessions = useFocusStore((s) => s.sessions);
  const pushToast = useUiStore((s) => s.pushToast);
  const showTemplates = useFeatureFlag('notes.templates');

  const [mode, setMode] = useState<EditorMode>('split');
  const [slashQuery, setSlashQuery] = useState<string | null>(null);
  const [slashStartIdx, setSlashStartIdx] = useState<number>(0);
  const [webBannerDismissed, setWebBannerDismissed] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dialogActiveRef = useRef(false);
  const runtime = detectRuntimePlatform();

  if (!draft) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-sm text-[var(--ink-muted)]">
        <p>Select a note, open Today&apos;s Daily Note, or start a fresh draft.</p>
        <p className="text-xs mt-1">Empty drafts stay in RAM and never clutter your vault.</p>
      </div>
    );
  }

  const noteRecord = draft.noteId ? notes.find((n) => n.id === draft.noteId) : undefined;
  const stats = computeWordAndReadStats(draft.contentMd);

  const insertAtCursor = (snippet: string, replaceFrom?: number, replaceTo?: number) => {
    const el = textareaRef.current;
    const start = replaceFrom ?? el?.selectionStart ?? draft.contentMd.length;
    const end = replaceTo ?? el?.selectionEnd ?? draft.contentMd.length;
    const next = draft.contentMd.slice(0, start) + snippet + draft.contentMd.slice(end);
    void updateDraftContent(next);
    window.requestAnimationFrame(() => {
      el?.focus();
      const pos = start + snippet.length;
      el?.setSelectionRange(pos, pos);
    });
  };

  const expandAndInsertTemplate = (rawMd: string) => {
    const todayKey = toLocalDateKey();
    const completedTasks = tasks.filter((t) => t.deletedAt === null && t.status === 'done' && t.completedAt && toLocalDateKey(new Date(t.completedAt)) === todayKey).map((t) => t.title);
    const completedHabits = habitLogs.filter((l) => l.deletedAt === null && l.dateKey === todayKey && l.status === 'completed').map((l) => habits.find((h) => h.id === l.habitId)?.name ?? '').filter(Boolean);
    const focusMin = Math.round(focusSessions.filter((s) => s.deletedAt === null && s.dateKey === todayKey).reduce((acc, s) => acc + s.netWorkSec, 0) / 60);
    return renderTemplate(rawMd, { date: todayKey, completedTasks, completedHabits, focusSummary: `${focusMin}m deep work` });
  };

  const handleTextChange = (value: string, cursor: number) => {
    void updateDraftContent(value);
    const before = value.slice(0, cursor);
    const match = before.match(/(?:^|\s)\/([a-zA-Z0-9_-]*)$/);
    if (match) {
      setSlashQuery(match[1]);
      setSlashStartIdx(cursor - match[1].length - 1);
    } else {
      setSlashQuery(null);
    }
  };

  const endPickerGuard = () => {
    if (!dialogActiveRef.current) return;
    dialogActiveRef.current = false;
    void getPlatformBridge().then((b) => b.dialogs.endSystemDialog());
  };

  const openImagePicker = () => {
    void getPlatformBridge().then((b) => {
      if (!dialogActiveRef.current) {
        dialogActiveRef.current = true;
        b.dialogs.beginSystemDialog();
      }
      window.addEventListener('focus', () => window.setTimeout(endPickerGuard, 300), { once: true });
      fileInputRef.current?.click();
    });
  };

  const handleSlashSelect = (item: SlashCommandItem) => {
    const cursor = textareaRef.current?.selectionStart ?? draft.contentMd.length;
    setSlashQuery(null);
    if (item.action === 'image') {
      const cleaned = draft.contentMd.slice(0, slashStartIdx) + draft.contentMd.slice(cursor);
      void updateDraftContent(cleaned);
      openImagePicker();
      return;
    }
    if (item.action === 'template' && item.template) {
      insertAtCursor(expandAndInsertTemplate(item.template.contentMd), slashStartIdx, cursor);
      return;
    }
    if (item.insertText) insertAtCursor(item.insertText, slashStartIdx, cursor);
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    try {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      const wasPersisted = draft.isPersisted;
      const saved = await attachMediaToActiveNote(file);
      if (!saved) {
        pushToast({ message: 'Could not attach image.', tone: 'danger' });
        return;
      }
      if (wasPersisted) {
        insertAtCursor(`\n![${saved.fileName}](${saved.id})\n`);
      }
      pushToast({ message: saved.compressed ? `Compressed image attached (${Math.round(saved.sizeBytes / 1024)} KB).` : 'Original image attached.', tone: 'success' });
    } finally {
      endPickerGuard();
    }
  };

  const handleToggleChecklist = (lineIndex: number, nextChecked: boolean) => {
    const lines = draft.contentMd.split('\n');
    if (lineIndex < 0 || lineIndex >= lines.length) return;
    lines[lineIndex] = lines[lineIndex].replace(/\[([ xX])\]/, nextChecked ? '[x]' : '[ ]');
    void updateDraftContent(lines.join('\n'));
  };

  const statusLabel = !draft.isPersisted ? 'Draft (not saved yet)' : saveStatus === 'saving' ? 'Saving...' : 'Saved';

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-[var(--surface-1)] relative">
      <div className="flex items-center justify-between gap-2 flex-wrap border-b border-[var(--border-subtle)] px-3 py-2">
        <input
          type="text"
          value={draft.title}
          onChange={(e) => updateDraftTitle(e.target.value)}
          placeholder="Note title..."
          className="flex-1 min-w-[140px] bg-transparent text-sm sm:text-base font-semibold outline-none text-[var(--ink-primary)]"
        />
        <div className="flex items-center gap-1">
          <div className="inline-flex rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--canvas)] p-0.5 text-[11px]">
            {([
              { id: 'raw', label: 'Raw', icon: <FileCode2 className="w-3.5 h-3.5" /> },
              { id: 'split', label: 'Split', icon: <Columns2 className="w-3.5 h-3.5" /> },
              { id: 'preview', label: 'Preview', icon: <Eye className="w-3.5 h-3.5" /> },
            ] as const).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 ${mode === m.id ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-2)]'}`}
              >
                {m.icon}
                <span className="hidden sm:inline">{m.label}</span>
              </button>
            ))}
          </div>
          <button type="button" aria-label="Attach image" onClick={openImagePicker} className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded hover:bg-[var(--surface-2)] text-[var(--ink-secondary)]">
            <ImagePlus className="w-4 h-4" />
          </button>
          <input ref={fileInputRef} type="file" accept={runtime === 'capacitor' ? '*/*' : 'image/*'} onChange={(e) => void handleFileChange(e)} className="hidden" />
          {noteRecord && (
            <>
              <button type="button" aria-label="Pin note" onClick={() => void togglePinNote(noteRecord.id)} className={`min-w-[32px] min-h-[32px] flex items-center justify-center rounded hover:bg-[var(--surface-2)] ${noteRecord.pinned ? 'text-[var(--accent)]' : 'text-[var(--ink-secondary)]'}`}>
                <Pin className="w-4 h-4" />
              </button>
              <button type="button" aria-label="Delete note" onClick={() => void deleteNote(noteRecord.id)} className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded hover:bg-[var(--surface-2)] text-[var(--status-danger)]">
                <Trash2 className="w-4 h-4" />
              </button>
            </>
          )}
          <button type="button" aria-label="Toggle inspector" onClick={onToggleInspector} className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded hover:bg-[var(--surface-2)] text-[var(--ink-secondary)]">
            <PanelRight className="w-4 h-4" />
          </button>
          <button type="button" aria-label="Toggle Zen mode" onClick={onToggleZen} className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded hover:bg-[var(--surface-2)] text-[var(--ink-secondary)]">
            {zenMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {runtime === 'web' && !webBannerDismissed && (
        <div className="flex items-center justify-between gap-2 bg-[var(--surface-2)] border-b border-[var(--border-subtle)] px-3 py-1.5 text-[11px] text-[var(--ink-secondary)]">
          <span>Browser storage limits require compressed media. Download the native Desktop or Android app for uncompressed originals.</span>
          <button type="button" aria-label="Dismiss media notice" onClick={() => setWebBannerDismissed(true)} className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] shrink-0">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className={`flex-1 min-h-0 relative grid ${mode === 'split' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
        {slashQuery !== null && mode !== 'preview' && (
          <SlashCommandMenu
            query={slashQuery}
            tasks={tasks}
            habits={habits}
            templates={templates}
            showTemplates={showTemplates}
            onSelect={handleSlashSelect}
            onClose={() => setSlashQuery(null)}
          />
        )}
        {mode !== 'preview' && (
          <textarea
            ref={textareaRef}
            value={draft.contentMd}
            onChange={(e) => handleTextChange(e.target.value, e.target.selectionStart)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && slashQuery !== null) {
                e.preventDefault();
                setSlashQuery(null);
              }
            }}
            placeholder="Write in Markdown... Type / for slash commands or [[Note Name]] to link."
            className="w-full h-full min-h-[300px] resize-none bg-[var(--surface-1)] p-4 font-mono text-xs sm:text-sm leading-relaxed outline-none text-[var(--ink-primary)]"
          />
        )}
        {mode !== 'raw' && (
          <div className={`overflow-y-auto p-4 min-h-[300px] ${mode === 'split' ? 'border-t md:border-t-0 md:border-l border-[var(--border-subtle)] bg-[var(--canvas)]/40' : ''}`}>
            <SafeMarkdownRenderer contentMd={draft.contentMd} onToggleChecklistLine={handleToggleChecklist} onWikiClick={onWikiJump} />
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-3 py-1.5 text-[11px] text-[var(--ink-muted)] tabular-nums">
        <span>{stats.wordCount} words • {stats.readingTimeMin} min read</span>
        <span className={!draft.isPersisted ? 'text-[var(--status-warning)]' : saveStatus === 'saving' ? 'text-[var(--accent)]' : 'text-[var(--status-success)]'}>
          {statusLabel}
        </span>
      </div>
    </div>
  );
}
