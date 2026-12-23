import { useState, type FormEvent } from 'react';
import { Folder, FolderPlus, Plus, Trash2 } from 'lucide-react';
import type { Project } from '../../../core/db/types';
import { useTaskStore } from '../../../stores/useTaskStore';

interface ProjectTreeSidebarProps {
  selectedProjectId: `prj_${string}` | null;
  onSelectProject: (projectId: `prj_${string}` | null) => void;
  onRequestDeleteProject: (project: Project) => void;
}

export function ProjectTreeSidebar({
  selectedProjectId,
  onSelectProject,
  onRequestDeleteProject,
}: ProjectTreeSidebarProps) {
  const areas = useTaskStore((s) => s.areas);
  const projects = useTaskStore((s) => s.projects);
  const sections = useTaskStore((s) => s.sections);
  const tasks = useTaskStore((s) => s.tasks);
  const addArea = useTaskStore((s) => s.addArea);
  const addProject = useTaskStore((s) => s.addProject);
  const addSection = useTaskStore((s) => s.addSection);

  const [newProjectName, setNewProjectName] = useState('');
  const [newAreaName, setNewAreaName] = useState('');
  const [newSectionName, setNewSectionName] = useState('');
  const [activeAreaId, setActiveAreaId] = useState<`area_${string}` | null>(null);

  const handleAddProject = async (e: FormEvent) => {
    e.preventDefault();
    if (!newProjectName.trim()) return;
    const p = await addProject(newProjectName.trim(), activeAreaId);
    setNewProjectName('');
    onSelectProject(p.id);
  };

  const handleAddArea = async (e: FormEvent) => {
    e.preventDefault();
    if (!newAreaName.trim()) return;
    const a = await addArea(newAreaName.trim());
    setNewAreaName('');
    setActiveAreaId(a.id);
  };

  const handleAddSection = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId || !newSectionName.trim()) return;
    await addSection(selectedProjectId, newSectionName.trim());
    setNewSectionName('');
  };

  const countFor = (projectId: `prj_${string}`) =>
    tasks.filter((t) => t.deletedAt === null && t.projectId === projectId && t.status !== 'done' && t.status !== 'cancelled').length;

  return (
    <aside className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-3.5 space-y-4">
      <div className="space-y-2">
        <div className="text-xs font-semibold text-[var(--ink-secondary)] flex items-center gap-1.5">
          <Folder className="w-3.5 h-3.5" />
          <span>Areas &amp; Projects</span>
        </div>

        <form onSubmit={(e) => void handleAddArea(e)} className="flex gap-1.5">
          <input
            type="text"
            value={newAreaName}
            onChange={(e) => setNewAreaName(e.target.value)}
            placeholder="New area..."
            className="flex-1 min-w-0 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
          />
          <button type="submit" aria-label="Add area" className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-[var(--radius-input)] border border-[var(--border-subtle)] hover:bg-[var(--surface-2)]">
            <Plus className="w-3.5 h-3.5" />
          </button>
        </form>

        <form onSubmit={(e) => void handleAddProject(e)} className="flex gap-1.5">
          <input
            type="text"
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            placeholder="New project..."
            className="flex-1 min-w-0 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
          />
          <button type="submit" aria-label="Add project" className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)]">
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>

      <div className="space-y-1">
        {areas.map((area) => (
          <div key={area.id} className="space-y-1">
            <button
              type="button"
              onClick={() => setActiveAreaId((cur) => (cur === area.id ? null : area.id))}
              className={`w-full text-left px-2 py-1 text-[11px] font-semibold uppercase tracking-wide rounded ${activeAreaId === area.id ? 'text-[var(--accent)]' : 'text-[var(--ink-muted)]'}`}
            >
              {area.name}
            </button>
            {projects.filter((p) => p.areaId === area.id).map((proj) => (
              <div key={proj.id} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onSelectProject(proj.id)}
                  className={`flex-1 min-w-0 flex items-center justify-between rounded-[var(--radius-input)] px-2.5 py-2 text-xs font-medium ${selectedProjectId === proj.id ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--ink-primary)] hover:bg-[var(--surface-2)]'}`}
                >
                  <span className="truncate">{proj.name}</span>
                  <span className="tabular-nums text-[11px] opacity-75">{countFor(proj.id)}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Delete project ${proj.name}`}
                  onClick={() => onRequestDeleteProject(proj)}
                  className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-[var(--radius-input)] text-[var(--ink-muted)] hover:text-[var(--status-danger)]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        ))}

        {projects.filter((p) => p.areaId === null).map((proj) => (
          <div key={proj.id} className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onSelectProject(proj.id)}
              className={`flex-1 min-w-0 flex items-center justify-between rounded-[var(--radius-input)] px-2.5 py-2 text-xs font-medium ${selectedProjectId === proj.id ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--ink-primary)] hover:bg-[var(--surface-2)]'}`}
            >
              <span className="truncate">{proj.name}</span>
              <span className="tabular-nums text-[11px] opacity-75">{countFor(proj.id)}</span>
            </button>
            <button
              type="button"
              aria-label={`Delete project ${proj.name}`}
              onClick={() => onRequestDeleteProject(proj)}
              className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-[var(--radius-input)] text-[var(--ink-muted)] hover:text-[var(--status-danger)]"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      {selectedProjectId && (
        <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
          <div className="text-[11px] font-semibold text-[var(--ink-muted)]">
            Sections ({sections.filter((s) => s.projectId === selectedProjectId).length})
          </div>
          <form onSubmit={(e) => void handleAddSection(e)} className="flex gap-1.5">
            <input
              type="text"
              value={newSectionName}
              onChange={(e) => setNewSectionName(e.target.value)}
              placeholder="Add section..."
              className="flex-1 min-w-0 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
            />
            <button type="submit" aria-label="Add section" className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-[var(--radius-input)] border border-[var(--border-subtle)]">
              <Plus className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </aside>
  );
}
