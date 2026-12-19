import React from "react";
import {
  Calendar,
  CalendarClock,
  CheckCircle2,
  FolderPlus,
  Inbox,
  Layers,
  Plus,
  Repeat,
  Tag,
  type LucideIcon,
} from "lucide-react";
import type { Priority, Project } from "../../types";
import { LIFE_LOG_PROJECT_ID } from "../../types";
import { cn } from "../ui";

export type TaskSmartTab = "today" | "upcoming" | "inbox" | "all" | "routines" | "done";

interface TasksSidebarProps {
  tab: TaskSmartTab;
  onSelectTab: (tab: TaskSmartTab) => void;
  projectFilter: string | null;
  onSelectProject: (id: string | null) => void;
  priorityFilter: Priority | "all";
  onSelectPriority: (p: Priority | "all") => void;
  tagFilter: string | null;
  onSelectTag: (tag: string | null) => void;
  counts: Record<TaskSmartTab, number>;
  projects: Project[];
  projectCounts: Record<string, number>;
  tags: string[];
  tagColors?: Record<string, string>;
  onAddTask: () => void;
  onNewProject: () => void;
}

const SMART_ITEMS: {
  id: TaskSmartTab;
  label: string;
  icon: LucideIcon;
}[] = [
  { id: "today", label: "Today", icon: Calendar },
  { id: "upcoming", label: "Upcoming", icon: CalendarClock },
  { id: "inbox", label: "Inbox", icon: Inbox },
  { id: "all", label: "All Open", icon: Layers },
  { id: "routines", label: "Routines", icon: Repeat },
  { id: "done", label: "Completed", icon: CheckCircle2 },
];

const PRIORITY_BUTTONS: { id: Priority | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "urgent", label: "P1" },
  { id: "high", label: "P2" },
  { id: "medium", label: "P3" },
  { id: "low", label: "P4" },
];

export function TasksSidebar({
  tab,
  onSelectTab,
  projectFilter,
  onSelectProject,
  priorityFilter,
  onSelectPriority,
  tagFilter,
  onSelectTag,
  counts,
  projects,
  projectCounts,
  tags,
  tagColors,
  onAddTask,
  onNewProject,
}: TasksSidebarProps) {
  const listedProjects = projects.filter((p) => p.id !== LIFE_LOG_PROJECT_ID);

  return (
    <div className="flex flex-col gap-4 min-w-0 select-none" data-testid="tasks-sidebar">
      <button
        type="button"
        onClick={onAddTask}
        className="flex w-full items-center justify-center gap-1.5 rounded-[10px] bg-[var(--accent)] px-3 py-2 text-[12.5px] font-semibold text-[var(--on-accent)] hover:opacity-95 transition-opacity cursor-pointer"
      >
        <Plus size={14} strokeWidth={2.4} />
        <span>Add Task</span>
      </button>

      <div>
        <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--mut)]">
          Views
        </div>
        <div className="flex flex-col gap-0.5">
          {SMART_ITEMS.map(({ id, label, icon: Icon }) => {
            const active =
              id === "routines"
                ? projectFilter === LIFE_LOG_PROJECT_ID
                : tab === id && !projectFilter && !tagFilter;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onSelectTag(null);
                  if (id !== "routines") onSelectProject(null);
                  onSelectTab(id);
                }}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-[9px] px-2.5 py-1.5 text-[12.5px] font-medium transition-colors cursor-pointer",
                  active
                    ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                    : "text-[var(--text)]/85 hover:bg-[var(--panel2)] hover:text-[var(--text)]"
                )}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Icon size={14} className="shrink-0" />
                  <span className="truncate">{label}</span>
                </span>
                <span className="font-mono text-[11px] tabular-nums text-[var(--mut)]">
                  {counts[id] ?? 0}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between px-2 pb-1">
          <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--mut)]">
            Projects
          </span>
          <button
            type="button"
            onClick={onNewProject}
            title="New Project"
            aria-label="New Project"
            className="rounded p-0.5 text-[var(--mut)] hover:text-[var(--accent)] cursor-pointer"
          >
            <FolderPlus size={13} />
          </button>
        </div>
        <div className="flex flex-col gap-0.5">
          {listedProjects.map((p) => {
            const active = projectFilter === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectProject(active ? null : p.id)}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-[9px] px-2.5 py-1.5 text-[12.5px] font-medium transition-colors cursor-pointer",
                  active
                    ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                    : "text-[var(--text)]/85 hover:bg-[var(--panel2)] hover:text-[var(--text)]"
                )}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ background: p.color || "var(--accent)" }}
                  />
                  <span className="truncate">{p.name}</span>
                </span>
                <span className="font-mono text-[11px] tabular-nums text-[var(--mut)]">
                  {projectCounts[p.id] ?? 0}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--mut)]">
          Priority
        </div>
        <div className="grid grid-cols-5 gap-1 px-1">
          {PRIORITY_BUTTONS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectPriority(p.id)}
              className={cn(
                "rounded-[7px] py-1 text-[11px] font-semibold border transition-colors cursor-pointer",
                priorityFilter === p.id
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "border-[var(--line)] bg-[var(--panel2)] text-[var(--mut)] hover:text-[var(--text)]"
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {tags.length > 0 && (
        <div>
          <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--mut)]">
            Tags
          </div>
          <div className="flex flex-wrap gap-1 px-1">
            {tags.slice(0, 12).map((tag) => {
              const active = tagFilter === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onSelectTag(active ? null : tag)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer",
                    active
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "border-[var(--line)] bg-[var(--panel2)] text-[var(--mut)] hover:text-[var(--text)]"
                  )}
                >
                  <Tag
                    size={10}
                    style={!active && tagColors?.[tag] ? { color: tagColors[tag] } : undefined}
                  />
                  #{tag}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
