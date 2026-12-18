import React, { useState, useEffect, useRef, useMemo } from "react";
import type { State, ViewId, Task, Note, Habit, Project, Subtask, UiEngine } from "../types";
import { todayIso } from "../utils/core";
import { useEscapeLayer } from "../utils/motion";
import {
  Search,
  CheckSquare,
  FileText,
  Compass,
  Zap,
  Moon,
  Sun,
  ArrowRight,
  Plus,
  Flame,
  Folder,
  RefreshCw,
  CalendarDays,
  ListChecks,
  LayoutGrid,
} from "lucide-react";
import { announce } from "./LiveAnnouncer";
import { useBodyScrollLock } from "../utils/scrollLock";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  state: State;
  currentView: ViewId;
  onNavigate: (view: ViewId) => void;
  onNewTask: () => void;
  onQuickCapture?: (raw: string) => void;
  onSelectTask?: (task: Task) => void;
  onSelectSubtask?: (task: Task, subtask: Subtask) => void;
  onSelectNote?: (note: Note) => void;
  onToggleHabit?: (habit: Habit) => void;
  onSelectProject?: (project: Project) => void;
  onOpenSync?: () => void;
  onOpenDailyNote?: () => void;
  onToggleTheme?: () => void;
  onSelectEngine?: (engine: UiEngine) => void;
}

