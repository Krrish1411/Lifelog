import { useMemo } from 'react';
import {
  AlertTriangle,
  CheckSquare,
  Code2,
  FileText,
  Flame,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Lightbulb,
  Minus,
  Table,
} from 'lucide-react';
import type { Habit, NoteTemplate, Task } from '../../../core/db/types';

export interface SlashCommandItem {
  id: string;
  label: string;
  hint: string;
  insertText?: string;
  action?: 'image' | 'template';
  template?: NoteTemplate;
}

interface SlashCommandMenuProps {
  query: string;
  tasks: Task[];
  habits: Habit[];
  templates: NoteTemplate[];
  showTemplates: boolean;
  onSelect: (item: SlashCommandItem) => void;
  onClose: () => void;
}

export function SlashCommandMenu({ query, tasks, habits, templates, showTemplates, onSelect, onClose }: SlashCommandMenuProps) {
  const items = useMemo<SlashCommandItem[]>(() => {
    const base: SlashCommandItem[] = [
      { id: 'h1', label: 'Heading 1', hint: '# Title', insertText: '# ' },
      { id: 'h2', label: 'Heading 2', hint: '## Section', insertText: '## ' },
      { id: 'h3', label: 'Heading 3', hint: '### Sub', insertText: '### ' },
      { id: 'tip', label: 'Callout Tip', hint: '> [!tip]', insertText: '> [!tip] Tip\n> ' },
      { id: 'warn', label: 'Callout Warning', hint: '> [!warning]', insertText: '> [!warning] Warning\n> ' },
      { id: 'check', label: 'Checklist', hint: '- [ ] item', insertText: '- [ ] ' },
      { id: 'table', label: 'Table', hint: '2-column GFM', insertText: '| Column A | Column B |\n| --- | --- |\n|  |  |\n' },
      { id: 'code', label: 'Code Block', hint: '```', insertText: '```ts\n\n```\n' },
      { id: 'hr', label: 'Divider', hint: '---', insertText: '\n---\n' },
      { id: 'img', label: 'Attach Image', hint: 'Encrypted media', action: 'image' },
    ];
    for (const t of tasks.filter((x) => x.deletedAt === null && x.status !== 'done').slice(0, 6)) {
      base.push({ id: `task_${t.id}`, label: `Link Task: ${t.title}`, hint: 'Live pill', insertText: `/task(${t.id}) ` });
    }
    for (const h of habits.filter((x) => x.deletedAt === null && !x.archived).slice(0, 5)) {
      base.push({ id: `hab_${h.id}`, label: `Link Habit: ${h.name}`, hint: 'Live pill', insertText: `/habit(${h.id}) ` });
    }
    if (showTemplates) {
      for (const tpl of templates.filter((x) => x.deletedAt === null)) {
        base.push({ id: `tpl_${tpl.id}`, label: `Template: ${tpl.name}`, hint: 'Expand', action: 'template', template: tpl });
      }
    }
    const q = query.trim().toLowerCase();
    return q ? base.filter((i) => i.label.toLowerCase().includes(q) || i.hint.toLowerCase().includes(q)) : base;
  }, [query, tasks, habits, templates, showTemplates]);

  const iconFor = (id: string) => {
    if (id === 'h1') return <Heading1 className="w-3.5 h-3.5" />;
    if (id === 'h2') return <Heading2 className="w-3.5 h-3.5" />;
    if (id === 'h3') return <Heading3 className="w-3.5 h-3.5" />;
    if (id === 'tip') return <Lightbulb className="w-3.5 h-3.5 text-[var(--status-success)]" />;
    if (id === 'warn') return <AlertTriangle className="w-3.5 h-3.5 text-[var(--status-warning)]" />;
    if (id === 'check' || id.startsWith('task_')) return <CheckSquare className="w-3.5 h-3.5 text-[var(--accent)]" />;
    if (id === 'table') return <Table className="w-3.5 h-3.5" />;
    if (id === 'code') return <Code2 className="w-3.5 h-3.5" />;
    if (id === 'hr') return <Minus className="w-3.5 h-3.5" />;
    if (id === 'img') return <ImagePlus className="w-3.5 h-3.5" />;
    if (id.startsWith('hab_')) return <Flame className="w-3.5 h-3.5 text-[var(--status-warning)]" />;
    return <FileText className="w-3.5 h-3.5" />;
  };

  if (items.length === 0) return null;

  return (
    <div className="absolute left-3 top-12 z-30 w-64 max-w-[calc(100%-1.5rem)] max-h-64 overflow-y-auto rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] shadow-lg p-1">
      <div className="flex items-center justify-between px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
        <span>Slash Commands</span>
        <button type="button" onClick={onClose} className="hover:text-[var(--ink-primary)]">Esc</button>
      </div>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onSelect(item)}
          className="w-full flex items-center justify-between gap-2 rounded-[var(--radius-input)] px-2 py-1.5 text-left text-xs hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
        >
          <span className="flex items-center gap-2 min-w-0">
            <span className="shrink-0">{iconFor(item.id)}</span>
            <span className="truncate">{item.label}</span>
          </span>
          <span className="text-[10px] text-[var(--ink-muted)] shrink-0">{item.hint}</span>
        </button>
      ))}
    </div>
  );
}
