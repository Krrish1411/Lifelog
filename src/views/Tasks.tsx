import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRightLeft,
  ArrowUpDown,
  ArrowUpRight,
  Calendar,
  CalendarPlus,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  FileText,
  Flame,
  GripVertical,
  Inbox,
  ListChecks,
  Moon,
  PanelLeft,
  Pencil,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Trash2,
  Zap,
} from "lucide-react";
import type { Priority, Project, Subtask, Task } from "../types";
import { LIFE_LOG_PROJECT_ID } from "../types";
import { useApp } from "../store";
import { useContextualSidebar } from "../context/ContextualSidebarContext";
import { resolveUiEngine } from "../utils/useApplyTheme";
import { deleteFromDb } from "../db/database";
import {
  describeRecurrence,
  fmtClock,
  fmtDayShort,
  fmtDur,
  fmtTimeStr,
  getTaskMinutesForDay,
  isoDate,
  isSleepTask,
  normalizeHex,
  sessionMinutes,
  streakStats,
  todayIso,
  uid,
} from "../utils/core";
import { parseNaturalLanguageTask } from "../utils/nlp";
import { playHabitChime, playTimerToggleSound } from "../utils/audio";
import { triggerHaptic } from "../utils/native";
import { announce } from "../components/LiveAnnouncer";
import { QuickBlockSchedulerModal } from "../components/QuickBlockSchedulerModal";
import { LifeLogPanel } from "../components/tasks/LifeLogPanel";
import { TasksSidebar, type TaskSmartTab } from "../components/tasks/TasksSidebar";
import {
  Btn,
  ColorPicker,
  EmojiPicker,
  Labeled,
  Modal,
  SearchInput,
  TextInput,
  cn,
} from "../components/ui";
import { ActionButton, EmptyState, PageHeader, PillTabs, Surface } from "../ui/primitives";
import { AnimatedStrikethrough } from "../ui/MotionPrimitives";

type TaskTab = "today" | "upcoming" | "inbox" | "all" | "completed";
type SortMode = "manual" | "due" | "priority";

const PRIORITY_META: Record<Priority, { label: string; color: string }> = {
  urgent: { label: "Urgent", color: "var(--danger)" },
  high: { label: "High", color: "var(--warn)" },
  medium: { label: "Medium", color: "var(--info)" },
  low: { label: "Low", color: "var(--mut)" },
};
const PRIORITY_ORDER: Priority[] = ["urgent", "high", "medium", "low"];

