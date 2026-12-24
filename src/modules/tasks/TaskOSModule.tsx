import { useEffect, useState } from 'react';
import { CheckSquare, Folder } from 'lucide-react';
import { useSlidingPill } from '../../components/common/useSlidingPill';
import { QuickCaptureBar } from '../../components/common/QuickCaptureBar';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { selectInboxTasks, selectUpcomingTasks } from '../../core/tasks/taskSelectors';
import { useFeatureFlag } from '../../stores/useSettingsStore';
import { useTaskStore } from '../../stores/useTaskStore';
import { useVaultStore } from '../../stores/useVaultStore';
import { MODULE_TINT_HEX } from '../../ui/accents/moduleTints';
import type { Project } from '../../core/db/types';
import { TodayView } from './components/TodayView';
import { VirtualizedTaskList } from './components/VirtualizedTaskList';
import { ProjectTreeSidebar } from './components/ProjectTreeSidebar';
import { KanbanBoardView } from './components/KanbanBoardView';
import { EisenhowerMatrixView } from './components/EisenhowerMatrixView';
import { TaskDetailDrawer } from './components/TaskDetailDrawer';
import { DeleteProjectModal } from './components/DeleteProjectModal';

type TaskViewTab = 'inbox' | 'today' | 'upcoming' | 'projects' | 'kanban' | 'matrix';

export function TaskOSModule() {
  const [view, setView] = useState<TaskViewTab>('today');
  const [selectedProjectId, setSelectedProjectId] = useState<`prj_${string}` | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<`tsk_${string}` | null>(null);
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);

  const dek = useVaultStore((s) => s.dek);
  const hydrated = useTaskStore((s) => s.hydrated);
  const hydrate = useTaskStore((s) => s.hydrate);
  const tasks = useTaskStore((s) => s.tasks);
  const projects = useTaskStore((s) => s.projects);
  const sections = useTaskStore((s) => s.sections);
  const deleteProject = useTaskStore((s) => s.deleteProject);
  const showProViews = useFeatureFlag('tasks.eisenhowerAndKanban');

  useEffect(() => {
    if (dek && !hydrated) {
      void hydrate(dek);
    }
  }, [dek, hydrated, hydrate]);

  const tabs: { id: TaskViewTab; label: string }[] = [
    { id: 'inbox', label: 'Inbox' },
    { id: 'today', label: 'Today' },
    { id: 'upcoming', label: 'Upcoming' },
    { id: 'projects', label: 'Projects' },
    ...(showProViews
      ? [
          { id: 'kanban' as const, label: 'Kanban' },
          { id: 'matrix' as const, label: 'Matrix' },
        ]
      : []),
  ];

  const activeTab = tabs.some((t) => t.id === view) ? view : 'today';
  const { containerRef, registerItem, pillStyle } = useSlidingPill(activeTab);

  const selectedProject = selectedProjectId ? projects.find((p) => p.id === selectedProjectId) ?? null : null;
  const projectTasks = selectedProject
    ? tasks.filter((t) => t.deletedAt === null && t.parentId === null && t.projectId === selectedProject.id)
    : [];
  const projectSections = selectedProject
    ? sections.filter((s) => s.projectId === selectedProject.id)
    : [];

  return (
    <div className="space-y-5 max-w-6xl">
      <PageHeader
        title="Task OS"
        subtitle="Inbox, daily execution, upcoming schedule, projects & Kanban."
        icon={<CheckSquare className="w-5 h-5" />}
        tintHex={MODULE_TINT_HEX.tasks}
        actions={
          <div
            ref={containerRef}
            className="relative flex flex-wrap gap-1 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-1"
          >
            <span
              aria-hidden="true"
              className="absolute top-0 left-0 rounded-[var(--radius-pill)] bg-[var(--accent)] pointer-events-none"
              style={pillStyle}
            />
            {tabs.map((tab) => (
              <button
                key={tab.id}
                ref={registerItem(tab.id)}
                type="button"
                onClick={() => setView(tab.id)}
                className={`relative z-10 rounded-[var(--radius-pill)] px-3 py-1.5 text-xs font-medium transition-colors ${
                  activeTab === tab.id ? 'text-[var(--accent-ink)]' : 'text-[var(--ink-secondary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        }
      />

      {activeTab === 'inbox' && (
        <div className="space-y-4">
          <QuickCaptureBar defaultStatus="inbox" placeholder="Capture to Inbox..." />
          <VirtualizedTaskList tasks={selectInboxTasks(tasks)} allTasks={tasks} onSelect={setSelectedTaskId} emptyMessage="Inbox zero. Capture anything with Enter." />
        </div>
      )}

      {activeTab === 'today' && <TodayView tasks={tasks} onSelect={setSelectedTaskId} />}

      {activeTab === 'upcoming' && (
        <div className="space-y-4">
          <QuickCaptureBar placeholder="Schedule upcoming... e.g. Tax filing next mon" />
          <VirtualizedTaskList tasks={selectUpcomingTasks(tasks).filter((t) => t.parentId === null)} allTasks={tasks} onSelect={setSelectedTaskId} emptyMessage="No upcoming scheduled tasks." />
        </div>
      )}

      {activeTab === 'projects' && (
        <div className="grid md:grid-cols-[240px_1fr] gap-4">
          <ProjectTreeSidebar
            selectedProjectId={selectedProjectId}
            onSelectProject={setSelectedProjectId}
            onRequestDeleteProject={setProjectToDelete}
          />
          <div className="space-y-4 min-w-0">
            {selectedProject ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold truncate">{selectedProject.name}</h2>
                  <button
                    type="button"
                    onClick={() => setProjectToDelete(selectedProject)}
                    className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-2.5 py-1 text-xs text-[var(--status-danger)] hover:bg-[var(--surface-2)]"
                  >
                    Delete Project
                  </button>
                </div>
                <QuickCaptureBar defaultProjectId={selectedProject.id} placeholder={`Add task to ${selectedProject.name}...`} />
                {projectSections.map((sec) => (
                  <div key={sec.id} className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">{sec.name}</h3>
                    <VirtualizedTaskList tasks={projectTasks.filter((t) => t.sectionId === sec.id)} allTasks={tasks} onSelect={setSelectedTaskId} emptyMessage="No tasks in this section." />
                  </div>
                ))}
                <VirtualizedTaskList
                  tasks={projectTasks.filter((t) => !t.sectionId)}
                  allTasks={tasks}
                  onSelect={setSelectedTaskId}
                  emptyMessage="No tasks in this project yet."
                />
              </>
            ) : (
              <EmptyState
                icon={<Folder className="w-5 h-5" />}
                title="No project selected"
                description="Select or create a project on the left to organize tasks by milestone or section."
              />
            )}
          </div>
        </div>
      )}

      {activeTab === 'kanban' && showProViews && (
        <KanbanBoardView tasks={tasks} onSelect={setSelectedTaskId} />
      )}

      {activeTab === 'matrix' && showProViews && (
        <EisenhowerMatrixView tasks={tasks} onSelect={setSelectedTaskId} />
      )}

      <TaskDetailDrawer taskId={selectedTaskId} onClose={() => setSelectedTaskId(null)} />

      <DeleteProjectModal
        project={projectToDelete}
        taskCount={projectToDelete ? tasks.filter((t) => t.projectId === projectToDelete.id && t.deletedAt === null).length : 0}
        onCancel={() => setProjectToDelete(null)}
        onConfirm={(id, strategy) => {
          void deleteProject(id, strategy);
          if (selectedProjectId === id) setSelectedProjectId(null);
          setProjectToDelete(null);
        }}
      />
    </div>
  );
}
