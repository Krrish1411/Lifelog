import { useMemo, useState } from 'react';
import { History, Link2, ListTree, Network, RotateCcw } from 'lucide-react';
import { extractOutline, parseMarkdownAst } from '../../../core/notes/safeMarkdown';
import { useNoteStore } from '../../../stores/useNoteStore';
import { useTaskStore } from '../../../stores/useTaskStore';
import { useHabitStore } from '../../../stores/useHabitStore';
import { useFeatureFlag } from '../../../stores/useSettingsStore';
import type { GraphEntityType } from '../../../core/graph/graphIndex';
import { KnowledgeGraphCanvas } from './KnowledgeGraphCanvas';

type InspectorTab = 'outline' | 'backlinks' | 'history' | 'graph';

interface NoteInspectorSidebarProps {
  onOpenNote: (noteId: `not_${string}`) => void;
  onJumpToEntity: (entityType: GraphEntityType, entityId: string) => void;
}

export function NoteInspectorSidebar({ onOpenNote, onJumpToEntity }: NoteInspectorSidebarProps) {
  const draft = useNoteStore((s) => s.activeDraft);
  const notes = useNoteStore((s) => s.notes);
  const links = useNoteStore((s) => s.links);
  const revisions = useNoteStore((s) => s.revisions);
  const restoreRevision = useNoteStore((s) => s.restoreRevision);
  const tasks = useTaskStore((s) => s.tasks);
  const projects = useTaskStore((s) => s.projects);
  const habits = useHabitStore((s) => s.habits);

  const showHistory = useFeatureFlag('notes.revisionHistory');
  const showGraph = useFeatureFlag('notes.knowledgeGraph');
  const showBacklinks = useFeatureFlag('notes.wikiLinksAndBacklinks');

  const [tab, setTab] = useState<InspectorTab>('outline');
  const [hops, setHops] = useState<1 | 2>(1);

  const outline = useMemo(() => (draft ? extractOutline(parseMarkdownAst(draft.contentMd)) : []), [draft]);
  const noteId = draft?.noteId ?? null;

  const backlinks = useMemo(() => {
    if (!noteId) return [];
    return links
      .filter((l) => l.deletedAt === null && l.targetType === 'note' && l.targetId === noteId)
      .map((l) => ({
        id: l.id,
        sourceType: l.sourceType,
        sourceId: l.sourceId,
        label:
          l.sourceType === 'note' ? notes.find((n) => n.id === l.sourceId)?.title ?? l.sourceId :
          l.sourceType === 'task' ? tasks.find((t) => t.id === l.sourceId)?.title ?? l.sourceId :
          l.sourceType === 'habit' ? habits.find((h) => h.id === l.sourceId)?.name ?? l.sourceId :
          projects.find((p) => p.id === l.sourceId)?.name ?? l.sourceId,
      }));
  }, [noteId, links, notes, tasks, habits, projects]);

  const outgoing = useMemo(() => {
    if (!noteId) return [];
    return links
      .filter((l) => l.deletedAt === null && l.sourceType === 'note' && l.sourceId === noteId)
      .map((l) => ({
        id: l.id,
        targetType: l.targetType,
        targetId: l.targetId,
        label:
          l.targetType === 'note' ? notes.find((n) => n.id === l.targetId)?.title ?? l.targetId :
          l.targetType === 'task' ? tasks.find((t) => t.id === l.targetId)?.title ?? l.targetId :
          l.targetType === 'habit' ? habits.find((h) => h.id === l.targetId)?.name ?? l.targetId :
          projects.find((p) => p.id === l.targetId)?.name ?? l.targetId,
      }));
  }, [noteId, links, notes, tasks, habits, projects]);

  const noteRevs = useMemo(
    () =>
      noteId
        ? revisions.filter((r) => r.noteId === noteId && r.deletedAt === null).sort((a, b) => b.createdAt - a.createdAt)
        : [],
    [noteId, revisions],
  );

  const jumpToHeading = (id: string) => {
    document.getElementById(`md-h-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <aside className="w-full lg:w-72 shrink-0 border-t lg:border-t-0 lg:border-l border-[var(--border-subtle)] bg-[var(--surface-1)] flex flex-col">
      <div className="flex border-b border-[var(--border-subtle)] text-[11px]">
        <button type="button" onClick={() => setTab('outline')} className={`flex-1 py-2 inline-flex items-center justify-center gap-1 ${tab === 'outline' ? 'border-b-2 border-[var(--accent)] text-[var(--accent)] font-medium' : 'text-[var(--ink-muted)]'}`}>
          <ListTree className="w-3.5 h-3.5" />
          <span>Outline</span>
        </button>
        {showBacklinks && (
          <button type="button" onClick={() => setTab('backlinks')} className={`flex-1 py-2 inline-flex items-center justify-center gap-1 ${tab === 'backlinks' ? 'border-b-2 border-[var(--accent)] text-[var(--accent)] font-medium' : 'text-[var(--ink-muted)]'}`}>
            <Link2 className="w-3.5 h-3.5" />
            <span>Links</span>
          </button>
        )}
        {showHistory && (
          <button type="button" onClick={() => setTab('history')} className={`flex-1 py-2 inline-flex items-center justify-center gap-1 ${tab === 'history' ? 'border-b-2 border-[var(--accent)] text-[var(--accent)] font-medium' : 'text-[var(--ink-muted)]'}`}>
            <History className="w-3.5 h-3.5" />
            <span>Revs</span>
          </button>
        )}
        {showGraph && (
          <button type="button" onClick={() => setTab('graph')} className={`flex-1 py-2 inline-flex items-center justify-center gap-1 ${tab === 'graph' ? 'border-b-2 border-[var(--accent)] text-[var(--accent)] font-medium' : 'text-[var(--ink-muted)]'}`}>
            <Network className="w-3.5 h-3.5" />
            <span>Graph</span>
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
        {tab === 'outline' && (
          outline.length === 0 ? (
            <p className="text-[var(--ink-muted)]">Add #, ##, or ### headings to build a live outline.</p>
          ) : (
            <div className="space-y-1">
              {outline.map((h, i) => (
                <button
                  key={`${h.id}_${i}`}
                  type="button"
                  onClick={() => jumpToHeading(h.id)}
                  style={{ paddingLeft: `${(h.level - 1) * 12 + 4}px` }}
                  className="w-full text-left truncate rounded py-1 hover:bg-[var(--surface-2)] text-[var(--ink-secondary)]"
                >
                  {h.text}
                </button>
              ))}
            </div>
          )
        )}

        {tab === 'backlinks' && (
          <div className="space-y-3">
            <div>
              <p className="font-semibold text-[var(--ink-secondary)] mb-1">Backlinks ({backlinks.length})</p>
              {backlinks.length === 0 ? (
                <p className="text-[var(--ink-muted)]">No notes reference this note yet.</p>
              ) : backlinks.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => b.sourceType === 'note' ? onOpenNote(b.sourceId as `not_${string}`) : onJumpToEntity(b.sourceType, b.sourceId)}
                  className="w-full text-left truncate rounded px-2 py-1 hover:bg-[var(--surface-2)] text-[var(--accent)]"
                >
                  {b.label}
                </button>
              ))}
            </div>
            <div>
              <p className="font-semibold text-[var(--ink-secondary)] mb-1">Outgoing ({outgoing.length})</p>
              {outgoing.length === 0 ? (
                <p className="text-[var(--ink-muted)]">Type [[Title]] to link out.</p>
              ) : outgoing.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => o.targetType === 'note' ? onOpenNote(o.targetId as `not_${string}`) : onJumpToEntity(o.targetType, o.targetId)}
                  className="w-full text-left truncate rounded px-2 py-1 hover:bg-[var(--surface-2)] flex items-center justify-between gap-2"
                >
                  <span className="truncate">{o.label}</span>
                  <span className="text-[10px] text-[var(--ink-muted)] capitalize shrink-0">{o.targetType}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === 'history' && (
          noteRevs.length === 0 ? (
            <p className="text-[var(--ink-muted)]">Snapshots appear automatically every 5 minutes or 120+ chars changed (last 10 kept).</p>
          ) : (
            <div className="space-y-2">
              {noteRevs.map((rev) => (
                <div key={rev.id} className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--canvas)] p-2 space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                      {new Date(rev.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <button
                      type="button"
                      onClick={() => void restoreRevision(rev.id)}
                      className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--accent)] hover:underline"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Restore</span>
                    </button>
                  </div>
                  <p className="truncate font-medium">{rev.titleSnapshot}</p>
                  <p className="text-[10px] text-[var(--ink-muted)]">{rev.contentMdSnapshot.length} chars</p>
                </div>
              ))}
            </div>
          )
        )}

        {tab === 'graph' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--ink-secondary)]">Local Graph</span>
              <div className="inline-flex rounded border border-[var(--border-subtle)] text-[10px]">
                <button type="button" onClick={() => setHops(1)} className={`px-2 py-0.5 ${hops === 1 ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : ''}`}>1-hop</button>
                <button type="button" onClick={() => setHops(2)} className={`px-2 py-0.5 ${hops === 2 ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : ''}`}>2-hop</button>
              </div>
            </div>
            <KnowledgeGraphCanvas centerEntityId={noteId} hops={hops} height={240} compact onJumpToEntity={onJumpToEntity} />
          </div>
        )}
      </div>
    </aside>
  );
}
