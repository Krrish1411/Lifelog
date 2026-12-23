import { useMemo, useState } from 'react';
import { FilePlus2, FileText, Link2, Search, X } from 'lucide-react';
import { eventBus } from '../../../core/events/eventBus';
import { useNoteStore } from '../../../stores/useNoteStore';
import { useFeatureFlag } from '../../../stores/useSettingsStore';

interface LinkedNotesSectionProps {
  entityType: 'task' | 'habit' | 'project';
  entityId: string;
  suggestedTitle: string;
}

export function LinkedNotesSection({ entityType, entityId, suggestedTitle }: LinkedNotesSectionProps) {
  const notes = useNoteStore((s) => s.notes);
  const links = useNoteStore((s) => s.links);
  const linkEntityManual = useNoteStore((s) => s.linkEntityManual);
  const unlinkEntity = useNoteStore((s) => s.unlinkEntity);
  const createLinkedNote = useNoteStore((s) => s.createLinkedNote);
  const desktopSplit = useFeatureFlag('ui.desktopSplitView');

  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState('');

  const linked = useMemo(() => {
    const map = new Map<string, { linkId: `lnk_${string}` | null; noteId: `not_${string}`; title: string }>();
    for (const l of links) {
      if (l.deletedAt !== null) continue;
      if (l.sourceType === 'note' && l.targetType === entityType && l.targetId === entityId) {
        const note = notes.find((n) => n.id === l.sourceId && n.deletedAt === null);
        if (note && !map.has(note.id)) {
          map.set(note.id, { linkId: l.relation === 'manual_link' ? l.id : null, noteId: note.id, title: note.title });
        }
      }
    }
    return [...map.values()];
  }, [links, notes, entityType, entityId]);

  const candidates = useMemo(() => {
    const linkedIds = new Set(linked.map((x) => x.noteId));
    const q = query.trim().toLowerCase();
    return notes
      .filter((n) => n.deletedAt === null && !linkedIds.has(n.id) && (!q || n.title.toLowerCase().includes(q)))
      .slice(0, 6);
  }, [notes, linked, query]);

  const jumpToNote = (noteId: `not_${string}`) => {
    eventBus.emit('nav:jump_to_entity', {
      entityType: 'note',
      entityId: noteId,
      openInSplitPane: desktopSplit,
    });
  };

  const handleCreate = async () => {
    const created = await createLinkedNote(entityType, entityId, `${suggestedTitle} Notes`);
    if (created) jumpToNote(created.id);
  };

  return (
    <div className="space-y-2 text-xs border-t border-[var(--border-subtle)] pt-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-[var(--ink-secondary)] inline-flex items-center gap-1.5">
          <Link2 className="w-3.5 h-3.5" />
          <span>Linked Notes ({linked.length})</span>
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPickerOpen((o) => !o)}
            className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-2 py-1 text-[11px] hover:bg-[var(--surface-2)]"
          >
            Link
          </button>
          <button
            type="button"
            onClick={() => void handleCreate()}
            className="inline-flex items-center gap-1 rounded-[var(--radius-input)] bg-[var(--accent-soft)] text-[var(--accent)] px-2 py-1 text-[11px] font-medium hover:opacity-90"
          >
            <FilePlus2 className="w-3 h-3" />
            <span>New</span>
          </button>
        </div>
      </div>

      {linked.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {linked.map((item) => (
            <span key={item.noteId} className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-2)] pl-2 pr-1 py-0.5 text-[11px] max-w-full">
              <FileText className="w-3 h-3 text-[var(--accent)] shrink-0" />
              <button type="button" onClick={() => jumpToNote(item.noteId)} className="truncate hover:underline max-w-[160px]">
                {item.title}
              </button>
              {item.linkId && (
                <button type="button" aria-label="Unlink note" onClick={() => void unlinkEntity(item.linkId!)} className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--status-danger)]">
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      {pickerOpen && (
        <div className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--canvas)] p-2 space-y-1.5">
          <div className="flex items-center gap-1.5 border-b border-[var(--border-subtle)] pb-1">
            <Search className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search existing notes..."
              className="flex-1 min-w-0 bg-transparent outline-none text-xs"
            />
          </div>
          {candidates.length === 0 ? (
            <p className="text-[11px] text-[var(--ink-muted)] py-1">No matching notes.</p>
          ) : candidates.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => {
                void linkEntityManual(n.id, entityType, entityId);
                setPickerOpen(false);
                setQuery('');
              }}
              className="w-full text-left truncate rounded px-2 py-1 hover:bg-[var(--surface-2)]"
            >
              {n.title}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