export function TasksView() {
  const {
    state,
    set,
    toast,
    confirm,
    openTaskDialog,
    requestFocus,
    toggleDone,
    pendingProjectFilterId,
    setPendingProjectFilterId,
    pendingTagFilter,
    setPendingTagFilter,
    view,
    setView,
    setPendingNoteId,
  } = useApp();

  const [isDesktopLg, setIsDesktopLg] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 1024px)").matches : true
  );
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = () => setIsDesktopLg(mq.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);
  const [railOpen, setRailOpen] = useState(true);

  const today = todayIso();
  const [tab, setTab] = useState<TaskTab>("today");
  const [projectFilter, setProjectFilter] = useState<string | null>(null);
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [priorityFilter, setPriorityFilter] = useState<Priority | null>(null);
  const [query, setQuery] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>(state.settings.taskSortMode ?? "manual");
  const [quickInput, setQuickInput] = useState("");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [activeDragTask, setActiveDragTask] = useState<string | null>(null);
  const [completedLimit, setCompletedLimit] = useState(30);
  const quickInputRef = useRef<HTMLInputElement>(null);

  const [routineDateChoice, setRoutineDateChoice] = useState<"today" | "yesterday" | "custom" | "all">("today");
  const [routineCustomDate, setRoutineCustomDate] = useState(today);
  const yesterday = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return isoDate(d);
  }, []);
  const effectiveLogDate =
    routineDateChoice === "yesterday" ? yesterday : routineDateChoice === "custom" ? routineCustomDate : today;

  const [subtaskSchedule, setSubtaskSchedule] = useState<{
    taskId: string;
    subtaskId: string;
    label: string;
    durationMin: number;
  } | null>(null);

  const [projDialog, setProjDialog] = useState<{ open: boolean; project: Project | null }>({ open: false, project: null });
  const [projName, setProjName] = useState("");
  const [projEmoji, setProjEmoji] = useState("🌐");
  const [projColor, setProjColor] = useState("#4fa3a5");

  const [tagMgr, setTagMgr] = useState<{ open: boolean; tag: string | null }>({ open: false, tag: null });
  const [tagName, setTagName] = useState("");
  const [tagColor, setTagColor] = useState("#e8a33d");

  useEffect(() => {
    if (pendingProjectFilterId) {
      setProjectFilter(pendingProjectFilterId);
      setTab("all");
      setPendingProjectFilterId(null);
    } else if (pendingTagFilter) {
      setTagFilter(pendingTagFilter);
      setTab("all");
      setPendingTagFilter(null);
    }
  }, [pendingProjectFilterId, pendingTagFilter, setPendingProjectFilterId, setPendingTagFilter]);

  const isLifeLog = projectFilter === LIFE_LOG_PROJECT_ID;
  useEffect(() => {
    if (isLifeLog && state.settings.showLifeLogProject === false) {
      setProjectFilter(null);
    }
  }, [isLifeLog, state.settings.showLifeLogProject]);

  const visibleProjects = useMemo(
    () => state.projects.filter((p) => state.settings.showLifeLogProject !== false || p.id !== LIFE_LOG_PROJECT_ID),
    [state.projects, state.settings.showLifeLogProject]
  );

  const allTags = useMemo(() => {
    const setTags = new Set<string>();
    state.tasks.forEach((t) => t.tags.forEach((tg) => setTags.add(tg)));
    const order = state.settings.tagOrder ?? [];
    return [...setTags].sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
  }, [state.tasks, state.settings.tagOrder]);

  const trackedByTask = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of state.sessions) {
      if (s.taskId) m.set(s.taskId, (m.get(s.taskId) ?? 0) + sessionMinutes(s));
    }
    return m;
  }, [state.sessions]);

  const openNonLife = useMemo(
    () => state.tasks.filter((t) => !t.done && t.projectId !== LIFE_LOG_PROJECT_ID),
    [state.tasks]
  );

  const counts = useMemo(() => {
    const now = Date.now();
    return {
      today: openNonLife.filter((t) => t.due && t.due <= today && (!t.snoozedUntil || t.snoozedUntil <= now)).length,
      upcoming: openNonLife.filter((t) => t.due && t.due > today).length,
      inbox: openNonLife.filter((t) => !t.due).length,
      all: openNonLife.length,
      completed: state.tasks.filter((t) => t.done && (state.settings.showLifeLogProject !== false || t.projectId !== LIFE_LOG_PROJECT_ID)).length,
    };
  }, [openNonLife, state.tasks, state.settings.showLifeLogProject, today]);

  const list = useMemo(() => {
    if (isLifeLog) {
      let base = state.tasks.filter((t) => {
        if (t.projectId !== LIFE_LOG_PROJECT_ID) return false;
        if (routineDateChoice === "all") return true;
        if (getTaskMinutesForDay(t, effectiveLogDate) > 0) return true;
        return t.due === effectiveLogDate || (!t.due && isoDate(new Date(t.createdAt)) === effectiveLogDate);
      });
      const q = query.trim().toLowerCase();
      if (q) base = base.filter((t) => `${t.title} ${t.notes} ${t.tags.join(" ")}`.toLowerCase().includes(q));
      return [...base].sort((a, b) => (a.done === b.done ? (b.doneAt || b.createdAt) - (a.doneAt || a.createdAt) : a.done ? 1 : -1));
    }

    let base =
      tab === "completed"
        ? state.tasks.filter((t) => t.done && (state.settings.showLifeLogProject !== false || t.projectId !== LIFE_LOG_PROJECT_ID))
        : openNonLife;

    if (tab === "today") {
      const now = Date.now();
      base = base.filter((t) => t.due && t.due <= today && (!t.snoozedUntil || t.snoozedUntil <= now));
    } else if (tab === "upcoming") {
      base = base.filter((t) => t.due && t.due > today);
    } else if (tab === "inbox") {
      base = base.filter((t) => !t.due);
    }

    if (projectFilter) base = base.filter((t) => t.projectId === projectFilter);
    if (tagFilter) base = base.filter((t) => t.tags.some((x) => x.toLowerCase() === tagFilter.toLowerCase()));
    if (priorityFilter) base = base.filter((t) => t.priority === priorityFilter);

    const q = query.trim().toLowerCase();
    if (q) base = base.filter((t) => `${t.title} ${t.notes} ${t.tags.join(" ")}`.toLowerCase().includes(q));

    if (tab === "completed") {
      return [...base].sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0));
    }
    if (sortMode === "due") {
      return [...base].sort((a, b) => (a.due && b.due ? a.due.localeCompare(b.due) : a.due ? -1 : b.due ? 1 : 0));
    }
    if (sortMode === "priority") {
      const pw = { urgent: 0, high: 1, medium: 2, low: 3 };
      return [...base].sort((a, b) => pw[a.priority] - pw[b.priority]);
    }
    return base;
  }, [isLifeLog, state.tasks, state.settings.showLifeLogProject, openNonLife, tab, projectFilter, tagFilter, priorityFilter, query, sortMode, today, routineDateChoice, effectiveLogDate]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        quickInputRef.current?.focus();
        return;
      }
      if (list.length === 0) return;
      const curIdx = selectedTaskId ? list.findIndex((t) => t.id === selectedTaskId) : -1;
      if (e.key === "j" || e.key === "J" || e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedTaskId(list[curIdx < list.length - 1 ? curIdx + 1 : 0].id);
      } else if (e.key === "k" || e.key === "K" || e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedTaskId(list[curIdx > 0 ? curIdx - 1 : list.length - 1].id);
      } else if (e.key === " " && curIdx !== -1) {
        e.preventDefault();
        toggleDone(list[curIdx].id);
      } else if (e.key === "Enter" && curIdx !== -1) {
        e.preventDefault();
        openTaskDialog({ taskId: list[curIdx].id });
      } else if ((e.key === "f" || e.key === "F") && curIdx !== -1) {
        e.preventDefault();
        requestFocus(list[curIdx].id);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [list, selectedTaskId, toggleDone, openTaskDialog, requestFocus]);

  const parsedQuick = useMemo(() => (quickInput.trim() ? parseNaturalLanguageTask(quickInput) : null), [quickInput]);

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickInput.trim() || !parsedQuick) return;
    const matchedProj = parsedQuick.project
      ? state.projects.find((p) => p.id !== LIFE_LOG_PROJECT_ID && p.name.toLowerCase() === parsedQuick.project!.toLowerCase())
      : null;
    const fallbackProjId =
      projectFilter && projectFilter !== LIFE_LOG_PROJECT_ID
        ? projectFilter
        : state.projects.find((p) => p.id !== LIFE_LOG_PROJECT_ID)?.id ?? "work";
    const newTask: Task = {
      id: uid(),
      projectId: matchedProj?.id ?? fallbackProjId,
      title: parsedQuick.cleanTitle,
      notes: "",
      emoji: null,
      priority: parsedQuick.priority ?? priorityFilter ?? "medium",
      tags: Array.from(new Set([...(parsedQuick.tags ?? []), ...(tagFilter ? [tagFilter] : [])])),
      estimateMin: parsedQuick.durationMin ?? 30,
      due: parsedQuick.due ?? (tab === "today" ? today : null),
      dueTime: parsedQuick.dueTime ?? null,
      durationMin: parsedQuick.durationMin ?? (parsedQuick.dueTime ? 30 : 0),
      snoozedUntil: null,
      done: false,
      doneAt: null,
      createdAt: Date.now(),
      subtasks: [],
      recurrence: null,
      completions: [],
      privateNote: null,
    };
    set((s) => ({ ...s, tasks: [newTask, ...s.tasks] }));
    setQuickInput("");
    announce(`Added task ${newTask.title}`);
    toast(`Task created: ${newTask.title}`, "ok");
  };

  const moveTask = (taskId: string, dir: "up" | "down") => {
    const all = [...state.tasks];
    const idx = all.findIndex((t) => t.id === taskId);
    if (idx === -1) return;
    const swapIdx = dir === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= all.length) return;
    [all[idx], all[swapIdx]] = [all[swapIdx], all[idx]];
    set((s) => ({ ...s, tasks: all }));
  };

  const handleTaskLiveReorder = (targetId: string, clientY: number, targetRect: DOMRect) => {
    if (!activeDragTask || activeDragTask === targetId) return;
    const all = [...state.tasks];
    const srcIdx = all.findIndex((t) => t.id === activeDragTask);
    const tgtIdx = all.findIndex((t) => t.id === targetId);
    if (srcIdx === -1 || tgtIdx === -1) return;
    const threshold = srcIdx < tgtIdx ? targetRect.top + targetRect.height * 0.35 : targetRect.top + targetRect.height * 0.65;
    if ((srcIdx < tgtIdx && clientY > threshold) || (srcIdx > tgtIdx && clientY < threshold)) {
      const [moved] = all.splice(srcIdx, 1);
      all.splice(tgtIdx, 0, moved);
      triggerHaptic("light");
      set((s) => ({ ...s, tasks: all }));
    }
  };

  const moveSubtask = useCallback(
    (fromTaskId: string, subtaskId: string, toTaskId: string) => {
      if (fromTaskId === toTaskId) return;
      const fromTask = state.tasks.find((x) => x.id === fromTaskId);
      const toTask = state.tasks.find((x) => x.id === toTaskId);
      const sub = fromTask?.subtasks.find((y) => y.id === subtaskId);
      if (!fromTask || !toTask || !sub) return;
      set((s) => ({
        ...s,
        tasks: s.tasks.map((t) => {
          if (t.id === fromTaskId) {
            return { ...t, subtasks: t.subtasks.filter((y) => y.id !== subtaskId) };
          }
          if (t.id === toTaskId) {
            return { ...t, subtasks: [...t.subtasks, { ...sub }] };
          }
          return t;
        }),
      }));
      triggerHaptic("light");
      toast(`Moved step to ${toTask.title}`, "ok");
    },
    [state.tasks, set, toast]
  );

  const promoteSubtask = useCallback(
    (taskId: string, subtaskId: string) => {
      const parent = state.tasks.find((x) => x.id === taskId);
      const sub = parent?.subtasks.find((y) => y.id === subtaskId);
      if (!parent || !sub) return;
      const promoted: Task = {
        id: uid(),
        projectId: parent.projectId,
        title: sub.title,
        notes: `Promoted from: ${parent.title}`,
        emoji: null,
        priority: parent.priority,
        tags: [...parent.tags],
        estimateMin: sub.estimateMin ?? 30,
        due: parent.due,
        dueTime: null,
        durationMin: sub.estimateMin ?? 0,
        snoozedUntil: null,
        done: sub.done,
        doneAt: sub.doneAt,
        createdAt: Date.now(),
        subtasks: [],
        recurrence: null,
        completions: [],
        privateNote: null,
      };
      set((s) => ({
        ...s,
        tasks: [
          promoted,
          ...s.tasks.map((t) =>
            t.id === taskId ? { ...t, subtasks: t.subtasks.filter((y) => y.id !== subtaskId) } : t
          ),
        ],
      }));
      triggerHaptic("medium");
      toast(`Promoted “${sub.title}” to task`, "ok");
    },
    [state.tasks, set, toast]
  );

  const rerollSubtasks = useCallback(
    (taskId: string) => {
      const parent = state.tasks.find((x) => x.id === taskId);
      if (!parent) return;
      const unfinished = parent.subtasks.filter((y) => !y.done);
      if (unfinished.length === 0) return;
      const tomorrowD = new Date();
      tomorrowD.setDate(tomorrowD.getDate() + 1);
      const tomorrowIso = isoDate(tomorrowD);
      const followUp: Task = {
        id: uid(),
        projectId: parent.projectId,
        title: `${parent.title} (carry-over)`,
        notes: `Re-rolled from ${fmtDayShort(parent.due || today)}`,
        emoji: parent.emoji,
        priority: parent.priority,
        tags: [...parent.tags],
        estimateMin: unfinished.reduce((sum, y) => sum + (y.estimateMin ?? 15), 0),
        due: tomorrowIso,
        dueTime: null,
        durationMin: 0,
        snoozedUntil: null,
        done: false,
        doneAt: null,
        createdAt: Date.now(),
        subtasks: unfinished.map((y) => ({ ...y, id: uid() })),
        recurrence: null,
        completions: [],
        privateNote: null,
      };
      set((s) => ({
        ...s,
        tasks: [
          followUp,
          ...s.tasks.map((t) =>
            t.id === taskId ? { ...t, subtasks: t.subtasks.filter((y) => y.done) } : t
          ),
        ],
      }));
      triggerHaptic("medium");
      toast(`Re-rolled ${unfinished.length} step${unfinished.length === 1 ? "" : "s"} to Tomorrow`, "ok");
    },
    [state.tasks, today, set, toast]
  );

  const reorderSubtask = useCallback(
    (taskId: string, subtaskId: string, dirOrTarget: "up" | "down" | { targetSubId: string }) => {
      set((s) => ({
        ...s,
        tasks: s.tasks.map((t) => {
          if (t.id !== taskId) return t;
          const next = [...t.subtasks];
          const srcIdx = next.findIndex((y) => y.id === subtaskId);
          if (srcIdx === -1) return t;
          if (dirOrTarget === "up" || dirOrTarget === "down") {
            const swapIdx = dirOrTarget === "up" ? srcIdx - 1 : srcIdx + 1;
            if (swapIdx < 0 || swapIdx >= next.length) return t;
            [next[srcIdx], next[swapIdx]] = [next[swapIdx], next[srcIdx]];
          } else {
            const tgtIdx = next.findIndex((y) => y.id === dirOrTarget.targetSubId);
            if (tgtIdx === -1 || tgtIdx === srcIdx) return t;
            const [moved] = next.splice(srcIdx, 1);
            next.splice(tgtIdx, 0, moved);
          }
          return { ...t, subtasks: next };
        }),
      }));
    },
    [set]
  );

  const openProject = (p: Project | null) => {
    setProjDialog({ open: true, project: p });
    setProjName(p?.name ?? "");
    setProjEmoji(p?.emoji ?? "🌐");
    setProjColor(p?.color ?? "#4fa3a5");
  };

  const saveProject = () => {
    if (!projName.trim()) return toast("Project needs a name", "err");
    if (projDialog.project) {
      set((s) => ({
        ...s,
        projects: s.projects.map((p) => (p.id === projDialog.project!.id ? { ...p, name: projName.trim(), emoji: projEmoji, color: projColor } : p)),
      }));
      toast("Project updated", "ok");
    } else {
      const id = uid();
      set((s) => ({
        ...s,
        projects: [...s.projects, { id, name: projName.trim(), emoji: projEmoji, color: projColor, createdAt: Date.now() }],
      }));
      setProjectFilter(id);
      toast("Project created", "ok");
    }
    setProjDialog({ open: false, project: null });
  };

  const deleteProject = async (p: Project) => {
    const taskCount = state.tasks.filter((t) => t.projectId === p.id).length;
    const ok = await confirm({
      title: `Delete project "${p.name}"?`,
      body: `"${p.name}" and its ${taskCount} task(s) will be deleted. Tracked history stays in reports.`,
      confirmLabel: "Delete project",
      danger: true,
      requireText: p.name,
    });
    if (!ok) return;
    const now = Date.now();
    const taskTombstones: Record<string, number> = {};
    state.tasks.filter((t) => t.projectId === p.id).forEach((t) => {
      taskTombstones[t.id] = now;
      deleteFromDb("tasks", t.id).catch(() => {});
    });
    deleteFromDb("projects", p.id).catch(() => {});
    set((s) => ({
      ...s,
      projects: s.projects.filter((x) => x.id !== p.id),
      tasks: s.tasks.filter((t) => t.projectId !== p.id),
      deleted: { ...s.deleted, projects: { ...(s.deleted?.projects ?? {}), [p.id]: now }, tasks: { ...(s.deleted?.tasks ?? {}), ...taskTombstones } },
    }));
    setProjDialog({ open: false, project: null });
    setProjectFilter(null);
    toast(`Deleted project "${p.name}"`, "warn");
  };

  const saveTag = () => {
    const old = tagMgr.tag;
    const next = tagName.trim();
    if (!old || !next) return toast("Tag needs a name", "err");
    set((s) => {
      const tagColors = { ...s.tagColors };
      delete tagColors[old];
      tagColors[next] = normalizeHex(tagColor) ?? tagColor;
      return {
        ...s,
        tagColors,
        tasks: next === old ? s.tasks : s.tasks.map((t) => (t.tags.includes(old) ? { ...t, tags: t.tags.map((x) => (x === old ? next : x)) } : t)),
      };
    });
    if (tagFilter === old) setTagFilter(next);
    setTagMgr({ open: false, tag: null });
    toast("Tag updated", "ok");
  };

  const deleteTag = async (tag: string) => {
    const usedBy = state.tasks.filter((t) => t.tags.includes(tag)).length;
    const ok = await confirm({
      title: `Delete tag "#${tag}"?`,
      body: `Removed from ${usedBy} task(s). Tasks themselves stay.`,
      confirmLabel: "Delete tag",
      danger: true,
    });
    if (!ok) return;
    set((s) => {
      const tagColors = { ...s.tagColors };
      delete tagColors[tag];
      return { ...s, tagColors, tasks: s.tasks.map((t) => ({ ...t, tags: t.tags.filter((x) => x !== tag) })) };
    });
    if (tagFilter === tag) setTagFilter(null);
    setTagMgr({ open: false, tag: null });
    toast(`Deleted tag "#${tag}"`, "warn");
  };

  const activeProject = projectFilter ? state.projects.find((p) => p.id === projectFilter) ?? null : null;
  const displayedList = tab === "completed" ? list.slice(0, completedLimit) : list;
  const activeHabits = useMemo(() => state.habits.filter((h) => !h.archived), [state.habits]);

  const projectCounts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const t of state.tasks) {
      if (!t.done && t.projectId) {
        out[t.projectId] = (out[t.projectId] ?? 0) + 1;
      }
    }
    return out;
  }, [state.tasks]);

  const sidebarCounts: Record<TaskSmartTab, number> = useMemo(
    () => ({
      today: counts.today,
      upcoming: counts.upcoming,
      inbox: counts.inbox,
      all: counts.all,
      routines: projectCounts[LIFE_LOG_PROJECT_ID] ?? 0,
      done: counts.completed,
    }),
    [counts, projectCounts]
  );

  const sidebarTab: TaskSmartTab = isLifeLog
    ? "routines"
    : tab === "completed"
    ? "done"
    : tab;

  const uiEngine = resolveUiEngine(state.settings.uiEngine);
  const bentoTasksTakeover = isDesktopLg && view === "tasks" && uiEngine === "bento";
  const handleTasksBack = useCallback(() => setView("dashboard"), [setView]);

  const handleSelectSidebarTab = useCallback(
    (next: TaskSmartTab) => {
      if (next === "routines") {
        setProjectFilter(LIFE_LOG_PROJECT_ID);
        setTab("all");
      } else if (next === "done") {
        setProjectFilter(null);
        setTab("completed");
      } else {
        setProjectFilter(null);
        setTab(next);
      }
    },
    []
  );

  const tasksSidebarNode = useMemo(
    () => (
      <TasksSidebar
        tab={sidebarTab}
        onSelectTab={handleSelectSidebarTab}
        projectFilter={projectFilter}
        onSelectProject={(id) => {
          setProjectFilter(id);
          if (id) setTab("all");
        }}
        priorityFilter={priorityFilter ?? "all"}
        onSelectPriority={(p) => setPriorityFilter(p === "all" ? null : p)}
        tagFilter={tagFilter}
        onSelectTag={setTagFilter}
        counts={sidebarCounts}
        projects={visibleProjects}
        projectCounts={projectCounts}
        tags={allTags}
        tagColors={state.tagColors}
        onAddTask={() =>
          openTaskDialog({
            projectId: projectFilter && projectFilter !== LIFE_LOG_PROJECT_ID ? projectFilter : undefined,
          })
        }
        onNewProject={() => openProject(null)}
      />
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      sidebarTab,
      handleSelectSidebarTab,
      projectFilter,
      tab,
      priorityFilter,
      tagFilter,
      sidebarCounts,
      visibleProjects,
      projectCounts,
      allTags,
      state.tagColors,
    ]
  );

  useContextualSidebar(bentoTasksTakeover, {
    id: "tasks-sidebar",
    title: "Tasks",
    onBack: handleTasksBack,
    content: tasksSidebarNode,
  });

  const smartViewLabel: Record<TaskTab, string> = {
    today: "Today",
    upcoming: "Upcoming",
    inbox: "Inbox",
    all: "All Open",
    completed: "Completed",
  };

  const headerEyebrow = activeProject
    ? `${list.length} ${tab === "completed" ? "completed" : "shown"} · ${projectCounts[activeProject.id] ?? 0} open in ${activeProject.name}`
    : tagFilter
    ? `${list.length} matching #${tagFilter}`
    : priorityFilter
    ? `${list.length} ${PRIORITY_META[priorityFilter].label.toLowerCase()} priority`
    : tab !== "today"
    ? `${list.length} in ${smartViewLabel[tab]} · ${counts.all} open`
    : `${counts.today} due today · ${counts.all} open`;

  const showDesktopSideRail = isDesktopLg && !bentoTasksTakeover && railOpen;
  const hasDesktopSidebar = bentoTasksTakeover || showDesktopSideRail;
  const hasActiveSubfilter = Boolean(projectFilter || tagFilter || priorityFilter || query.trim());

  return (
    <div className="flex flex-col gap-4 w-full max-w-full overflow-x-hidden">
      <PageHeader
        eyebrow={headerEyebrow}
        title={activeProject ? activeProject.name : tagFilter ? `#${tagFilter}` : "Tasks"}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!bentoTasksTakeover && (
              <ActionButton
                variant="secondary"
                size="sm"
                onClick={() => setRailOpen((v) => !v)}
                className="hidden lg:inline-flex"
                title={railOpen ? "Hide sidebar rail" : "Show sidebar rail"}
              >
                <PanelLeft size={13} />
                <span>{railOpen ? "Hide Rail" : "Filters"}</span>
              </ActionButton>
            )}
            <div className="inline-flex items-center gap-1 rounded-[10px] border border-[var(--line)] bg-[var(--panel2)] p-0.5 text-[12px]">
              <ArrowUpDown size={12} className="text-[var(--mut)] ml-1.5" />
              {(["manual", "due", "priority"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSortMode(m)}
                  className={cn(
                    "px-2.5 py-1 rounded-[8px] font-semibold capitalize cursor-pointer transition-colors",
                    sortMode === m ? "bg-[var(--accent)] text-[var(--on-accent)]" : "text-[var(--mut)] hover:text-[var(--text)]"
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
            <ActionButton variant="secondary" size="sm" onClick={() => openProject(null)}>
              <Plus size={13} /> Project
            </ActionButton>
            <ActionButton
              variant="primary"
              size="sm"
              className={cn(hasDesktopSidebar && "lg:hidden")}
              onClick={() => openTaskDialog({ projectId: projectFilter && projectFilter !== LIFE_LOG_PROJECT_ID ? projectFilter : undefined })}
            >
              <Plus size={14} /> New Task
            </ActionButton>
          </div>
        }
      />

      <div className="flex items-start gap-4 w-full min-w-0">
        {showDesktopSideRail && (
          <Surface padding="sm" className="hidden lg:block w-[236px] shrink-0" data-testid="tasks-side-rail">
            {tasksSidebarNode}
          </Surface>
        )}

        <div className="flex flex-1 min-w-0 flex-col gap-4">

      {!(bentoTasksTakeover || showDesktopSideRail) && (
        <PillTabs<TaskTab>
          ariaLabel="Task smart views"
          value={tab}
          onChange={(next) => {
            setTab(next);
            if (isLifeLog) setProjectFilter(null);
          }}
          tabs={[
            { id: "today", label: "Today", count: counts.today, icon: CalendarPlus },
            { id: "upcoming", label: "Upcoming", count: counts.upcoming, icon: Calendar },
            { id: "inbox", label: "Inbox", count: counts.inbox, icon: Inbox },
            { id: "all", label: "All", count: counts.all, icon: ListChecks },
            { id: "completed", label: "Completed", count: counts.completed, icon: CheckSquare },
          ]}
        />
      )}

      {/* Inline Project, Tag, Priority & Search Filter Bar */}
      <Surface padding="sm" className="flex flex-col gap-2.5">
        {!(bentoTasksTakeover || showDesktopSideRail) && (
          <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setProjectFilter(null)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1 text-[11.5px] font-semibold cursor-pointer transition-colors",
              !projectFilter ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]" : "border-[var(--line)] bg-[var(--panel2)] text-[var(--mut)] hover:text-[var(--text)]"
            )}
          >
            All Projects
          </button>
          {visibleProjects.map((p) => {
            const active = projectFilter === p.id;
            return (
              <div key={p.id} className="inline-flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => setProjectFilter(active ? null : p.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1 text-[11.5px] font-semibold cursor-pointer transition-colors",
                    active ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]" : "border-[var(--line)] bg-[var(--panel2)] text-[var(--text)] hover:border-[var(--accent)]"
                  )}
                >
                  <span className="h-2 w-2 rounded-full shrink-0" style={{ background: p.color || "var(--accent)" }} />
                  <span>{p.name}</span>
                </button>
                {active && p.id !== LIFE_LOG_PROJECT_ID && (
                  <button
                    type="button"
                    onClick={() => openProject(p)}
                    aria-label={`Edit project ${p.name}`}
                    className="p-1 rounded-[6px] text-[var(--mut)] hover:text-[var(--text)] hover:bg-[var(--panel2)] cursor-pointer"
                  >
                    <Pencil size={12} />
                  </button>
                )}
              </div>
            );
          })}

          {PRIORITY_ORDER.map((pr) => {
            const active = priorityFilter === pr;
            return (
              <button
                key={pr}
                type="button"
                onClick={() => setPriorityFilter(active ? null : pr)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-[8px] border px-2 py-1 text-[11px] font-semibold cursor-pointer transition-colors",
                  active ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]" : "border-[var(--line)] bg-[var(--panel2)] text-[var(--mut)] hover:text-[var(--text)]"
                )}
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: PRIORITY_META[pr].color }} />
                <span>{PRIORITY_META[pr].label}</span>
              </button>
            );
          })}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          {hasDesktopSidebar ? (
            <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--line)] bg-[var(--panel2)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--text)]">
                <span>{isLifeLog ? "Routines" : smartViewLabel[tab]}</span>
                <span className="font-mono text-[10.5px] text-[var(--mut)] tabular-nums">{list.length}</span>
              </span>
              {activeProject && (
                <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--line)] bg-[var(--panel2)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--text)]">
                  <span className="h-2 w-2 rounded-full" style={{ background: activeProject.color || "var(--accent)" }} />
                  {activeProject.name}
                </span>
              )}
              {priorityFilter && (
                <span className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-1 text-[11px] font-medium text-[var(--text)]">
                  {PRIORITY_META[priorityFilter].label}
                </span>
              )}
              {tagFilter && (
                <span className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-1 text-[11px] font-medium text-[var(--text)]">
                  #{tagFilter}
                </span>
              )}
              {hasActiveSubfilter && (
                <button
                  type="button"
                  onClick={() => {
                    setProjectFilter(null);
                    setPriorityFilter(null);
                    setTagFilter(null);
                    setQuery("");
                  }}
                  className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer px-1"
                >
                  Reset
                </button>
              )}
            </div>
          ) : (
            allTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0">
                {allTags.slice(0, 12).map((tg) => {
                  const active = tagFilter === tg;
                  return (
                    <div key={tg} className="inline-flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => setTagFilter(active ? null : tg)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-[8px] border px-2 py-0.5 text-[11px] font-medium cursor-pointer",
                          active ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]" : "border-[var(--line)] bg-[var(--panel2)] text-[var(--mut)] hover:text-[var(--text)]"
                        )}
                      >
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: active ? "var(--on-accent)" : state.tagColors[tg] ?? "var(--accent)" }} />
                        #{tg}
                      </button>
                      {active && (
                        <button
                          type="button"
                          onClick={() => {
                            setTagMgr({ open: true, tag: tg });
                            setTagName(tg);
                            setTagColor(state.tagColors[tg] ?? "#e8a33d");
                          }}
                          aria-label={`Edit tag ${tg}`}
                          className="p-1 text-[var(--mut)] hover:text-[var(--text)] cursor-pointer"
                        >
                          <Pencil size={11} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          )}
          <div className="w-full sm:w-[230px] ml-auto">
            <SearchInput value={query} onChange={setQuery} placeholder="Search tasks…" />
          </div>
        </div>
      </Surface>

      {/* Natural Language Quick Add */}
      {!isLifeLog && (
        <Surface padding="sm">
          <form onSubmit={handleQuickAddSubmit} className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <Zap size={14} className="text-[var(--accent)] shrink-0" />
              <input
                ref={quickInputRef}
                type="text"
                value={quickInput}
                onChange={(e) => setQuickInput(e.target.value)}
                placeholder="Quick add: Draft spec tomorrow at 2pm for 45m +Work #docs !high (N)"
                aria-label="Quick add task with natural language"
                className="flex-1 min-w-0 bg-transparent border-none outline-none text-[13px] font-medium text-[var(--text)] placeholder:text-[var(--mut)]/65"
              />
              {quickInput.trim() && (
                <ActionButton type="submit" size="sm" variant="primary">
                  <Plus size={12} /> Add
                </ActionButton>
              )}
            </div>
            {parsedQuick && (parsedQuick.due || parsedQuick.dueTime || parsedQuick.durationMin || parsedQuick.project || parsedQuick.priority || parsedQuick.tags?.length) ? (
              <div className="flex flex-wrap items-center gap-1.5 pl-6 text-[10.5px] font-mono tabular-nums">
                {parsedQuick.due && <span className="chip">{parsedQuick.due === today ? "Today" : fmtDayShort(parsedQuick.due)}</span>}
                {parsedQuick.dueTime && <span className="chip">{parsedQuick.dueTime}</span>}
                {parsedQuick.durationMin && <span className="chip">{fmtDur(parsedQuick.durationMin)}</span>}
                {parsedQuick.project && <span className="chip">+{parsedQuick.project}</span>}
                {parsedQuick.priority && <span className="chip">!{parsedQuick.priority}</span>}
                {parsedQuick.tags?.map((tg) => <span key={tg} className="chip">#{tg}</span>)}
              </div>
            ) : null}
          </form>
        </Surface>
      )}

      {/* Optional LifeLog Routine Logger when Life Log project is selected */}
      {isLifeLog && (
        <LifeLogPanel
          dateChoice={routineDateChoice}
          setDateChoice={setRoutineDateChoice}
          customDate={routineCustomDate}
          setCustomDate={setRoutineCustomDate}
          effectiveLogDate={effectiveLogDate}
        />
      )}

      {/* Projected Today's Habits on Today tab */}
      {tab === "today" && !projectFilter && !tagFilter && state.settings.showHabitsInTasks !== false && activeHabits.length > 0 && (
        <Surface padding="sm" className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--mut)]">
              <Flame size={13} className="text-[var(--ok)]" />
              Today's habits ({activeHabits.filter((h) => h.completions.includes(today)).length}/{activeHabits.length})
            </span>
            <button type="button" onClick={() => setView("habits")} className="text-[11.5px] font-semibold text-[var(--accent)] hover:underline cursor-pointer">
              Open Habits
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {activeHabits.map((h) => {
              const isDone = h.completions.includes(today);
              const streak = streakStats(h.completions).current;
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic("medium");
                    set((s) => ({
                      ...s,
                      habits: s.habits.map((x) =>
                        x.id === h.id ? { ...x, completions: isDone ? x.completions.filter((d) => d !== today) : [...x.completions, today] } : x
                      ),
                    }));
                    if (state.settings.soundFeedback !== false) {
                      if (!isDone) playHabitChime();
                      else playTimerToggleSound(true);
                    }
                    toast(isDone ? `Unchecked "${h.name}"` : `"${h.name}" done (${streak + 1}d streak)`, isDone ? "warn" : "ok");
                  }}
                  className={cn(
                    "flex items-center justify-between px-3 py-2 rounded-[10px] border text-left cursor-pointer transition-colors",
                    isDone ? "border-[var(--ok)]/40 bg-[var(--ok)]/10" : "border-[var(--line)] bg-[var(--panel2)] hover:border-[var(--accent)]"
                  )}
                >
                  <span className={cn("text-[12.5px] font-medium truncate", isDone && "line-through opacity-65")}>
                    <span className="mr-1.5">{h.emoji}</span>
                    {h.name}
                  </span>
                  <span className="font-mono text-[10.5px] font-semibold tabular-nums text-[var(--mut)] shrink-0 ml-2">
                    {streak}d
                  </span>
                </button>
              );
            })}
          </div>
        </Surface>
      )}

      {/* Task List */}
      {displayedList.length === 0 ? (
        <Surface>
          <EmptyState
            icon={tab === "inbox" ? Inbox : ListChecks}
            title={query ? "No matching tasks" : tab === "inbox" ? "Inbox is clear" : "No tasks here yet"}
            description={query ? "Try clearing your search or filters." : "Add a task above or capture one from Anywhere with Cmd+K."}
            ctaLabel="New Task"
            onCta={() => openTaskDialog({ projectId: projectFilter && projectFilter !== LIFE_LOG_PROJECT_ID ? projectFilter : undefined })}
          />
        </Surface>
      ) : (
        <div className="flex flex-col gap-2">
          {displayedList.map((t, idx) => (
            <TaskRow
              key={t.id}
              t={t}
              idx={idx}
              total={displayedList.length}
              sortMode={sortMode}
              tracked={trackedByTask.get(t.id) ?? 0}
              today={today}
              isSelected={selectedTaskId === t.id}
              isDragging={activeDragTask === t.id}
              onDragStart={() => setActiveDragTask(t.id)}
              onDragEnd={() => setActiveDragTask(null)}
              onLiveReorder={handleTaskLiveReorder}
              onToggle={() => toggleDone(t.id)}
              onEdit={() => openTaskDialog({ taskId: t.id })}
              onFocus={() => requestFocus(t.id)}
              onFocusSubtask={(subId) => requestFocus(t.id, subId)}
              onScheduleSubtask={(subId, label, est) => setSubtaskSchedule({ taskId: t.id, subtaskId: subId, label, durationMin: est || 30 })}
              onOpenNote={(noteId) => {
                setPendingNoteId(noteId);
                setView("notes");
              }}
              onMove={(dir) => moveTask(t.id, dir)}
              openTargetTasks={openNonLife}
              onMoveSubtask={moveSubtask}
              onPromoteSubtask={promoteSubtask}
              onRerollSubtasks={rerollSubtasks}
              onReorderSubtask={reorderSubtask}
            />
          ))}

          {tab === "completed" && list.length > completedLimit && (
            <div className="text-center py-2">
              <ActionButton variant="ghost" size="sm" onClick={() => setCompletedLimit((n) => n + 30)}>
                Load {Math.min(30, list.length - completedLimit)} more completed
              </ActionButton>
            </div>
          )}
        </div>
      )}
        </div>
      </div>

      {/* Project Modal */}
      <Modal
        open={projDialog.open}
        onClose={() => setProjDialog({ open: false, project: null })}
        title={projDialog.project ? "Edit project" : "New project"}
        width={460}
        footer={
          <>
            {projDialog.project && (
              <Btn variant="danger" className="mr-auto" onClick={() => deleteProject(projDialog.project!)}>
                <Trash2 size={13} /> Delete
              </Btn>
            )}
            <Btn variant="ghost" onClick={() => setProjDialog({ open: false, project: null })}>Cancel</Btn>
            <Btn variant="primary" onClick={saveProject}>{projDialog.project ? "Save" : "Create"}</Btn>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Labeled label="Name">
            <TextInput autoFocus value={projName} onChange={(e) => setProjName(e.target.value)} placeholder="e.g. Side project" />
          </Labeled>
          <Labeled label="Emoji">
            <EmojiPicker value={projEmoji} onChange={setProjEmoji} />
          </Labeled>
          <Labeled label="Colour">
            <ColorPicker value={projColor} onChange={setProjColor} />
          </Labeled>
        </div>
      </Modal>

      {/* Tag Modal */}
      <Modal
        open={tagMgr.open}
        onClose={() => setTagMgr({ open: false, tag: null })}
        title={`Edit tag — #${tagMgr.tag ?? ""}`}
        width={420}
        footer={
          <>
            {tagMgr.tag && (
              <Btn variant="danger" className="mr-auto" onClick={() => deleteTag(tagMgr.tag!)}>
                <Trash2 size={13} /> Delete
              </Btn>
            )}
            <Btn variant="ghost" onClick={() => setTagMgr({ open: false, tag: null })}>Cancel</Btn>
            <Btn variant="primary" onClick={saveTag}>Save</Btn>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Labeled label="Name">
            <TextInput autoFocus value={tagName} onChange={(e) => setTagName(e.target.value)} />
          </Labeled>
          <Labeled label="Colour">
            <ColorPicker value={tagColor} onChange={setTagColor} />
          </Labeled>
        </div>
      </Modal>

      {subtaskSchedule && (
        <QuickBlockSchedulerModal
          open={!!subtaskSchedule}
          date={today}
          time="09:00"
          durationMin={subtaskSchedule.durationMin}
          presetLabel={subtaskSchedule.label}
          allowSlotEdit
          onClose={() => setSubtaskSchedule(null)}
          onAssignTask={() => {}}
          onCreateAndSchedule={() => {}}
          onStartFocusNow={() => {}}
          tasks={state.tasks}
          projects={state.projects}
          onScheduleCustomSlot={(date, time, dur) => {
            set((s) => ({
              ...s,
              tasks: s.tasks.map((task) =>
                task.id === subtaskSchedule.taskId
                  ? {
                      ...task,
                      timeBlocks: [
                        ...(task.timeBlocks ?? []),
                        { id: uid(), date, time, durationMin: dur, label: subtaskSchedule.label, subtaskId: subtaskSchedule.subtaskId, done: false, doneAt: null },
                      ],
                    }
                  : task
              ),
            }));
            toast(`Scheduled "${subtaskSchedule.label}" on ${fmtDayShort(date)} at ${time}`, "ok");
            setSubtaskSchedule(null);
          }}
        />
      )}
    </div>
  );
}

