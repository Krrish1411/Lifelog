import { Fragment, type ReactNode } from 'react';
import { AlertTriangle, CheckSquare, Flame, Info, Lightbulb, Square } from 'lucide-react';
import { parseMarkdownAst, type CalloutKind, type MdInlineNode } from '../../../core/notes/safeMarkdown';
import { useNoteStore } from '../../../stores/useNoteStore';
import { useTaskStore } from '../../../stores/useTaskStore';
import { useHabitStore } from '../../../stores/useHabitStore';
import { useFeatureFlag } from '../../../stores/useSettingsStore';
import { useUiStore } from '../../../stores/useUiStore';
import { toLocalDateKey } from '../../../core/utils/dateKeys';

interface SafeMarkdownRendererProps {
  contentMd: string;
  onToggleChecklistLine?: (lineIndex: number, nextChecked: boolean) => void;
  onWikiClick?: (target: string) => void;
}

const CALLOUT_STYLES: Record<CalloutKind, { border: string; icon: ReactNode; label: string }> = {
  tip: { border: 'border-l-[var(--status-success)] bg-[var(--surface-2)]', icon: <Lightbulb className="w-3.5 h-3.5 text-[var(--status-success)]" />, label: 'Tip' },
  warning: { border: 'border-l-[var(--status-warning)] bg-[var(--surface-2)]', icon: <AlertTriangle className="w-3.5 h-3.5 text-[var(--status-warning)]" />, label: 'Warning' },
  info: { border: 'border-l-[var(--accent)] bg-[var(--surface-2)]', icon: <Info className="w-3.5 h-3.5 text-[var(--accent)]" />, label: 'Info' },
  note: { border: 'border-l-[var(--ink-muted)] bg-[var(--surface-2)]', icon: <Info className="w-3.5 h-3.5 text-[var(--ink-secondary)]" />, label: 'Note' },
};

