import { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type { NoteTemplate } from '../../../core/db/types';
import { useNoteStore } from '../../../stores/useNoteStore';

interface TemplateManagerModalProps {
  open: boolean;
  onClose: () => void;
  onInsertTemplate?: (tpl: NoteTemplate) => void;
}

export function TemplateManagerModal({ open, onClose, onInsertTemplate }: TemplateManagerModalProps) {
  const templates = useNoteStore((s) => s.templates);
  const saveTemplate = useNoteStore((s) => s.saveTemplate);
  const deleteTemplate = useNoteStore((s) => s.deleteTemplate);

  const [editingId, setEditingId] = useState<`tpl_${string}` | undefined>(undefined);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [contentMd, setContentMd] = useState('');

  if (!open) return null;

  const startNew = () => {
    setEditingId(undefined);
    setName('');
    setDescription('');
    setContentMd('# {{date}} ({{day}})\n\n## Highlights\n- \n\n## Completed\n{{completed_tasks}}\n');
  };

  const selectTpl = (tpl: NoteTemplate) => {
    setEditingId(tpl.id);
    setName(tpl.name);
    setDescription(tpl.description ?? '');
    setContentMd(tpl.contentMd);
  };

  const handleSave = async () => {
    if (!name.trim()) return;
    await saveTemplate(name, contentMd, description, editingId);
    if (!editingId) startNew();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[96%] flex flex-col rounded-[var(--radius-modal)] border border-[var(--border-subtle)] bg-[var(--surface-1)] shadow-[var(--shadow-modal)] animate-modal-enter overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold">Note Templates</h2>
            <p className="text-[11px] text-[var(--ink-muted)]">Supports {'{{date}}'}, {'{{day}}'}, {'{{completed_tasks}}'}, {'{{completed_habits}}'}, {'{{focus_summary}}'}.</p>
          </div>
          <button type="button" aria-label="Close templates" onClick={onClose} className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] flex-1 min-h-0 overflow-y-auto">
          <div className="border-b md:border-b-0 md:border-r border-[var(--border-subtle)] p-3 space-y-1.5">
            <button
              type="button"
              onClick={startNew}
              className="w-full inline-flex items-center justify-center gap-1 rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-2.5 py-1.5 text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Template</span>
            </button>
            {templates.filter((t) => t.deletedAt === null).map((tpl) => (
              <div key={tpl.id} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => selectTpl(tpl)}
                  className={`flex-1 min-w-0 text-left truncate rounded-[var(--radius-input)] px-2 py-1.5 text-xs ${
                    editingId === tpl.id ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium' : 'hover:bg-[var(--surface-2)]'
                  }`}
                >
                  {tpl.name}
                </button>
                <button type="button" aria-label="Delete template" onClick={() => void deleteTemplate(tpl.id)} className="p-1 text-[var(--ink-muted)] hover:text-[var(--status-danger)]">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="p-4 space-y-3 text-xs">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Template name..."
              className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 font-medium outline-none focus:border-[var(--accent)]"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional short description..."
              className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-1.5 outline-none focus:border-[var(--accent)]"
            />
            <textarea
              rows={9}
              value={contentMd}
              onChange={(e) => setContentMd(e.target.value)}
              placeholder="Markdown template body..."
              className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 font-mono text-xs outline-none focus:border-[var(--accent)]"
            />
            <div className="flex flex-wrap items-center justify-end gap-2">
              {onInsertTemplate && editingId && (
                <button
                  type="button"
                  onClick={() => {
                    const tpl = templates.find((t) => t.id === editingId);
                    if (tpl) onInsertTemplate(tpl);
                    onClose();
                  }}
                  className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-3 py-1.5 font-medium hover:bg-[var(--surface-2)]"
                >
                  Insert Into Note
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={!name.trim()}
                className="rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-3 py-1.5 font-medium disabled:opacity-50"
              >
                Save Template
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