interface PaletteItem {
  id: string;
  group: "actions" | "tasks" | "subtasks" | "notes" | "habits" | "projects" | "navigation";
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  run: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  state,
  currentView,
  onNavigate,
  onNewTask,
  onQuickCapture,
  onSelectTask,
  onSelectSubtask,
  onSelectNote,
  onToggleHabit,
  onSelectProject,
  onOpenSync,
  onOpenDailyNote,
  onToggleTheme,
  onSelectEngine,
}) => {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useBodyScrollLock(open);
  useEscapeLayer(open, onClose, 100);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const rawTrimmed = query.trim();
    const today = todayIso();
    const result: PaletteItem[] = [];

    if (rawTrimmed && onQuickCapture) {
      result.push({
        id: "act-quick-capture",
        group: "actions",
        title: `Quick Capture Task: “${rawTrimmed}”`,
        subtitle: "Parse natural date, time, project (+Work), tag (#tag), !priority & save now",
        icon: <Plus className="w-4 h-4 text-[var(--accent)]" />,
        run: () => {
          onClose();
          onQuickCapture(rawTrimmed);
          announce(`Captured task ${rawTrimmed}`);
        },
      });
    }

    // 1. Quick Actions
    const actionList: PaletteItem[] = [
      {
        id: "act-new-task",
        group: "actions",
        title: "Create New Task",
        subtitle: "Add a task with dates, estimates, or calendar blocks",
        icon: <Plus className="w-4 h-4 text-emerald-500" />,
        run: () => {
          onClose();
          onNewTask();
          announce("Opened new task dialog");
        },
      },
      {
        id: "act-focus",
        group: "actions",
        title: "Start Focus Timer",
        subtitle: "Launch Pomodoro, countdown, or flow session",
        icon: <Zap className="w-4 h-4 text-amber-500" />,
        run: () => {
          onClose();
          onNavigate("focus");
          announce("Navigated to Focus");
        },
      },
      {
        id: "act-create-habit",
        group: "actions",
        title: "Create Habit",
        subtitle: "Open Habits view to start a new recurring habit",
        icon: <Flame className="w-4 h-4 text-orange-500" />,
        run: () => {
          onClose();
          onNavigate("habits");
          announce("Navigated to Habits");
        },
      },
    ];

    if (onOpenDailyNote) {
      actionList.push({
        id: "act-daily-note",
        group: "actions",
        title: "Open Today's Daily Note",
        subtitle: "Jump straight into today's encrypted journal page",
        icon: <CalendarDays className="w-4 h-4 text-sky-400" />,
        run: () => {
          onClose();
          onOpenDailyNote();
          announce("Opened today's daily note");
        },
      });
    }

    if (onOpenSync) {
      actionList.push({
        id: "act-sync",
        group: "actions",
        title: "Open Sync & Backup",
        subtitle: "Pair devices over P2P WebRTC or inspect sync code",
        icon: <RefreshCw className="w-4 h-4 text-emerald-400" />,
        run: () => {
          onClose();
          onOpenSync();
          announce("Opened Sync dialog");
        },
      });
    }

    if (onToggleTheme) {
      actionList.push({
        id: "act-theme",
        group: "actions",
        title: "Toggle Dark/Light Theme",
        subtitle: `Switch to ${state.settings.themeMode === "dark" ? "Light" : "Dark"} Mode`,
        icon:
          state.settings.themeMode === "dark" ? (
            <Sun className="w-4 h-4 text-amber-400" />
          ) : (
            <Moon className="w-4 h-4 text-indigo-400" />
          ),
        run: () => {
          onClose();
          onToggleTheme();
          announce(`Theme switched to ${state.settings.themeMode === "dark" ? "light" : "dark"}`);
        },
      });
    }

    if (onSelectEngine) {
      const engines: { id: UiEngine; label: string; desc: string }[] = [
        { id: "bento", label: "Kinetic Bento", desc: "Collapsible sidebar & spotlight cards" },
        { id: "glass", label: "Aura Spatial · Liquid Glass", desc: "Focus orb, frosted window & dock" },
        { id: "swiss", label: "Mono Swiss", desc: "Editorial ledger & chronograph dossier" },
        { id: "neopop", label: "Pulse Neo-Pop", desc: "Neo-brutalist bold ink borders & acid lime" },
      ];
      engines.forEach((eng) => {
        actionList.push({
          id: `act-engine-${eng.id}`,
          group: "actions",
          title: `Switch UI: ${eng.label}`,
          subtitle: eng.desc,
          icon: <LayoutGrid className="w-4 h-4 text-[var(--accent)]" />,
          run: () => {
            onClose();
            onSelectEngine(eng.id);
            announce(`UI Engine switched to ${eng.label}`);
          },
        });
      });
    }

    actionList.forEach((a) => {
      if (!q || a.title.toLowerCase().includes(q) || a.subtitle?.toLowerCase().includes(q)) {
        result.push(a);
      }
    });

    // 2. Search Active Tasks, Subtasks, Notes, Habits, Projects
    if (q) {
      const activeTasks = state.tasks ?? [];
      const matchedTasks = activeTasks
        .filter((t) => !t.done)
        .filter(
          (t) =>
            (t.title || "").toLowerCase().includes(q) ||
            (t.tags ?? []).some((tg) => tg.toLowerCase().includes(q)) ||
            (t.notes && t.notes.toLowerCase().includes(q))
        )
        .slice(0, 8);

      matchedTasks.forEach((t) => {
        const proj = (state.projects ?? []).find((p) => p.id === t.projectId);
        result.push({
          id: `task-${t.id}`,
          group: "tasks",
          title: t.title,
          subtitle: `${proj ? proj.emoji + " " + proj.name : "Inbox"}${
            t.estimateMin ? ` · ${t.estimateMin}m` : ""
          }${t.timeBlocks?.length ? ` · ${t.timeBlocks.length} blocks` : ""}`,
          icon: <CheckSquare className="w-4 h-4 text-blue-500" />,
          run: () => {
            onClose();
            if (onSelectTask) onSelectTask(t);
            else onNavigate("tasks");
            announce(`Selected task ${t.title}`);
          },
        });
      });

      // Subtasks ("Parent > Subtask")
      const matchedSubtasks: { task: Task; subtask: Subtask }[] = [];
      for (const t of activeTasks) {
        if (t.done) continue;
        for (const st of t.subtasks ?? []) {
          if (!st.done && st.title.toLowerCase().includes(q)) {
            matchedSubtasks.push({ task: t, subtask: st });
          }
        }
      }
      matchedSubtasks.slice(0, 6).forEach(({ task, subtask }) => {
        result.push({
          id: `subtask-${task.id}-${subtask.id}`,
          group: "subtasks",
          title: `${task.title} › ${subtask.title}`,
          subtitle: subtask.estimateMin ? `Subtask · ${subtask.estimateMin}m — launch in Focus` : "Subtask — launch in Focus",
          icon: <ListChecks className="w-4 h-4 text-sky-400" />,
          run: () => {
            onClose();
            if (onSelectSubtask) onSelectSubtask(task, subtask);
            else onNavigate("tasks");
            announce(`Focusing subtask ${subtask.title}`);
          },
        });
      });

      // Notes (match title OR tags)
      const allNotes = state.notes ?? [];
      const matchedNotes = allNotes
        .filter(
          (n) =>
            (n.title || "").toLowerCase().includes(q) ||
            (n.tags ?? []).some((tg) => tg.toLowerCase().includes(q))
        )
        .slice(0, 6);

      matchedNotes.forEach((n) => {
        result.push({
          id: `note-${n.id}`,
          group: "notes",
          title: `${n.icon ? `${n.icon} ` : ""}${n.title || "Untitled note"}`,
          subtitle: `${n.daily ? "Daily note" : "Encrypted note"}${
            n.tags?.length ? ` · ${n.tags.map((tg) => `#${tg}`).join(" ")}` : ""
          }`,
          icon: <FileText className="w-4 h-4 text-amber-500" />,
          run: () => {
            onClose();
            if (onSelectNote) onSelectNote(n);
            else onNavigate("notes");
            announce(`Opened note ${n.title}`);
          },
        });
      });

      // Habits (1-click toggle)
      const matchedHabits = (state.habits ?? [])
        .filter((h) => !h.archived && h.name.toLowerCase().includes(q))
        .slice(0, 5);
      matchedHabits.forEach((h) => {
        const done = h.completions.includes(today);
        result.push({
          id: `habit-${h.id}`,
          group: "habits",
          title: `${h.emoji} ${h.name}`,
          subtitle: done ? "Completed today — tap to undo" : "Pending today — tap to mark done",
          icon: <Flame className="w-4 h-4 text-orange-400" />,
          run: () => {
            onClose();
            if (onToggleHabit) onToggleHabit(h);
            else onNavigate("habits");
          },
        });
      });

      // Projects (filter Tasks view)
      const matchedProjects = (state.projects ?? [])
        .filter((p) => p.name.toLowerCase().includes(q))
        .slice(0, 5);
      matchedProjects.forEach((p) => {
        result.push({
          id: `project-${p.id}`,
          group: "projects",
          title: `${p.emoji} ${p.name}`,
          subtitle: "Filter Tasks view by project",
          icon: <Folder className="w-4 h-4 text-violet-400" />,
          run: () => {
            onClose();
            if (onSelectProject) onSelectProject(p);
            else onNavigate("tasks");
            announce(`Filtered tasks by ${p.name}`);
          },
        });
      });
    }

    // 3. Navigation
    const navViews: { id: ViewId; label: string; desc: string }[] = [
      { id: "dashboard", label: "Dashboard", desc: "Overview, stats & quick actions" },
      { id: "tasks", label: "Tasks", desc: "All tasks, projects & manual ordering" },
      { id: "focus", label: "Focus Timer", desc: "Deep work, pomodoro & pause auditing" },
      { id: "calendar", label: "Calendar", desc: "Timeline scheduling & time blocks" },
      { id: "habits", label: "Habits", desc: "Daily streaks & consistency heatmap" },
      { id: "notes", label: "Notes", desc: "Encrypted thoughts & linked references" },
      { id: "daylog", label: "Day Log", desc: "Daily mood, energy & focus summary" },
      { id: "reports", label: "Reports", desc: "Analytics & calibration metrics" },
      { id: "review", label: "Review", desc: "End of day / weekly recap" },
      { id: "settings", label: "Settings", desc: "Preferences, shortcuts & backups" },
    ];

    navViews.forEach((v) => {
      if (!q || v.label.toLowerCase().includes(q) || v.desc.toLowerCase().includes(q)) {
        result.push({
          id: `nav-${v.id}`,
          group: "navigation",
          title: `Go to ${v.label}`,
          subtitle: v.desc,
          icon: <Compass className="w-4 h-4 text-accent" />,
          run: () => {
            onClose();
            onNavigate(v.id);
            announce(`Navigated to ${v.label}`);
          },
        });
      }
    });

    return result;
  }, [
    query,
    state,
    currentView,
    onNavigate,
    onNewTask,
    onQuickCapture,
    onSelectTask,
    onSelectSubtask,
    onSelectNote,
    onToggleHabit,
    onSelectProject,
    onOpenSync,
    onOpenDailyNote,
    onToggleTheme,
    onSelectEngine,
  ]);

  useEffect(() => {
    if (selectedIndex >= items.length) {
      setSelectedIndex(Math.max(0, items.length - 1));
    }
  }, [items.length, selectedIndex]);

  useEffect(() => {
    const listEl = listRef.current;
    if (!listEl) return;
    const activeEl = listEl.querySelector(`[data-index="${selectedIndex}"]`) as HTMLElement | null;
    if (activeEl) {
      activeEl.scrollIntoView({ block: "nearest" });
    }
  }, [selectedIndex]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, items.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + items.length) % Math.max(1, items.length));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const current = items[selectedIndex];
      if (current) current.run();
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  if (!open) return null;

  const groupLabel = (g: PaletteItem["group"]) => {
    switch (g) {
      case "actions": return "Quick Actions";
      case "tasks": return "Active Tasks";
      case "subtasks": return "Subtasks";
      case "notes": return "Notes";
      case "habits": return "Habits";
      case "projects": return "Projects";
      case "navigation": return "Views & Navigation";
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Universal Command Palette"
      className="fixed inset-0 z-[100] flex items-start justify-center pt-10 sm:pt-16 px-3 sm:px-4"
      style={{
        background: "rgba(9, 10, 14, 0.72)",
      }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="w-full max-w-[580px] rounded-[12px] border border-[var(--line)] bg-[var(--surface-solid)] overflow-hidden flex flex-col max-h-[82%] pop"
        style={{
          boxShadow: "0 20px 50px rgba(0, 0, 0, 0.45)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center px-4 py-3 border-b border-[var(--line)] gap-3">
          <Search className="w-4 h-4 text-[var(--mut)] shrink-0" strokeWidth={1.75} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search tasks, subtasks, notes, habits, projects, or commands..."
            className="w-full bg-transparent border-none text-[var(--text)] placeholder-[var(--mut)] text-[14px] focus:outline-none"
          />
          <kbd className="hidden sm:inline-block px-2 py-0.5 text-[10.5px] font-mono tabular-nums text-[var(--mut)] rounded-[6px] border border-[var(--line)] bg-[var(--panel2)]">
            Esc
          </kbd>
        </div>

        <div ref={listRef} className="overflow-y-auto p-2 space-y-1">
          {items.length === 0 ? (
            <div className="py-12 text-center text-[var(--mut)] text-[13px]">
              No matching commands, tasks, notes, habits, or projects found.
            </div>
          ) : (
            items.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              const prevItem = items[idx - 1];
              const showGroupHeader = !prevItem || prevItem.group !== item.group;

              return (
                <React.Fragment key={item.id}>
                  {showGroupHeader && (
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mut)] px-3 pt-2.5 pb-1">
                      {groupLabel(item.group)}
                    </div>
                  )}
                  <button
                    type="button"
                    data-index={idx}
                    onClick={() => item.run()}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    className={`w-full text-left flex items-center justify-between px-3 py-2 rounded-[8px] cursor-pointer transition-colors border ${
                      isSelected
                        ? "bg-[var(--accent-soft)] text-[var(--text)] border-[var(--accent)]"
                        : "border-transparent text-[var(--text)] hover:bg-[var(--panel2)]"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`p-1.5 rounded-[6px] shrink-0 border transition-colors ${
                          isSelected
                            ? "bg-[var(--panel)] text-[var(--accent)] border-[var(--accent)]"
                            : "bg-[var(--panel2)] text-[var(--mut)] border-[var(--line)]"
                        }`}
                      >
                        {item.icon}
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold text-[13px] truncate">{item.title}</div>
                        {item.subtitle && (
                          <div className="text-[11.5px] truncate text-[var(--mut)]">
                            {item.subtitle}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-2">
                      <span className="text-[10px] uppercase font-mono font-semibold tracking-wider text-[var(--mut)] px-1.5 py-0.5 rounded-[6px] bg-[var(--panel2)] border border-[var(--line)]">
                        {item.group}
                      </span>
                      <ArrowRight
                        className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                          isSelected
                            ? "opacity-100 translate-x-0 text-[var(--accent)]"
                            : "opacity-0 -translate-x-1 text-[var(--mut)]"
                        }`}
                      />
                    </div>
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-[var(--line)] text-[11.5px] flex items-center justify-between text-[var(--mut)]">
          <div className="hidden sm:flex items-center gap-3">
            <span>
              <kbd className="font-mono px-1.5 py-0.5 rounded-[6px] border border-[var(--line)] bg-[var(--panel2)] text-[10.5px]">
                ↑
              </kbd>{" "}
              <kbd className="font-mono px-1.5 py-0.5 rounded-[6px] border border-[var(--line)] bg-[var(--panel2)] text-[10.5px]">
                ↓
              </kbd>{" "}
              navigate
            </span>
            <span>
              <kbd className="font-mono px-1.5 py-0.5 rounded-[6px] border border-[var(--line)] bg-[var(--panel2)] text-[10.5px]">
                ↵
              </kbd>{" "}
              select
            </span>
          </div>
          <span className="text-[11px] font-mono">Quick Palette</span>
        </div>
      </div>
    </div>
  );
};