function TaskRow({
  t,
  idx,
  total,
  sortMode,
  tracked,
  today,
  isSelected,
  isDragging,
  onDragStart,
  onDragEnd,
  onLiveReorder,
  onToggle,
  onEdit,
  onFocus,
  onFocusSubtask,
  onScheduleSubtask,
  onOpenNote,
  onMove,
  openTargetTasks,
  onMoveSubtask,
  onPromoteSubtask,
  onRerollSubtasks,
  onReorderSubtask,
}: {
  t: Task;
  idx: number;
  total: number;
  sortMode: SortMode;
  tracked: number;
  today: string;
  isSelected: boolean;
  isDragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onLiveReorder: (targetId: string, clientY: number, rect: DOMRect) => void;
  onToggle: () => void;
  onEdit: () => void;
  onFocus: () => void;
  onFocusSubtask: (subId: string) => void;
  onScheduleSubtask: (subId: string, label: string, est?: number) => void;
  onOpenNote: (noteId: string) => void;
  onMove: (dir: "up" | "down") => void;
  openTargetTasks: Task[];
  onMoveSubtask: (fromTaskId: string, subtaskId: string, toTaskId: string) => void;
  onPromoteSubtask: (taskId: string, subtaskId: string) => void;
  onRerollSubtasks: (taskId: string) => void;
  onReorderSubtask: (taskId: string, subtaskId: string, dirOrTarget: "up" | "down" | { targetSubId: string }) => void;
}) {
  const { state, set, toast } = useApp();
  const [chainOpen, setChainOpen] = useState(false);
  const [newSub, setNewSub] = useState("");
  const [subDropOver, setSubDropOver] = useState(false);
  const [moveSubMenu, setMoveSubMenu] = useState<string | null>(null);
  const [moveSubQuery, setMoveSubQuery] = useState("");
  const proj = state.projects.find((p) => p.id === t.projectId);
  const overdue = !t.done && !!t.due && t.due < today;
  const subDone = t.subtasks.filter((s) => s.done).length;
  const isSleep = isSleepTask(t);
  const isLifeLogItem = t.projectId === LIFE_LOG_PROJECT_ID;
  const plannedMin = t.durationMin || t.estimateMin || 0;
  const linkedNote = state.notes.find(
    (n) => (t.linkedNoteIds && t.linkedNoteIds.includes(n.id)) || (n.title && t.title && n.title.toLowerCase().includes(t.title.toLowerCase()))
  );

  const addSub = () => {
    const v = newSub.trim();
    if (!v) return;
    const sub: Subtask = { id: uid(), title: v, done: false, doneAt: null };
    set((s) => ({ ...s, tasks: s.tasks.map((x) => (x.id === t.id ? { ...x, subtasks: [...x.subtasks, sub] } : x)) }));
    setNewSub("");
    setChainOpen(true);
  };

  const toggleSub = (sid: string) => {
    set((s) => ({
      ...s,
      tasks: s.tasks.map((x) =>
        x.id === t.id
          ? { ...x, subtasks: x.subtasks.map((y) => (y.id === sid ? { ...y, done: !y.done, doneAt: !y.done ? Date.now() : null } : y)) }
          : x
      ),
    }));
  };

  const cycleSubEstimate = (sid: string) => {
    const cycle = [15, 30, 45, 60, 0];
    set((s) => ({
      ...s,
      tasks: s.tasks.map((x) =>
        x.id === t.id
          ? {
              ...x,
              subtasks: x.subtasks.map((y) => {
                if (y.id !== sid) return y;
                const next = cycle[(cycle.indexOf(y.estimateMin ?? 0) + 1) % cycle.length];
                return { ...y, estimateMin: next > 0 ? next : undefined };
              }),
            }
          : x
      ),
    }));
  };

  const removeSub = (sid: string) => {
    set((s) => ({ ...s, tasks: s.tasks.map((x) => (x.id === t.id ? { ...x, subtasks: x.subtasks.filter((y) => y.id !== sid) } : x)) }));
    toast("Subtask removed", "warn");
  };

  return (
    <Surface
      padding="sm"
      draggable={!t.done && sortMode === "manual"}
      onDragStart={(e) => {
        if (t.done || sortMode !== "manual") return;
        e.dataTransfer.setData("application/x-lifelog-task", t.id);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("application/x-lifelog-subtask") && !t.done) {
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          setSubDropOver(true);
          return;
        }
        if (t.done || sortMode !== "manual" || !e.dataTransfer.types.includes("application/x-lifelog-task")) return;
        e.preventDefault();
        onLiveReorder(t.id, e.clientY, e.currentTarget.getBoundingClientRect());
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setSubDropOver(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        setSubDropOver(false);
        const raw = e.dataTransfer.getData("application/x-lifelog-subtask");
        if (raw && !t.done) {
          try {
            const payload = JSON.parse(raw) as { type?: string; fromTaskId?: string; subtaskId?: string };
            if (payload.type === "lifelog-subtask" && payload.fromTaskId && payload.subtaskId && payload.fromTaskId !== t.id) {
              onMoveSubtask(payload.fromTaskId, payload.subtaskId, t.id);
              setChainOpen(true);
              return;
            }
          } catch {}
        }
        onDragEnd();
      }}
      className={cn(
        "group/card transition-colors",
        t.done && "opacity-75",
        isSelected && "border-[var(--accent)] ring-1 ring-[var(--accent)]",
        isDragging && "opacity-45 border-[var(--accent)]",
        subDropOver && "ring-2 ring-[var(--accent)] bg-[var(--accent-soft)]/30"
      )}
    >
      <div className="flex items-start gap-2.5">
        {!t.done && sortMode === "manual" && (
          <div className="flex items-center gap-0.5 shrink-0 pt-0.5">
            <span className="hidden md:flex p-1 text-[var(--mut)] opacity-0 group-hover/card:opacity-100 cursor-grab" title="Drag to reorder">
              <GripVertical size={13} />
            </span>
            <div className="flex flex-col md:hidden">
              <button type="button" disabled={idx === 0} onClick={() => onMove("up")} aria-label="Move task up" className="p-0.5 text-[var(--mut)] disabled:opacity-20">
                <ChevronUp size={12} />
              </button>
              <button type="button" disabled={idx === total - 1} onClick={() => onMove("down")} aria-label="Move task down" className="p-0.5 text-[var(--mut)] disabled:opacity-20">
                <ChevronDown size={12} />
              </button>
            </div>
          </div>
        )}

        {isSleep ? (
          <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] bg-indigo-500/15 text-indigo-400 mt-0.5">
            <Moon size={12} />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              triggerHaptic("medium");
              onToggle();
            }}
            aria-label={t.done ? `Reopen ${t.title}` : `Complete ${t.title}`}
            className="mt-0.5 flex h-[19px] w-[19px] shrink-0 items-center justify-center rounded-[6px] border-[1.75px] transition-colors cursor-pointer"
            style={{
              borderColor: t.done ? "var(--ok)" : PRIORITY_META[t.priority].color,
              background: t.done ? "var(--ok)" : "transparent",
            }}
          >
            {t.done && <Check size={11} strokeWidth={3} style={{ color: "var(--on-accent)" }} />}
          </button>
        )}

        <button type="button" onClick={onEdit} className="min-w-0 flex-1 text-left cursor-pointer">
          <div className="text-[14px] font-medium leading-snug text-[var(--text)] break-words">
            <AnimatedStrikethrough done={t.done}>
              {t.emoji ? <span className="mr-1.5">{t.emoji}</span> : null}
              {t.title}
            </AnimatedStrikethrough>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {t.done && (
            <button type="button" onClick={onToggle} aria-label={`Reopen ${t.title}`} className="p-1.5 rounded-[8px] text-[var(--mut)] hover:text-[var(--text)] hover:bg-[var(--panel2)] opacity-100 lg:opacity-0 group-hover/card:opacity-100 group-focus-within/card:opacity-100 transition-opacity cursor-pointer">
              <RotateCcw size={13} />
            </button>
          )}
          <button type="button" onClick={onEdit} aria-label={`Edit ${t.title}`} className="p-1.5 rounded-[8px] text-[var(--mut)] hover:text-[var(--text)] hover:bg-[var(--panel2)] opacity-100 lg:opacity-0 group-hover/card:opacity-100 group-focus-within/card:opacity-100 transition-opacity cursor-pointer">
            <Pencil size={13} />
          </button>
          {!t.done && !isSleep && !isLifeLogItem && (
            <button
              type="button"
              onClick={onFocus}
              aria-label={`Focus on ${t.title}`}
              className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--on-accent)] transition-colors cursor-pointer"
            >
              <Play size={12} fill="currentColor" />
            </button>
          )}
        </div>
      </div>

      {/* Metadata strip */}
      <div className="mt-2 ml-7 flex flex-wrap items-center gap-1.5 text-[10.5px] font-medium">
        {t.due && (
          <span className={cn("chip !py-0.5", overdue && "text-[var(--danger)] border-[var(--danger)]/40 font-semibold")}>
            <Calendar size={10} />
            {overdue ? "Overdue · " : t.due === today ? "Today" : fmtDayShort(t.due)}
            {t.dueTime ? ` · ${fmtTimeStr(t.dueTime, state.settings.timeFormat || "12h")}` : ""}
          </span>
        )}
        <span className="chip !py-0.5" style={{ color: PRIORITY_META[t.priority].color }}>
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: PRIORITY_META[t.priority].color }} />
          {PRIORITY_META[t.priority].label}
        </span>
        {proj && proj.id !== LIFE_LOG_PROJECT_ID && (
          <span className="chip !py-0.5">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: proj.color }} />
            {proj.name}
          </span>
        )}
        {t.tags.map((tag) => (
          <span key={tag} className="chip !py-0.5">#{tag}</span>
        ))}
        {t.recurrence && (
          <span className="chip !py-0.5 text-[var(--accent)]">
            <Repeat size={9} /> {describeRecurrence(t.recurrence)}
          </span>
        )}
        {(tracked > 0 || plannedMin > 0) && (
          <span className="chip !py-0.5 font-mono tabular-nums">
            <Clock size={10} /> {fmtDur(tracked)}
            {plannedMin > 0 ? ` / ${fmtDur(plannedMin)}` : ""}
          </span>
        )}
        {linkedNote && (
          <button type="button" onClick={() => onOpenNote(linkedNote.id)} className="chip !py-0.5 text-[var(--accent)] cursor-pointer">
            <FileText size={10} /> {linkedNote.title}
          </button>
        )}
        <button
          type="button"
          onClick={() => setChainOpen((v) => !v)}
          className="chip !py-0.5 cursor-pointer"
          aria-expanded={chainOpen}
        >
          <CheckSquare size={10} />
          {t.subtasks.length > 0 ? `${subDone}/${t.subtasks.length} steps` : "Subtasks"}
          {chainOpen ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
        </button>
        {!t.done && t.subtasks.some((s) => !s.done) && (
          <button
            type="button"
            onClick={() => onRerollSubtasks(t.id)}
            title="Move unfinished steps to Tomorrow"
            className="chip !py-0.5 cursor-pointer text-[var(--mut)] hover:text-[var(--accent)]"
          >
            <RotateCcw size={9} /> Re-roll
          </button>
        )}
        {t.done && t.doneAt && (
          <span className="text-[10.5px] font-mono tabular-nums text-[var(--ok)] ml-auto">
            Done {fmtDayShort(isoDate(new Date(t.doneAt)))} {fmtClock(t.doneAt)}
          </span>
        )}
      </div>

      {/* Inline CSS grid 0fr -> 1fr subtask accordion */}
      <div className={cn("grid transition-[grid-template-rows] duration-200 ease-out", chainOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
        <div className={cn(chainOpen && moveSubMenu ? "overflow-visible" : "overflow-hidden")}>
          <div className="mt-2.5 ml-7 pt-2 border-t border-[var(--line)]/60 flex flex-col gap-1">
            {t.subtasks.map((s, sIdx) => {
              const filteredTargets = openTargetTasks.filter(
                (cand) =>
                  cand.id !== t.id &&
                  (!moveSubQuery.trim() || cand.title.toLowerCase().includes(moveSubQuery.trim().toLowerCase()))
              );
              return (
                <div
                  key={s.id}
                  draggable={!t.done}
                  onDragStart={(e) => {
                    e.stopPropagation();
                    e.dataTransfer.setData(
                      "application/x-lifelog-subtask",
                      JSON.stringify({ type: "lifelog-subtask", fromTaskId: t.id, subtaskId: s.id })
                    );
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(e) => {
                    if (!t.done && e.dataTransfer.types.includes("application/x-lifelog-subtask")) {
                      e.preventDefault();
                      e.stopPropagation();
                    }
                  }}
                  onDrop={(e) => {
                    const raw = e.dataTransfer.getData("application/x-lifelog-subtask");
                    if (!raw || t.done) return;
                    e.preventDefault();
                    e.stopPropagation();
                    setSubDropOver(false);
                    try {
                      const payload = JSON.parse(raw) as { type?: string; fromTaskId?: string; subtaskId?: string };
                      if (payload.type === "lifelog-subtask" && payload.fromTaskId && payload.subtaskId) {
                        if (payload.fromTaskId === t.id) {
                          if (payload.subtaskId !== s.id) {
                            onReorderSubtask(t.id, payload.subtaskId, { targetSubId: s.id });
                          }
                        } else {
                          onMoveSubtask(payload.fromTaskId, payload.subtaskId, t.id);
                        }
                      }
                    } catch {}
                  }}
                  className="group relative flex items-center gap-2 rounded-[8px] px-1.5 py-1 hover:bg-[var(--panel2)]"
                >
                  {!t.done && (
                    <span className="hidden sm:inline-flex text-[var(--mut)] opacity-0 group-hover:opacity-60 cursor-grab shrink-0" title="Drag to reorder or drop onto another task">
                      <GripVertical size={11} />
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleSub(s.id)}
                    aria-label={`Toggle subtask ${s.title}`}
                    className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border cursor-pointer"
                    style={{ borderColor: s.done ? "var(--ok)" : "var(--line)", background: s.done ? "var(--ok)" : "transparent" }}
                  >
                    {s.done && <Check size={9} strokeWidth={3} style={{ color: "var(--on-accent)" }} />}
                  </button>
                  <span className={cn("flex-1 min-w-0 truncate text-[12.5px]", s.done && "line-through opacity-55")}>{s.title}</span>
                  {!t.done && (
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={sIdx === 0}
                        onClick={() => onReorderSubtask(t.id, s.id, "up")}
                        aria-label={`Move ${s.title} up`}
                        title="Move up"
                        className="p-1 text-[var(--mut)] hover:text-[var(--text)] rounded cursor-pointer disabled:opacity-20 opacity-70 sm:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                      >
                        <ChevronUp size={11} />
                      </button>
                      <button
                        type="button"
                        disabled={sIdx === t.subtasks.length - 1}
                        onClick={() => onReorderSubtask(t.id, s.id, "down")}
                        aria-label={`Move ${s.title} down`}
                        title="Move down"
                        className="p-1 text-[var(--mut)] hover:text-[var(--text)] rounded cursor-pointer disabled:opacity-20 opacity-70 sm:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                      >
                        <ChevronDown size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMoveSubQuery("");
                          setMoveSubMenu((cur) => (cur === s.id ? null : s.id));
                        }}
                        aria-label={`Move ${s.title} to another task`}
                        title="Move to task…"
                        className="p-1 text-[var(--mut)] hover:text-[var(--accent)] rounded cursor-pointer opacity-80 sm:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                      >
                        <ArrowRightLeft size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onPromoteSubtask(t.id, s.id)}
                        aria-label={`Promote ${s.title} to task`}
                        title="Promote to parent task"
                        className="p-1 text-[var(--mut)] hover:text-[var(--accent)] rounded cursor-pointer opacity-80 sm:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                      >
                        <ArrowUpRight size={11} />
                      </button>
                      {!s.done && (
                        <>
                          <button type="button" onClick={() => cycleSubEstimate(s.id)} className="chip !py-0 !px-1.5 text-[10px] font-mono cursor-pointer">
                            {s.estimateMin ? `${s.estimateMin}m` : "+est"}
                          </button>
                          {!isSleep && !isLifeLogItem && (
                            <>
                              <button type="button" onClick={() => onFocusSubtask(s.id)} aria-label={`Focus subtask ${s.title}`} className="p-1 text-[var(--accent)] hover:bg-[var(--panel)] rounded cursor-pointer">
                                <Play size={11} fill="currentColor" />
                              </button>
                              <button type="button" onClick={() => onScheduleSubtask(s.id, s.title, s.estimateMin)} aria-label={`Schedule subtask ${s.title}`} className="p-1 text-[var(--mut)] hover:text-[var(--text)] rounded cursor-pointer">
                                <CalendarPlus size={11} />
                              </button>
                            </>
                          )}
                        </>
                      )}
                      <button type="button" onClick={() => removeSub(s.id)} aria-label={`Delete subtask ${s.title}`} className="p-1 text-[var(--mut)] hover:text-[var(--danger)] rounded cursor-pointer opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
                        <Trash2 size={11} />
                      </button>
                    </div>
                  )}

                  {moveSubMenu === s.id && (
                    <div
                      className="absolute right-0 top-full z-40 mt-1 w-60 rounded-[10px] border border-[var(--line)] bg-[var(--surface-solid)] p-2 shadow-xl"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[var(--mut)]">Move to task…</span>
                        <button type="button" onClick={() => setMoveSubMenu(null)} className="text-[10px] text-[var(--mut)] hover:text-[var(--text)] cursor-pointer">
                          Esc
                        </button>
                      </div>
                      <input
                        type="text"
                        autoFocus
                        value={moveSubQuery}
                        onChange={(e) => setMoveSubQuery(e.target.value)}
                        onKeyDown={(e) => e.key === "Escape" && setMoveSubMenu(null)}
                        placeholder="Search open tasks…"
                        className="inp !py-1 !px-2 text-[11.5px] mb-1.5"
                      />
                      <div className="max-h-40 overflow-y-auto flex flex-col gap-0.5">
                        {filteredTargets.length === 0 ? (
                          <div className="px-2 py-2 text-[11px] text-[var(--mut)]">No matching tasks</div>
                        ) : (
                          filteredTargets.slice(0, 12).map((cand) => (
                            <button
                              key={cand.id}
                              type="button"
                              onClick={() => {
                                onMoveSubtask(t.id, s.id, cand.id);
                                setMoveSubMenu(null);
                              }}
                              className="w-full rounded-[7px] px-2 py-1.5 text-left text-[11.5px] text-[var(--text)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] truncate cursor-pointer"
                            >
                              {cand.emoji ? `${cand.emoji} ` : ""}{cand.title}
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {!t.done && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={newSub}
                  onChange={(e) => setNewSub(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addSub()}
                  placeholder="Add subtask step..."
                  className="inp !py-1 !px-2 text-[12px] flex-1"
                />
                {newSub.trim() && (
                  <ActionButton variant="secondary" size="sm" onClick={addSub}>
                    Add
                  </ActionButton>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </Surface>
  );
}
