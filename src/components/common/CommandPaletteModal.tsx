import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckSquare, FileText, Flame, Folder, Hash, Plus, Search, X } from 'lucide-react';
import { buildSearchResults } from '../../core/search/searchIndex';
import { parseQuickCapture } from '../../core/search/nlpQuickCapture';
import { isFeatureEnabled } from '../../core/config/featureFlags';
import { useHabitStore } from '../../stores/useHabitStore';
import { useNoteStore } from '../../stores/useNoteStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useTaskStore } from '../../stores/useTaskStore';
import { useUiStore, type OsModuleRoute } from '../../stores/useUiStore';
import { NAV_ITEMS } from '../../ui/shells/navItems';

interface PaletteAction {
  key: string;
  label: string;
  subtitle?: string;
  kind: 'quick_add' | 'nav' | 'task' | 'project' | 'tag' | 'habit' | 'note';
  route?: OsModuleRoute;
  entityId?: string;
}

export function CommandPaletteModal() {
  const open = useUiStore((s) => s.commandPaletteOpen);
  const setOpen = useUiStore((s) => s.setCommandPaletteOpen);
  const setActiveRoute = useUiStore((s) => s.setActiveRoute);
  const featureFlags = useSettingsStore((s) => s.settings.featureFlags);
  const tasks = useTaskStore((s) => s.tasks);
  const projects = useTaskStore((s) => s.projects);
  const tags = useTaskStore((s) => s.tags);
  const habits = useHabitStore((s) => s.habits);
  const notes = useNoteStore((s) => s.notes);
  const openNote = useNoteStore((s) => s.openNote);
  const addTask = useTaskStore((s) => s.addTask);
  const ensureTag = useTaskStore((s) => s.ensureTag);
  const addProject = useTaskStore((s) => s.addProject);

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!useUiStore.getState().commandPaletteOpen);
      } else if (e.key === 'Escape' && useUiStore.getState().commandPaletteOpen) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setOpen]);

  const items = useMemo<PaletteAction[]>(() => {
    const list: PaletteAction[] = [];
    const trimmed = query.trim();
    if (trimmed) {
      list.push({ key: 'quick_add', label: `Add task: "${trimmed}"`, subtitle: 'NLP Quick Capture', kind: 'quick_add' });
    }
    const qLower = trimmed.toLowerCase();
    for (const nav of NAV_ITEMS) {
      if (nav.flag && !isFeatureEnabled(featureFlags, nav.flag)) continue;
      if (!qLower || nav.label.toLowerCase().includes(qLower)) {
        list.push({ key: `nav_${nav.route}`, label: `Go to ${nav.label}`, subtitle: 'Module', kind: 'nav', route: nav.route });
      }
    }
    const searchableHabits = isFeatureEnabled(featureFlags, 'module.habits') ? habits : [];
    const searchableNotes = isFeatureEnabled(featureFlags, 'module.notes') ? notes : [];
    for (const hit of buildSearchResults(trimmed, tasks, projects, tags, searchableHabits, 14, searchableNotes)) {
      list.push({ key: hit.id, label: hit.title, subtitle: hit.subtitle, kind: hit.kind, entityId: hit.id });
    }
    return list;
  }, [query, tasks, projects, tags, habits, notes, featureFlags]);

  const safeIndex = Math.min(selectedIndex, Math.max(0, items.length - 1));

  const execute = async (action: PaletteAction | undefined) => {
    if (!action) return;
    if (action.kind === 'quick_add' && query.trim()) {
      const parsed = parseQuickCapture(query);
      const tagIds: `tag_${string}`[] = [];
      for (const name of parsed.tagNames) tagIds.push((await ensureTag(name)).id);
      let projectId: `prj_${string}` | null = null;
      if (parsed.projectName) {
        const found = projects.find((p) => p.name.toLowerCase() === parsed.projectName!.toLowerCase());
        projectId = found ? found.id : (await addProject(parsed.projectName)).id;
      }
      await addTask({
        title: parsed.title,
        dueDate: parsed.dueDate,
        scheduledStart: parsed.scheduledStart,
        scheduledEnd: parsed.scheduledEnd,
        estimatedMinutes: parsed.estimatedMinutes,
        priority: parsed.priority ?? 4,
        doToday: parsed.doToday,
        tagIds,
        projectId,
      });
    } else if (action.kind === 'nav' && action.route) {
      setActiveRoute(action.route);
    } else if (action.kind === 'task' || action.kind === 'project' || action.kind === 'tag') {
      setActiveRoute('tasks');
    } else if (action.kind === 'habit') {
      setActiveRoute('habits');
    } else if (action.kind === 'note' && action.entityId) {
      openNote(action.entityId as `not_${string}`);
      setActiveRoute('notes');
    }
    setQuery('');
    setSelectedIndex(0);
    setOpen(false);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-16" onClick={() => setOpen(false)}>
      <div
        className="w-full max-w-lg max-h-[96%] flex flex-col rounded-[var(--radius-modal)] border border-[var(--border-subtle)] glass-chrome overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-3 py-2.5">
          <Search className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((i) => Math.min(items.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                void execute(items[safeIndex]);
              }
            }}
            placeholder="Search tasks, jump to OS, or type a new task..."
            className="flex-1 min-w-0 bg-transparent text-sm outline-none text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
          />
          <button type="button" aria-label="Close command palette" onClick={() => setOpen(false)} className="p-1 text-[var(--ink-muted)]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-72 overflow-y-auto p-1.5">
          {items.map((item, idx) => (
            <button
              key={item.key}
              type="button"
              onClick={() => void execute(item)}
              className={`w-full flex items-center justify-between gap-2 rounded-[var(--radius-input)] px-3 py-2 text-left text-sm ${
                idx === safeIndex ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--ink-primary)] hover:bg-[var(--surface-2)]'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                {item.kind === 'quick_add' && <Plus className="w-4 h-4 shrink-0" />}
                {item.kind === 'nav' && <ArrowRight className="w-4 h-4 shrink-0" />}
                {item.kind === 'task' && <CheckSquare className="w-4 h-4 shrink-0" />}
                {item.kind === 'project' && <Folder className="w-4 h-4 shrink-0" />}
                {item.kind === 'tag' && <Hash className="w-4 h-4 shrink-0" />}
                {item.kind === 'habit' && <Flame className="w-4 h-4 shrink-0" />}
                {item.kind === 'note' && <FileText className="w-4 h-4 shrink-0" />}
                <span className="truncate">{item.label}</span>
              </span>
              {item.subtitle && <span className="text-[11px] text-[var(--ink-muted)] shrink-0">{item.subtitle}</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