export function SafeMarkdownRenderer({ contentMd, onToggleChecklistLine, onWikiClick }: SafeMarkdownRendererProps) {
  const mediaById = useNoteStore((s) => s.mediaById);
  const tasks = useTaskStore((s) => s.tasks);
  const toggleTaskDone = useTaskStore((s) => s.toggleTaskDone);
  const habits = useHabitStore((s) => s.habits);
  const habitLogs = useHabitStore((s) => s.logs);
  const toggleBinaryHabit = useHabitStore((s) => s.toggleBinaryHabit);
  const setActiveRoute = useUiStore((s) => s.setActiveRoute);
  const latexEnabled = useFeatureFlag('notes.latexMath');
  const wikiEnabled = useFeatureFlag('notes.wikiLinksAndBacklinks');
  const todayKey = toLocalDateKey();

  const renderInline = (nodes: MdInlineNode[], keyPrefix: string): ReactNode[] =>
    nodes.map((node, idx) => {
      const k = `${keyPrefix}_${idx}`;
      switch (node.type) {
        case 'text':
          return <Fragment key={k}>{node.value}</Fragment>;
        case 'bold':
          return <strong key={k} className="font-semibold">{renderInline(node.children, k)}</strong>;
        case 'italic':
          return <em key={k} className="italic">{renderInline(node.children, k)}</em>;
        case 'strike':
          return <del key={k} className="line-through text-[var(--ink-muted)]">{renderInline(node.children, k)}</del>;
        case 'code':
          return <code key={k} className="rounded bg-[var(--surface-2)] px-1 py-0.5 font-mono text-[0.85em]">{node.value}</code>;
        case 'math':
          return latexEnabled ? (
            <span key={k} className="inline-block rounded bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[0.88em] italic text-[var(--accent)]">
              {node.value}
            </span>
          ) : (
            <Fragment key={k}>${node.value}$</Fragment>
          );
        case 'link':
          return (
            <a key={k} href={node.url} target={node.url.startsWith('#') ? undefined : '_blank'} rel={node.url.startsWith('#') ? undefined : 'noopener noreferrer'} className="text-[var(--accent)] underline hover:opacity-80">
              {node.text}
            </a>
          );
        case 'image': {
          if (node.src.startsWith('med_')) {
            const media = mediaById[node.src];
            if (!media) {
              return <span key={k} className="inline-block rounded border border-dashed border-[var(--border-subtle)] px-2 py-1 text-xs text-[var(--ink-muted)]">[Image: {node.alt || node.src}]</span>;
            }
            const dataUrl = `data:${media.mimeType};base64,${media.dataB64}`;
            return (
              <img key={k} src={dataUrl} alt={node.alt || media.fileName} className="my-2 max-w-full rounded-[var(--radius-card)] border border-[var(--border-subtle)]" />
            );
          }
          return <img key={k} src={node.src} alt={node.alt} className="my-2 max-w-full rounded-[var(--radius-card)] border border-[var(--border-subtle)]" />;
        }
        case 'wiki':
          if (!wikiEnabled) return <Fragment key={k}>[[{node.alias ?? node.target}]]</Fragment>;
          return (
            <button
              key={k}
              type="button"
              onClick={() => onWikiClick?.(node.target)}
              className="inline-flex items-center rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[0.88em] font-medium text-[var(--accent)] hover:underline"
            >
              {node.alias ?? node.target}
            </button>
          );
        case 'entity': {
          if (node.entityType === 'task') {
            const task = tasks.find((t) => t.id === node.entityId && t.deletedAt === null);
            const done = task?.status === 'done';
            return (
              <span key={k} className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--surface-2)] px-1.5 py-0.5 text-xs align-middle">
                <button type="button" aria-label="Toggle linked task" onClick={() => task && void toggleTaskDone(task.id)} className="text-[var(--accent)]">
                  {done ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                </button>
                <button type="button" onClick={() => setActiveRoute('tasks')} className={`hover:underline ${done ? 'line-through text-[var(--ink-muted)]' : ''}`}>
                  {task?.title ?? node.entityId}
                </button>
              </span>
            );
          }
          const habit = habits.find((h) => h.id === node.entityId && h.deletedAt === null);
          const doneToday = habitLogs.some((l) => l.habitId === node.entityId && l.dateKey === todayKey && l.deletedAt === null && l.status === 'completed');
          return (
            <span key={k} className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--surface-2)] px-1.5 py-0.5 text-xs align-middle">
              <button type="button" aria-label="Toggle linked habit" onClick={() => habit && habit.archetype === 'binary' ? void toggleBinaryHabit(habit.id, todayKey) : setActiveRoute('habits')} className={doneToday ? 'text-[var(--status-success)]' : 'text-[var(--ink-muted)]'}>
                <Flame className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => setActiveRoute('habits')} className="hover:underline">
                {habit?.name ?? node.entityId}
              </button>
            </span>
          );
        }
      }
    });

  const blocks = parseMarkdownAst(contentMd);
  if (blocks.length === 0) {
    return <p className="text-sm text-[var(--ink-muted)] italic">Start writing... Type / for commands or [[ to link notes.</p>;
  }

  return (
    <div className="space-y-3 text-sm leading-relaxed text-[var(--ink-primary)] break-words">
      {blocks.map((block, i) => {
        const key = `blk_${i}`;
        switch (block.type) {
          case 'heading': {
            const cls =
              block.level === 1 ? 'text-2xl font-bold pt-2' :
              block.level === 2 ? 'text-xl font-semibold pt-2' :
              block.level === 3 ? 'text-base font-semibold pt-1' :
              'text-sm font-semibold';
            const Tag = `h${block.level}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
            return <Tag key={key} id={`md-h-${block.id}`} className={cls}>{renderInline(block.children, key)}</Tag>;
          }
          case 'paragraph':
            return <p key={key} className="whitespace-pre-wrap">{renderInline(block.children, key)}</p>;
          case 'code_block':
            return (
              <pre key={key} className="overflow-x-auto rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3 font-mono text-xs">
                <code>{block.code}</code>
              </pre>
            );
          case 'math_block':
            return (
              <div key={key} className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-4 py-3 text-center font-mono text-sm italic text-[var(--accent)]">
                {latexEnabled ? block.value : `$$\n${block.value}\n$$`}
              </div>
            );
          case 'callout': {
            const style = CALLOUT_STYLES[block.kind];
            return (
              <div key={key} className={`rounded-r-[var(--radius-input)] border border-[var(--border-subtle)] border-l-4 p-3 space-y-1 ${style.border}`}>
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  {style.icon}
                  <span>{block.title || style.label}</span>
                </div>
                {block.lines.map((line, li) => (
                  <p key={`${key}_l_${li}`} className="text-xs text-[var(--ink-secondary)]">{renderInline(line, `${key}_l_${li}`)}</p>
                ))}
              </div>
            );
          }
          case 'blockquote':
            return (
              <blockquote key={key} className="border-l-2 border-[var(--border-subtle)] pl-3 text-[var(--ink-secondary)] italic space-y-1">
                {block.lines.map((line, li) => (
                  <p key={`${key}_q_${li}`}>{renderInline(line, `${key}_q_${li}`)}</p>
                ))}
              </blockquote>
            );
          case 'checklist':
            return (
              <ul key={key} className="space-y-1.5">
                {block.items.map((item) => (
                  <li key={item.lineIndex} className="flex items-start gap-2">
                    <button
                      type="button"
                      aria-label="Toggle checklist item"
                      onClick={() => onToggleChecklistLine?.(item.lineIndex, !item.checked)}
                      className="mt-0.5 text-[var(--accent)] shrink-0"
                    >
                      {item.checked ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4 text-[var(--ink-muted)]" />}
                    </button>
                    <span className={item.checked ? 'line-through text-[var(--ink-muted)]' : ''}>
                      {renderInline(item.children, `${key}_c_${item.lineIndex}`)}
                    </span>
                  </li>
                ))}
              </ul>
            );
          case 'list': {
            const ListTag = block.ordered ? 'ol' : 'ul';
            return (
              <ListTag key={key} className={`${block.ordered ? 'list-decimal' : 'list-disc'} pl-5 space-y-1`}>
                {block.items.map((item, li) => (
                  <li key={`${key}_li_${li}`}>{renderInline(item, `${key}_li_${li}`)}</li>
                ))}
              </ListTag>
            );
          }
          case 'table':
            return (
              <div key={key} className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-[var(--surface-2)]">
                      {block.headers.map((h, hi) => (
                        <th key={`${key}_h_${hi}`} className="border border-[var(--border-subtle)] px-2.5 py-1.5 text-left font-semibold">
                          {renderInline(h, `${key}_h_${hi}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, ri) => (
                      <tr key={`${key}_r_${ri}`}>
                        {row.map((cell, ci) => (
                          <td key={`${key}_c_${ri}_${ci}`} className="border border-[var(--border-subtle)] px-2.5 py-1.5">
                            {renderInline(cell, `${key}_c_${ri}_${ci}`)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case 'hr':
            return <hr key={key} className="border-[var(--border-subtle)] my-3" />;
        }
      })}
    </div>
  );
}
