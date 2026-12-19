import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Inbox,
  Layers,
  PanelLeft,
  Plus,
} from "lucide-react";
import { LIFE_LOG_PROJECT_ID, type Subtask, type Task, type Session } from "../types";
import { useApp } from "../store";
import {
  WEEKDAYS_SHORT,
  addDaysIso,
  fmtDateLong,
  fmtDayShort,
  fmtDur,
  isHabitScheduledOnDay,
  isoDate,
  listDates,
  parseIso,
  todayIso,
  trackedByDay,
  uid,
  weekStartIso,
} from "../utils/core";
import {
  columnFromClientX,
  computeOvernightSplit,
  minToTime,
  resolveBlockSliceMutation,
  timeToMin,
  yToSnappedMinutes,
  type CalendarColumnRect,
} from "../utils/calendarGeometry";
import { cn } from "../components/ui";
import { ActionButton, PageHeader, SlideDrawer, Surface } from "../ui/primitives";
import { SlidingPillTabs } from "../ui/MotionPrimitives";
import { EditSessionModal } from "../components/EditSessionModal";
import { QuickBlockSchedulerModal } from "../components/QuickBlockSchedulerModal";

type CalView = "schedule" | "day" | "3day" | "week" | "month";
const H0 = 0;
const H1 = 24;
const HOUR_H = 44;
const GRID_H = (H1 - H0) * HOUR_H;
const AUTO_SCROLL_EDGE_PX = 56;
const AUTO_SCROLL_MAX_PX = 14;
const DRAG_THRESHOLD_PX = 6;

export interface CalendarItem {
  id: string;
  taskId: string;
  blockId?: string;
  subtaskId?: string | null;
  sessionId?: string;
  title: string;
  label?: string;
  emoji?: string | null;
  projectId: string;
  date: string;
  time: string;
  durationMin: number;
  snoozed?: boolean;
  done?: boolean;
  isHabit?: boolean;
  isFocusSession?: boolean;
  pauses?: { at: number; resumeAt: number | null }[];
  isContinuation?: boolean;
  originalDate?: string;
  originalStartMin?: number;
  originalDurationMin?: number;
}

export interface PositionedCalendarItem extends CalendarItem {
  colIndex: number;
  numCols: number;
}

/**
 * Google Calendar-style overlapping column splitting algorithm.
 */
export function layoutOverlappingBlocks(items: CalendarItem[]): PositionedCalendarItem[] {
  if (items.length === 0) return [];

  const sorted = [...items].sort((a, b) => {
    const startA = timeToMin(a.time ?? "09:00");
    const startB = timeToMin(b.time ?? "09:00");
    if (startA !== startB) return startA - startB;
    return (b.durationMin || 60) - (a.durationMin || 60);
  });

  const clusters: CalendarItem[][] = [];
  let currentCluster: CalendarItem[] = [];
  let clusterEnd = -1;

  for (const item of sorted) {
    const itemStart = timeToMin(item.time ?? "09:00");
    const itemEnd = itemStart + (item.durationMin || 60);

    if (currentCluster.length === 0) {
      currentCluster.push(item);
      clusterEnd = itemEnd;
    } else if (itemStart < clusterEnd) {
      currentCluster.push(item);
      clusterEnd = Math.max(clusterEnd, itemEnd);
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterEnd = itemEnd;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  const result: PositionedCalendarItem[] = [];

  for (const cluster of clusters) {
    const colEndTimes: number[] = [];
    const clusterPositions: { item: CalendarItem; colIndex: number }[] = [];

    for (const item of cluster) {
      const itemStart = timeToMin(item.time ?? "09:00");
      const itemEnd = itemStart + (item.durationMin || 60);

      let placedCol = -1;
      for (let c = 0; c < colEndTimes.length; c++) {
        if (colEndTimes[c] <= itemStart) {
          placedCol = c;
          colEndTimes[c] = itemEnd;
          break;
        }
      }

      if (placedCol === -1) {
        placedCol = colEndTimes.length;
        colEndTimes.push(itemEnd);
      }

      clusterPositions.push({ item, colIndex: placedCol });
    }

    const numCols = Math.max(1, colEndTimes.length);
    for (const pos of clusterPositions) {
      result.push({
        ...pos.item,
        colIndex: pos.colIndex,
        numCols,
      });
    }
  }

  return result;
}

export interface UnscheduledItem {
  taskId: string;
  blockId?: string;
  title: string;
  label?: string;
  durationMin: number;
  emoji?: string | null;
  projectId: string;
  date?: string | null;
  subtasks?: Subtask[];
}

interface DragSession {
  mode: "move" | "resize-top" | "resize-bottom" | "create";
  source: "block" | "all-day" | "tray-task" | "tray-subtask" | "grid";
  targetItemId?: string;
  taskId: string;
  blockId?: string;
  subtaskId?: string;
  label?: string;
  title: string;
  emoji?: string | null;
  projectId: string;
  isHabit: boolean;
  isContinuation: boolean;
  originalDate: string;
  originalStartMin: number;
  originalDurationMin: number;
  sliceStartMin: number;
  sliceDurMin: number;
  pointerStartX: number;
  pointerStartY: number;
  grabOffsetY: number;
  lastClientX: number;
  lastClientY: number;
  currentDate: string | null;
  currentStartMin: number;
  currentDur: number;
  currentZone: "grid" | "all-day" | "tray" | "month-cell" | null;
  hasMoved: boolean;
}

interface DragPreviewState {
  mode: DragSession["mode"];
  source: DragSession["source"];
  targetItemId?: string;
  title: string;
  emoji?: string | null;
  projectId: string;
  isHabit: boolean;
  currentDate: string | null;
  currentStartMin: number;
  currentDur: number;
  currentZone: DragSession["currentZone"];
  clientX: number;
  clientY: number;
}

export function CalendarView() {
  const app = useApp();
  const { state, set, openTaskDialog, toast, requestFocus } = app;
  const [view, setView] = useState<CalView>("schedule");
  const [anchor, setAnchor] = useState(todayIso());
  const [selectedDay, setSelectedDay] = useState(todayIso());
  const [trayOpen, setTrayOpen] = useState(false);
  const [railOpen, setRailOpen] = useState(true);
  const [railFilter, setRailFilter] = useState("");
  const [expandedAllDay, setExpandedAllDay] = useState<string | null>(null);

  const dragRef = useRef<DragSession | null>(null);
  const [activeDragPreview, setActiveDragPreview] = useState<DragPreviewState | null>(null);
  const autoScrollRafRef = useRef<number | null>(null);
  const justInteractedRef = useRef(false);

  const [editingSession, setEditingSession] = useState<Session | null>(null);
  const [quickBlockModal, setQuickBlockModal] = useState<{
    open: boolean;
    date: string;
    time: string;
    durationMin: number;
  } | null>(null);

  const timelineScrollerRef = useRef<HTMLDivElement>(null);

  const today = todayIso();
  const [nowMin, setNowMin] = useState(() => new Date().getHours() * 60 + new Date().getMinutes());

  useEffect(() => {
    const t = setInterval(
      () => setNowMin(new Date().getHours() * 60 + new Date().getMinutes()),
      30000
    );
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (timelineScrollerRef.current) {
      const targetHour = Math.max(0, Math.min(20, Math.floor(nowMin / 60) - 1));
      timelineScrollerRef.current.scrollTop = targetHour * HOUR_H;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (app.view !== "calendar") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "t" || e.key === "T") {
        e.preventDefault();
        const nowIso = todayIso();
        setAnchor(nowIso);
        setSelectedDay(nowIso);
      } else if (e.key === "d" || e.key === "D") {
        e.preventDefault();
        setView("day");
      } else if (e.key === "w" || e.key === "W") {
        e.preventDefault();
        setView("week");
      } else if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        setView("month");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [app.view]);

  const stopAutoScroll = useCallback(() => {
    if (autoScrollRafRef.current !== null) {
      cancelAnimationFrame(autoScrollRafRef.current);
      autoScrollRafRef.current = null;
    }
  }, []);

  const hitTestAndUpdateDrag = useCallback((session: DragSession, clientX: number, clientY: number) => {
    session.lastClientX = clientX;
    session.lastClientY = clientY;

    const dx = clientX - session.pointerStartX;
    const dy = clientY - session.pointerStartY;
    if (!session.hasMoved && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
      session.hasMoved = true;
    }
    if (!session.hasMoved) return;

    if (session.mode === "create") {
      const colEl = document.querySelector<HTMLElement>(`[data-day-iso="${session.originalDate}"]`);
      if (colEl) {
        const rect = colEl.getBoundingClientRect();
        const curMin = yToSnappedMinutes(clientY, rect.top, 0, HOUR_H, H0, 15);
        const start = Math.min(session.originalStartMin, curMin);
        const end = Math.max(session.originalStartMin + 15, curMin + 15);
        session.currentDate = session.originalDate;
        session.currentStartMin = start;
        session.currentDur = Math.max(15, end - start);
        session.currentZone = "grid";
      }
      setActiveDragPreview({
        mode: session.mode,
        source: session.source,
        targetItemId: session.targetItemId,
        title: session.title,
        emoji: session.emoji,
        projectId: session.projectId,
        isHabit: session.isHabit,
        currentDate: session.currentDate,
        currentStartMin: session.currentStartMin,
        currentDur: session.currentDur,
        currentZone: session.currentZone,
        clientX,
        clientY,
      });
      return;
    }

    if (session.mode === "resize-bottom" || session.mode === "resize-top") {
      const deltaY = clientY - session.pointerStartY;
      const deltaMin = Math.round(((deltaY / HOUR_H) * 60) / 15) * 15;
      if (session.mode === "resize-bottom") {
        session.currentDur = Math.min(1440, Math.max(15, session.sliceDurMin + deltaMin));
      } else if (!session.isContinuation) {
        const endMin = session.sliceStartMin + session.sliceDurMin;
        const nextStart = Math.max(0, Math.min(endMin - 15, session.sliceStartMin + deltaMin));
        session.currentStartMin = nextStart;
        session.currentDur = Math.max(15, endMin - nextStart);
      }
      session.currentZone = "grid";
      setActiveDragPreview({
        mode: session.mode,
        source: session.source,
        targetItemId: session.targetItemId,
        title: session.title,
        emoji: session.emoji,
        projectId: session.projectId,
        isHabit: session.isHabit,
        currentDate: session.currentDate,
        currentStartMin: session.currentStartMin,
        currentDur: session.currentDur,
        currentZone: "grid",
        clientX,
        clientY,
      });
      return;
    }

    // Move mode: hit-test Tray, All-Day row, Grid columns, or Month cells
    let matchedZone: DragSession["currentZone"] = null;
    let matchedIso: string | null = session.currentDate;
    let matchedStartMin = session.currentStartMin;

    // 1. Check Tray
    const trayEl = document.querySelector<HTMLElement>("[data-calendar-tray]");
    if (trayEl && session.source !== "tray-task" && session.source !== "tray-subtask") {
      const tr = trayEl.getBoundingClientRect();
      if (clientX >= tr.left && clientX <= tr.right && clientY >= tr.top && clientY <= tr.bottom) {
        matchedZone = "tray";
      }
    }

    // 2. Check All-Day cells
    if (!matchedZone) {
      const allDayEls = Array.from(document.querySelectorAll<HTMLElement>("[data-allday-iso]"));
      for (const el of allDayEls) {
        const r = el.getBoundingClientRect();
        if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
          matchedZone = "all-day";
          matchedIso = el.dataset.alldayIso || matchedIso;
          break;
        }
      }
    }

    // 3. Check Grid Day columns
    if (!matchedZone) {
      const colEls = Array.from(document.querySelectorAll<HTMLElement>("[data-day-iso]"));
      if (colEls.length > 0) {
        const rects: CalendarColumnRect[] = colEls.map((el) => {
          const r = el.getBoundingClientRect();
          return { iso: el.dataset.dayIso || "", left: r.left, right: r.right };
        });
        const colIso = columnFromClientX(clientX, rects);
        const gridBoundsTop = colEls[0].getBoundingClientRect().top;
        const gridBoundsBottom = colEls[0].getBoundingClientRect().bottom;
        const scrollerRect = timelineScrollerRef.current?.getBoundingClientRect();
        const inVerticalGrid = scrollerRect
          ? clientY >= scrollerRect.top && clientY <= scrollerRect.bottom
          : clientY >= gridBoundsTop && clientY <= gridBoundsBottom;

        if (colIso && inVerticalGrid) {
          const targetCol = colEls.find((el) => el.dataset.dayIso === colIso);
          if (targetCol) {
            const colRect = targetCol.getBoundingClientRect();
            const adjustedY = clientY - session.grabOffsetY;
            matchedStartMin = yToSnappedMinutes(adjustedY, colRect.top, 0, HOUR_H, H0, 15);
            matchedIso = colIso;
            matchedZone = "grid";
          }
        }
      }
    }

    // 4. Check Month cells
    if (!matchedZone) {
      const monthEls = Array.from(document.querySelectorAll<HTMLElement>("[data-month-iso]"));
      for (const el of monthEls) {
        const r = el.getBoundingClientRect();
        if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
          matchedZone = "month-cell";
          matchedIso = el.dataset.monthIso || matchedIso;
          break;
        }
      }
    }

    session.currentZone = matchedZone;
    session.currentDate = matchedIso;
    session.currentStartMin = matchedStartMin;

    setActiveDragPreview({
      mode: session.mode,
      source: session.source,
      targetItemId: session.targetItemId,
      title: session.title,
      emoji: session.emoji,
      projectId: session.projectId,
      isHabit: session.isHabit,
      currentDate: session.currentDate,
      currentStartMin: session.currentStartMin,
      currentDur: session.currentDur,
      currentZone: session.currentZone,
      clientX,
      clientY,
    });
  }, []);

  const commitDragSession = useCallback(
    (session: DragSession) => {
      if (!session.hasMoved) {
        if (session.mode === "create" && session.source === "grid") {
          setQuickBlockModal({
            open: true,
            date: session.originalDate,
            time: minToTime(session.originalStartMin),
            durationMin: 60,
          });
        }
        return;
      }

      justInteractedRef.current = true;
      setTimeout(() => {
        justInteractedRef.current = false;
      }, 140);

      if (session.mode === "create") {
        setQuickBlockModal({
          open: true,
          date: session.currentDate || session.originalDate,
          time: minToTime(session.currentStartMin),
          durationMin: Math.max(15, session.currentDur),
        });
        return;
      }

      // Drop back to Unscheduled Tray
      if (session.currentZone === "tray") {
        if (session.isHabit) {
          set((s) => ({
            ...s,
            habits: s.habits.map((h) => (h.id === session.taskId ? { ...h, time: undefined } : h)),
          }));
          toast(`Removed scheduled time from habit “${session.title}”`, "ok");
          return;
        }
        set((s) => ({
          ...s,
          tasks: s.tasks.map((t) => {
            if (t.id !== session.taskId) return t;
            if (session.blockId && t.timeBlocks) {
              return {
                ...t,
                timeBlocks: t.timeBlocks.map((b) =>
                  b.id === session.blockId ? { ...b, date: null, time: null } : b
                ),
              };
            }
            return { ...t, dueTime: null };
          }),
        }));
        toast(`Unscheduled “${session.title}” · returned to tray`, "ok");
        return;
      }

      if (!session.currentZone || !session.currentDate) return;

      // Dragging a Subtask from Tray onto Grid/All-Day/Month
      if (session.source === "tray-subtask" && session.subtaskId) {
        const dropTime = session.currentZone === "grid" ? minToTime(session.currentStartMin) : null;
        const dropDur = session.originalDurationMin || 30;
        const targetDate = session.currentDate;
        set((s) => ({
          ...s,
          tasks: s.tasks.map((t) => {
            if (t.id !== session.taskId) return t;
            const nextBlock = {
              id: uid(),
              date: targetDate,
              time: dropTime,
              durationMin: dropDur,
              label: session.label || session.title,
              subtaskId: session.subtaskId,
              done: false,
              doneAt: null,
            };
            return {
              ...t,
              timeBlocks: [...(t.timeBlocks ?? []), nextBlock],
            };
          }),
        }));
        toast(
          `Scheduled subtask “${session.label || session.title}” · ${fmtDayShort(targetDate)}${
            dropTime ? ` at ${dropTime}` : " (All Day)"
          }`,
          "ok"
        );
        return;
      }

      // Drop onto All-Day or Month cell
      if (session.currentZone === "all-day" || session.currentZone === "month-cell") {
        const targetDate = session.currentDate;
        if (session.isHabit) {
          set((s) => ({
            ...s,
            habits: s.habits.map((h) => (h.id === session.taskId ? { ...h, time: undefined } : h)),
          }));
          toast(`Moved habit “${session.title}” to All-Day`, "ok");
          return;
        }
        set((s) => ({
          ...s,
          tasks: s.tasks.map((t) => {
            if (t.id !== session.taskId) return t;
            if (session.blockId && t.timeBlocks) {
              return {
                ...t,
                timeBlocks: t.timeBlocks.map((b) =>
                  b.id === session.blockId ? { ...b, date: targetDate, time: null } : b
                ),
              };
            }
            return { ...t, due: targetDate, dueTime: null };
          }),
        }));
        toast(`Moved “${session.title}” · ${fmtDayShort(targetDate)} (All Day)`, "ok");
        return;
      }

      // Grid move / resize (respects overnight continuation slices cleanly!)
      const mutation = resolveBlockSliceMutation({
        mode: session.mode,
        isContinuation: session.isContinuation,
        originalDate: session.originalDate,
        originalStartMin: session.originalStartMin,
        originalDurationMin: session.originalDurationMin,
        targetDate: session.currentDate,
        targetStartMin: session.currentStartMin,
        targetSliceDur: session.currentDur,
      });

      if (session.isHabit) {
        set((s) => ({
          ...s,
          habits: s.habits.map((h) =>
            h.id === session.taskId
              ? {
                  ...h,
                  time: mutation.time,
                  durationMin:
                    session.mode === "move"
                      ? h.durationMin ?? 30
                      : Math.max(15, Math.min(240, mutation.durationMin)),
                }
              : h
          ),
        }));
        toast(
          session.mode === "move"
            ? `Scheduled habit “${session.title}” at ${mutation.time}`
            : `Updated habit duration to ${fmtDur(mutation.durationMin)}`,
          "ok"
        );
        return;
      }

      set((s) => ({
        ...s,
        tasks: s.tasks.map((t) => {
          if (t.id !== session.taskId) return t;
          if (session.blockId && t.timeBlocks) {
            return {
              ...t,
              timeBlocks: t.timeBlocks.map((b) =>
                b.id === session.blockId
                  ? {
                      ...b,
                      date: mutation.date,
                      time: mutation.time,
                      durationMin: mutation.durationMin,
                    }
                  : b
              ),
            };
          }
          return {
            ...t,
            due: mutation.date,
            dueTime: mutation.time,
            durationMin: mutation.durationMin,
          };
        }),
      }));

      toast(
        session.mode === "move"
          ? `Scheduled “${session.title}” · ${fmtDayShort(mutation.date)} at ${mutation.time}`
          : `Updated duration to ${fmtDur(mutation.durationMin)} (${mutation.time})`,
        "ok"
      );
    },
    [set, toast]
  );

  const startPointerSession = useCallback(
    (e: React.PointerEvent, session: DragSession) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.stopPropagation();
      try {
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      } catch {}

      dragRef.current = session;

      const tickAutoScroll = () => {
        const cur = dragRef.current;
        const scroller = timelineScrollerRef.current;
        if (!cur || !scroller || !cur.hasMoved) {
          autoScrollRafRef.current = null;
          return;
        }
        const rect = scroller.getBoundingClientRect();
        let scrollDelta = 0;
        if (cur.lastClientY < rect.top + AUTO_SCROLL_EDGE_PX) {
          const ratio = Math.max(0, (rect.top + AUTO_SCROLL_EDGE_PX - cur.lastClientY) / AUTO_SCROLL_EDGE_PX);
          scrollDelta = -Math.ceil(ratio * AUTO_SCROLL_MAX_PX);
        } else if (cur.lastClientY > rect.bottom - AUTO_SCROLL_EDGE_PX) {
          const ratio = Math.max(0, (cur.lastClientY - (rect.bottom - AUTO_SCROLL_EDGE_PX)) / AUTO_SCROLL_EDGE_PX);
          scrollDelta = Math.ceil(ratio * AUTO_SCROLL_MAX_PX);
        }
        if (scrollDelta !== 0) {
          scroller.scrollTop += scrollDelta;
          hitTestAndUpdateDrag(cur, cur.lastClientX, cur.lastClientY);
        }
        autoScrollRafRef.current = requestAnimationFrame(tickAutoScroll);
      };

      const onMove = (ev: PointerEvent) => {
        const cur = dragRef.current;
        if (!cur) return;
        hitTestAndUpdateDrag(cur, ev.clientX, ev.clientY);
        if (cur.hasMoved && autoScrollRafRef.current === null && timelineScrollerRef.current) {
          autoScrollRafRef.current = requestAnimationFrame(tickAutoScroll);
        }
      };

      const cleanup = () => {
        stopAutoScroll();
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onCancel);
        window.removeEventListener("keydown", onKeyDown);
        dragRef.current = null;
        setActiveDragPreview(null);
      };

      const onUp = (ev: PointerEvent) => {
        const cur = dragRef.current;
        if (cur) {
          if (cur.hasMoved) {
            hitTestAndUpdateDrag(cur, ev.clientX, ev.clientY);
          }
          commitDragSession(cur);
        }
        cleanup();
      };

      const onCancel = () => {
        cleanup();
      };

      const onKeyDown = (ev: KeyboardEvent) => {
        if (ev.key === "Escape") {
          ev.preventDefault();
          justInteractedRef.current = true;
          setTimeout(() => {
            justInteractedRef.current = false;
          }, 120);
          cleanup();
        }
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onCancel);
      window.addEventListener("keydown", onKeyDown);
    },
    [commitDragSession, hitTestAndUpdateDrag, stopAutoScroll]
  );

  // Quick Block Scheduler handlers
  const handleAssignBacklogTask = (task: Task) => {
    if (!quickBlockModal) return;
    const { date, time, durationMin } = quickBlockModal;

    set((s) => ({
      ...s,
      tasks: s.tasks.map((t) =>
        t.id === task.id
          ? {
              ...t,
              due: date,
              dueTime: time,
              durationMin,
            }
          : t
      ),
    }));
    toast(`Scheduled “${task.title}” · ${fmtDayShort(date)} at ${time}`, "ok");
  };

  const handleCreateAndScheduleNewTask = (title: string, projectId: string) => {
    if (!quickBlockModal) return;
    const { date, time, durationMin } = quickBlockModal;
    const newId = `t-${Date.now()}`;

    const newTask: Task = {
      id: newId,
      title,
      projectId,
      notes: "",
      emoji: null,
      priority: "medium",
      tags: [],
      estimateMin: durationMin,
      due: date,
      dueTime: time,
      durationMin,
      snoozedUntil: null,
      done: false,
      doneAt: null,
      createdAt: Date.now(),
      subtasks: [],
      recurrence: null,
      completions: [],
      privateNote: null,
    };

    set((s) => ({
      ...s,
      tasks: [newTask, ...s.tasks],
    }));
    toast(`Created and scheduled “${title}” at ${time}`, "ok");
  };

  const handleStartFocusFromBlock = (title: string, projectId: string) => {
    if (!quickBlockModal) return;
    const { durationMin } = quickBlockModal;
    const newId = `t-${Date.now()}`;
    const newTask: Task = {
      id: newId,
      title,
      projectId,
      notes: "",
      emoji: null,
      priority: "high",
      tags: [],
      estimateMin: durationMin,
      due: todayIso(),
      dueTime: minToTime(new Date().getHours() * 60 + new Date().getMinutes()),
      durationMin,
      snoozedUntil: null,
      done: false,
      doneAt: null,
      createdAt: Date.now(),
      subtasks: [],
      recurrence: null,
      completions: [],
      privateNote: null,
    };

    set((s) => ({
      ...s,
      tasks: [newTask, ...s.tasks],
    }));
    requestFocus(newId);
    toast(`Started focus session for “${title}”! ⚡`, "ok");
  };

  // Compute view date arrays first
  const days: string[] = useMemo(() => {
    if (view === "day") return [anchor];
    if (view === "3day") return listDates(anchor, addDaysIso(anchor, 2));
    if (view === "week")
      return listDates(weekStartIso(anchor), addDaysIso(weekStartIso(anchor), 6));
    return [];
  }, [view, anchor]);

  const monthCells = useMemo(() => {
    if (view !== "month") return [];
    const d = parseIso(anchor);
    const first = isoDate(new Date(d.getFullYear(), d.getMonth(), 1));
    const start = weekStartIso(first);
    return listDates(start, addDaysIso(start, 41));
  }, [view, anchor]);

  const scheduleDays = useMemo(() => {
    if (view !== "schedule") return [];
    return listDates(anchor, addDaysIso(anchor, 13));
  }, [view, anchor]);

  const allVisibleDates = useMemo(() => {
    const dateSet = new Set<string>([todayIso(), anchor]);
    for (const d of days) dateSet.add(d);
    for (const d of scheduleDays) dateSet.add(d);
    for (const d of monthCells) dateSet.add(d);
    return Array.from(dateSet);
  }, [days, scheduleDays, monthCells, anchor]);

  const tracked = useMemo(() => trackedByDay(state.sessions), [state.sessions]);

  // Flatten tasks, multi-blocks, habits (T-21!), and focus sessions into timed items vs all-day items
  const { blocksByDay, allDayByDay } = useMemo(() => {
    const timedMap = new Map<string, CalendarItem[]>();
    const allDayMap = new Map<string, CalendarItem[]>();

    const addBlockWithOvernightSplit = (item: CalendarItem) => {
      const slices = computeOvernightSplit(item);
      for (const slice of slices) {
        const arr = timedMap.get(slice.date) ?? [];
        arr.push({
          ...item,
          id: slice.id,
          date: slice.date,
          time: minToTime(slice.startMin),
          durationMin: slice.durationMin,
          label: slice.label,
          isContinuation: slice.isContinuation,
          originalDate: slice.originalDate,
          originalStartMin: slice.originalStartMin,
          originalDurationMin: slice.originalDurationMin,
        });
        timedMap.set(slice.date, arr);
      }
    };

    // 1. Process tasks
    for (const t of state.tasks) {
      if (state.settings.showLifeLogProject === false && t.projectId === LIFE_LOG_PROJECT_ID) continue;
      if (t.timeBlocks && t.timeBlocks.length > 0) {
        for (const b of t.timeBlocks) {
          if (!b.date) continue;
          const isDone = !!b.done || !!t.done;
          if (b.time) {
            addBlockWithOvernightSplit({
              id: `b-${b.id}`,
              taskId: t.id,
              blockId: b.id,
              subtaskId: b.subtaskId ?? null,
              title: t.title,
              label: b.label || "Block",
              emoji: t.emoji,
              projectId: t.projectId,
              date: b.date,
              time: b.time,
              durationMin: b.durationMin || 60,
              snoozed: !!t.snoozedUntil && t.snoozedUntil > Date.now(),
              done: isDone,
            });
          } else {
            const arr = allDayMap.get(b.date) ?? [];
            arr.push({
              id: `b-${b.id}`,
              taskId: t.id,
              blockId: b.id,
              subtaskId: b.subtaskId ?? null,
              title: t.title,
              label: b.label || "All Day",
              emoji: t.emoji,
              projectId: t.projectId,
              date: b.date,
              time: "",
              durationMin: 0,
              done: isDone,
            });
            allDayMap.set(b.date, arr);
          }
        }
      } else {
        if (!t.due) continue;
        if (t.dueTime) {
          addBlockWithOvernightSplit({
            id: `t-${t.id}`,
            taskId: t.id,
            title: t.title,
            emoji: t.emoji,
            projectId: t.projectId,
            date: t.due,
            time: t.dueTime,
            durationMin: t.durationMin || 60,
            snoozed: !!t.snoozedUntil && t.snoozedUntil > Date.now(),
            done: !!t.done,
          });
        } else {
          const arr = allDayMap.get(t.due) ?? [];
          arr.push({
            id: `t-${t.id}`,
            taskId: t.id,
            title: t.title,
            emoji: t.emoji,
            projectId: t.projectId,
            date: t.due,
            time: "",
            durationMin: 0,
            done: !!t.done,
          });
          allDayMap.set(t.due, arr);
        }
      }
    }

    // 2. Habits: only on scheduled days, placed on timeline if `h.time` is set with `h.durationMin ?? 30`
    const sortedHabits = [...state.habits]
      .filter((h) => !h.archived)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    sortedHabits.forEach((h) => {
      const hDur = Math.max(15, h.durationMin ?? 30);
      for (const d of allVisibleDates) {
        if (!isHabitScheduledOnDay(h, d)) continue;
        const isDone = h.completions.includes(d);
        if (h.time) {
          addBlockWithOvernightSplit({
            id: `h-${h.id}-${d}`,
            taskId: h.id,
            title: h.name,
            label: "Habit",
            emoji: h.emoji,
            projectId: h.linkedProjectId || "habits-stream",
            date: d,
            time: h.time,
            durationMin: hDur,
            done: isDone,
            isHabit: true,
          });
        } else {
          const arr = allDayMap.get(d) ?? [];
          arr.push({
            id: `h-${h.id}-${d}`,
            taskId: h.id,
            title: h.name,
            label: "Habit",
            emoji: h.emoji,
            projectId: h.linkedProjectId || "habits-stream",
            date: d,
            time: "",
            durationMin: hDur,
            done: isDone,
            isHabit: true,
          });
          allDayMap.set(d, arr);
        }
      }
    });

    // 3. Executed Focus Sessions & Pauses onto Timeline
    for (const sess of state.sessions) {
      if (sess.mode === "break" || !sess.startedAt) continue;
      const sDate = isoDate(new Date(sess.startedAt));
      const startD = new Date(sess.startedAt);
      const endD = sess.endedAt ? new Date(sess.endedAt) : new Date(sess.startedAt + 25 * 60000);
      const sStartMin = startD.getHours() * 60 + startD.getMinutes();
      const sDurationMin = Math.max(15, Math.round(((sess.endedAt || endD.getTime()) - sess.startedAt) / 60000));
      const t = state.tasks.find((x) => x.id === sess.taskId);

      const item: CalendarItem = {
        id: `sess-${sess.id}`,
        taskId: sess.taskId || "focus",
        sessionId: sess.id,
        title: t?.title || "Focus Session",
        label: sess.mode === "pomodoro" ? "Pomodoro" : sess.mode === "countdown" ? "Countdown" : "Flow",
        emoji: t?.emoji || "⚡",
        projectId: t?.projectId || "quick-focus",
        date: sDate,
        time: minToTime(sStartMin),
        durationMin: sDurationMin,
        done: sess.status !== "running",
        isFocusSession: true,
        pauses: sess.pauses,
      };

      const arr = timedMap.get(sDate) ?? [];
      const sEndMin = sStartMin + sDurationMin;
      const matchIdx = arr.findIndex(
        (existing) =>
          !existing.isFocusSession &&
          existing.taskId === sess.taskId &&
          timeToMin(existing.time ?? "09:00") < sEndMin &&
          timeToMin(existing.time ?? "09:00") + (existing.durationMin || 60) > sStartMin
      );

      if (matchIdx >= 0) {
        arr[matchIdx] = item;
      } else {
        addBlockWithOvernightSplit(item);
      }
    }

    for (const arr of timedMap.values()) {
      arr.sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
    }
    return { blocksByDay: timedMap, allDayByDay: allDayMap };
  }, [state.tasks, state.habits, state.sessions, state.settings.showLifeLogProject, allVisibleDates]);

  const navigate = (dir: -1 | 1) => {
    if (view === "month") {
      const d = parseIso(anchor);
      const newAnchor = isoDate(new Date(d.getFullYear(), d.getMonth() + dir, 1));
      setAnchor(newAnchor);
      setSelectedDay(newAnchor);
    } else if (view === "schedule") {
      setAnchor(addDaysIso(anchor, dir * 7));
    } else if (view === "3day") {
      setAnchor(addDaysIso(anchor, dir * 3));
    } else if (view === "week") {
      setAnchor(addDaysIso(anchor, dir * 7));
    } else {
      setAnchor(addDaysIso(anchor, dir));
    }
  };

  const isTodayActive = useMemo(() => {
    if (view === "day") return anchor === today;
    if (view === "3day") return days.includes(today);
    if (view === "week") return days.includes(today);
    if (view === "month") {
      const [ay, am] = anchor.split("-").map(Number);
      const [ty, tm] = today.split("-").map(Number);
      return ay === ty && am === tm;
    }
    if (view === "schedule") return scheduleDays.includes(today);
    return false;
  }, [view, anchor, today, days, scheduleDays]);

  const label = useMemo(() => {
    const parse = (s: string) => {
      const [y, m, d] = s.split("-").map(Number);
      return new Date(y, m - 1, d);
    };
    const weekdaysShort = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const daysFull = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const months = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ];
    const monthsShort = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    ];

    if (view === "month") {
      const d = parse(anchor);
      return `${months[d.getMonth()]} ${d.getFullYear()}`;
    }
    if (view === "day") {
      const d = parse(anchor);
      return `${daysFull[d.getDay()]}, ${d.getDate()} ${monthsShort[d.getMonth()]} ${d.getFullYear()}`;
    }
    if (view === "3day") {
      const start = parse(anchor);
      const end = parse(addDaysIso(anchor, 2));
      if (start.getFullYear() !== end.getFullYear()) {
        return `${weekdaysShort[start.getDay()]} ${start.getDate()} ${monthsShort[start.getMonth()]} ${start.getFullYear()} — ${weekdaysShort[end.getDay()]} ${end.getDate()} ${monthsShort[end.getMonth()]} ${end.getFullYear()}`;
      }
      return `${weekdaysShort[start.getDay()]} ${start.getDate()} ${monthsShort[start.getMonth()]} — ${weekdaysShort[end.getDay()]} ${end.getDate()} ${monthsShort[end.getMonth()]} ${start.getFullYear()}`;
    }
    if (view === "week") {
      const startIso = weekStartIso(anchor);
      const start = parse(startIso);
      const end = parse(addDaysIso(startIso, 6));
      if (start.getFullYear() !== end.getFullYear()) {
        return `${weekdaysShort[start.getDay()]} ${start.getDate()} ${monthsShort[start.getMonth()]} ${start.getFullYear()} — ${weekdaysShort[end.getDay()]} ${end.getDate()} ${monthsShort[end.getMonth()]} ${end.getFullYear()}`;
      }
      return `${weekdaysShort[start.getDay()]} ${start.getDate()} ${monthsShort[start.getMonth()]} — ${weekdaysShort[end.getDay()]} ${end.getDate()} ${monthsShort[end.getMonth()]} ${start.getFullYear()}`;
    }
    if (view === "schedule") {
      const start = parse(anchor);
      const end = parse(addDaysIso(anchor, 13));
      if (start.getFullYear() !== end.getFullYear()) {
        return `${start.getDate()} ${monthsShort[start.getMonth()]} ${start.getFullYear()} — ${end.getDate()} ${monthsShort[end.getMonth()]} ${end.getFullYear()}`;
      }
      return `${start.getDate()} ${monthsShort[start.getMonth()]} — ${end.getDate()} ${monthsShort[end.getMonth()]} ${start.getFullYear()}`;
    }
    return anchor;
  }, [view, anchor]);

  const unscheduled = useMemo<UnscheduledItem[]>(() => {
    const list: UnscheduledItem[] = [];

    for (const t of state.tasks) {
      if (state.settings.showLifeLogProject === false && t.projectId === LIFE_LOG_PROJECT_ID) continue;
      if (t.done || (t.snoozedUntil && t.snoozedUntil > Date.now())) continue;

      const openSubtasks = t.subtasks.filter((st) => !st.done);

      if (t.timeBlocks && t.timeBlocks.length > 0) {
        for (const b of t.timeBlocks) {
          if ((!b.date || !b.time) && !b.done) {
            list.push({
              taskId: t.id,
              blockId: b.id,
              title: t.title,
              label: b.label || "Block",
              durationMin: b.durationMin || 60,
              emoji: t.emoji,
              projectId: t.projectId,
              date: b.date,
              subtasks: openSubtasks,
            });
          }
        }
      } else {
        if (!t.due || !t.dueTime) {
          list.push({
            taskId: t.id,
            title: t.title,
            durationMin: t.durationMin || 60,
            emoji: t.emoji,
            projectId: t.projectId,
            date: t.due,
            subtasks: openSubtasks,
          });
        }
      }
    }
    return list;
  }, [state.tasks, state.settings.showLifeLogProject]);

  const toggleHabitCompletion = (habitId: string, dateIso: string) => {
    const habit = state.habits.find((h) => h.id === habitId);
    if (!habit) return;
    const has = habit.completions.includes(dateIso);
    set((s) => ({
      ...s,
      habits: s.habits.map((h) =>
        h.id === habit.id
          ? {
              ...h,
              completions: has
                ? h.completions.filter((d) => d !== dateIso)
                : [...h.completions, dateIso],
            }
          : h
      ),
    }));
    toast(
      has ? `Unchecked habit “${habit.name}”` : `Completed habit “${habit.name}”!`,
      "ok"
    );
  };

  const busyNow = (() => {
    const list = blocksByDay.get(today) ?? [];
    return list.find(
      (b) =>
        nowMin >= timeToMin(b.time ?? "") && nowMin < timeToMin(b.time ?? "") + b.durationMin
    );
  })();

  const todayPlannedMin = useMemo(() => {
    const list = blocksByDay.get(today) ?? [];
    return list.reduce((sum, b) => sum + (b.durationMin || 0), 0);
  }, [blocksByDay, today]);

  const todayLoggedMin = useMemo(() => {
    return Math.round(trackedByDay(state.sessions).get(today) ?? 0);
  }, [state.sessions, today]);

  const overdueTasks = useMemo(() => {
    return state.tasks.filter(
      (t) =>
        !t.done &&
        t.due &&
        t.due < today &&
        (state.settings.showLifeLogProject !== false || t.projectId !== LIFE_LOG_PROJECT_ID)
    );
  }, [state.tasks, today, state.settings.showLifeLogProject]);

  const handleAutoScheduleOverdue = useCallback(() => {
    if (overdueTasks.length === 0) {
      toast("No overdue tasks to schedule", "ok");
      return;
    }

    const existingBlocks = blocksByDay.get(today) ?? [];
    const occupied = existingBlocks
      .map((b) => {
        const s = timeToMin(b.time ?? "00:00");
        return { start: s, end: s + (b.durationMin || 60) };
      })
      .sort((a, b) => a.start - b.start);

    let cursor = Math.max(8 * 60, Math.ceil(nowMin / 15) * 15);
    const updatedTasks = [...state.tasks];
    let scheduledCount = 0;

    for (const ot of overdueTasks) {
      const dur = ot.durationMin || ot.estimateMin || 30;
      let cand = cursor;
      let found = false;

      while (cand + dur <= 23 * 60) {
        const collision = occupied.find(
          (slot) => !(cand + dur <= slot.start || cand >= slot.end)
        );
        if (!collision) {
          found = true;
          break;
        }
        cand = Math.ceil(collision.end / 15) * 15;
      }

      if (found) {
        const idx = updatedTasks.findIndex((t) => t.id === ot.id);
        if (idx !== -1) {
          updatedTasks[idx] = {
            ...updatedTasks[idx],
            due: today,
            dueTime: minToTime(cand),
            durationMin: dur,
          };
          occupied.push({ start: cand, end: cand + dur });
          occupied.sort((a, b) => a.start - b.start);
          cursor = cand + dur;
          scheduledCount++;
        }
      }
    }

    if (scheduledCount > 0) {
      set((s) => ({ ...s, tasks: updatedTasks }));
      toast(
        `Auto-scheduled ${scheduledCount} overdue task${scheduledCount > 1 ? "s" : ""} for today`,
        "ok"
      );
    } else {
      toast("No free calendar slots left today to schedule overdue tasks", "warn");
    }
  }, [overdueTasks, blocksByDay, today, nowMin, state.tasks, set, toast]);

  const handleTrayPointerDown = (
    e: React.PointerEvent,
    opts: {
      source: "tray-task" | "tray-subtask";
      taskId: string;
      blockId?: string;
      subtaskId?: string;
      title: string;
      label?: string;
      emoji?: string | null;
      projectId: string;
      durationMin: number;
    }
  ) => {
    startPointerSession(e, {
      mode: "move",
      source: opts.source,
      taskId: opts.taskId,
      blockId: opts.blockId,
      subtaskId: opts.subtaskId,
      label: opts.label,
      title: opts.title,
      emoji: opts.emoji,
      projectId: opts.projectId,
      isHabit: false,
      isContinuation: false,
      originalDate: today,
      originalStartMin: 540,
      originalDurationMin: opts.durationMin,
      sliceStartMin: 540,
      sliceDurMin: opts.durationMin,
      pointerStartX: e.clientX,
      pointerStartY: e.clientY,
      grabOffsetY: 16,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      currentDate: null,
      currentStartMin: 540,
      currentDur: opts.durationMin,
      currentZone: null,
      hasMoved: false,
    });
  };

  const renderFloatingDragBadge = () => {
    if (!activeDragPreview) return null;
    if (activeDragPreview.mode === "create") return null;
    if (activeDragPreview.currentZone === "grid" && activeDragPreview.source === "block") return null;
    if (activeDragPreview.mode === "resize-top" || activeDragPreview.mode === "resize-bottom") return null;

    return (
      <div
        className="pointer-events-none fixed z-[130] flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-bold shadow-2xl"
        style={{
          left: activeDragPreview.clientX + 12,
          top: activeDragPreview.clientY + 12,
          willChange: "transform",
          borderColor: "var(--accent)",
          background: "var(--panel2)",
          color: "var(--text)",
        }}
      >
        <span>{activeDragPreview.emoji ? `${activeDragPreview.emoji} ` : ""}{activeDragPreview.title}</span>
        {activeDragPreview.currentZone === "grid" && (
          <span className="tabular-nums text-[10px] font-bold" style={{ color: "var(--accent)" }}>
            {minToTime(activeDragPreview.currentStartMin)}
          </span>
        )}
      </div>
    );
  };

  const isDraggingFromTray =
    !!activeDragPreview &&
    (activeDragPreview.source === "tray-task" || activeDragPreview.source === "tray-subtask");

  const miniMonthCells = useMemo(() => {
    const d = parseIso(anchor);
    const first = isoDate(new Date(d.getFullYear(), d.getMonth(), 1));
    const start = weekStartIso(first);
    return listDates(start, addDaysIso(start, 41));
  }, [anchor]);

  const filteredRailBacklog = useMemo(() => {
    const q = railFilter.trim().toLowerCase();
    if (!q) return unscheduled;
    return unscheduled.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        (item.label ?? "").toLowerCase().includes(q)
    );
  }, [unscheduled, railFilter]);

  const scheduledDateSet = useMemo(() => {
    const s = new Set<string>();
    for (const t of state.tasks) {
      if (state.settings.showLifeLogProject === false && t.projectId === LIFE_LOG_PROJECT_ID) continue;
      if (t.timeBlocks && t.timeBlocks.length > 0) {
        for (const b of t.timeBlocks) if (b.date) s.add(b.date);
      } else if (t.due) {
        s.add(t.due);
      }
    }
    return s;
  }, [state.tasks, state.settings.showLifeLogProject]);

  const calendarRail = railOpen ? (
    <Surface
      padding="sm"
      className="hidden lg:flex w-[236px] shrink-0 flex-col gap-3 sticky top-4"
      data-testid="calendar-os-rail"
    >
      {/* Mini Month Calendar */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[12px] font-semibold text-[var(--text)]">
            {parseIso(anchor).toLocaleString("en-US", { month: "short", year: "numeric" })}
          </span>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => {
                const d = parseIso(anchor);
                setAnchor(isoDate(new Date(d.getFullYear(), d.getMonth() - 1, 1)));
              }}
              aria-label="Previous month"
              className="rounded p-1 text-[var(--mut)] hover:bg-[var(--panel2)] hover:text-[var(--text)] cursor-pointer"
            >
              <ChevronLeft size={12} />
            </button>
            <button
              type="button"
              onClick={() => {
                const d = parseIso(anchor);
                setAnchor(isoDate(new Date(d.getFullYear(), d.getMonth() + 1, 1)));
              }}
              aria-label="Next month"
              className="rounded p-1 text-[var(--mut)] hover:bg-[var(--panel2)] hover:text-[var(--text)] cursor-pointer"
            >
              <ChevronRight size={12} />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-7 text-center text-[9.5px] font-mono uppercase text-[var(--mut)]">
          {WEEKDAYS_SHORT.map((wd) => (
            <span key={wd} className="py-0.5">{wd.slice(0, 1)}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-y-0.5">
          {miniMonthCells.map((iso) => {
            const d = parseIso(iso);
            const inMonth = d.getMonth() === parseIso(anchor).getMonth();
            const isT = iso === today;
            const isSel = iso === selectedDay;
            const hasDot = scheduledDateSet.has(iso) || (blocksByDay.get(iso)?.length ?? 0) > 0;
            return (
              <button
                key={iso}
                type="button"
                onClick={() => {
                  setSelectedDay(iso);
                  setAnchor(iso);
                  if (view === "month" || view === "schedule") setView("week");
                }}
                className={cn(
                  "relative flex h-7 w-7 mx-auto flex-col items-center justify-center rounded-full text-[11px] font-mono tabular-nums cursor-pointer transition-colors",
                  isT
                    ? "bg-[var(--accent)] text-[var(--on-accent)] font-bold"
                    : isSel
                    ? "bg-[var(--accent-soft)] text-[var(--accent)] font-bold ring-1 ring-[var(--accent)]"
                    : inMonth
                    ? "text-[var(--text)] hover:bg-[var(--panel2)]"
                    : "text-[var(--mut)] opacity-35 hover:opacity-70"
                )}
              >
                <span>{d.getDate()}</span>
                {hasDot && !isT && (
                  <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-[var(--accent)]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Filterable Unscheduled Backlog */}
      <div className="border-t border-[var(--line)] pt-2.5 flex flex-col gap-2 min-h-0">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-mono font-semibold uppercase tracking-wider text-[var(--mut)]">
            Backlog
          </span>
          <span className="font-mono text-[10px] tabular-nums text-[var(--mut)]">
            {filteredRailBacklog.length}
          </span>
        </div>
        <input
          type="text"
          value={railFilter}
          onChange={(e) => setRailFilter(e.target.value)}
          placeholder="Filter unscheduled…"
          className="inp !py-1 !px-2 text-[11.5px]"
        />
        <div className="flex flex-col gap-1 max-h-[280px] overflow-y-auto pr-0.5">
          {filteredRailBacklog.length === 0 ? (
            <div className="py-3 text-center text-[11px] text-[var(--mut)]">All scheduled</div>
          ) : (
            filteredRailBacklog.slice(0, 20).map((item, idx) => {
              const p = state.projects.find((x) => x.id === item.projectId);
              return (
                <div
                  key={item.blockId ? `${item.taskId}-${item.blockId}` : `${item.taskId}-${idx}`}
                  draggable
                  onPointerDown={(e) =>
                    handleTrayPointerDown(e, {
                      source: "tray-task",
                      taskId: item.taskId,
                      blockId: item.blockId,
                      title: item.title,
                      label: item.label,
                      emoji: item.emoji,
                      projectId: item.projectId,
                      durationMin: item.durationMin || 60,
                    })
                  }
                  onClick={() => {
                    if (justInteractedRef.current) return;
                    openTaskDialog({ taskId: item.taskId });
                  }}
                  style={{ touchAction: "none" }}
                  className="flex items-center gap-1.5 rounded-[7px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-1.5 text-[11px] font-medium hover:border-[var(--accent)] cursor-grab select-none"
                  title="Drag onto any Week or Day hour slot"
                >
                  <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ background: p?.color || "var(--accent)" }} />
                  <span className="truncate flex-1 min-w-0">{item.title}</span>
                  <span className="font-mono text-[9.5px] tabular-nums text-[var(--mut)] shrink-0">
                    {item.durationMin}m
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </Surface>
  ) : null;

  const trayDrawer = (
    <SlideDrawer
      open={trayOpen || activeDragPreview?.currentZone === "tray"}
      onClose={() => setTrayOpen(false)}
      ghostMode={isDraggingFromTray}
      title="Unscheduled Tasks"
      subtitle={`${unscheduled.length} ready to block · drag onto calendar`}
    >
      <Tray
        unscheduled={unscheduled}
        isHot={activeDragPreview?.currentZone === "tray"}
        onPointerStart={handleTrayPointerDown}
        justInteractedRef={justInteractedRef}
        overdueCount={overdueTasks.length}
        onAutoScheduleOverdue={handleAutoScheduleOverdue}
      />
    </SlideDrawer>
  );

  /* ---------------- schedule view ---------------- */
  if (view === "schedule") {
    return (
      <div className="flex flex-col gap-4 w-full max-w-full overflow-x-hidden">
        <Header
          view={view}
          setView={setView}
          label={label}
          navigate={navigate}
          onToday={() => {
            setAnchor(todayIso());
            setSelectedDay(todayIso());
          }}
          isTodayActive={isTodayActive}
          busyNow={busyNow?.title ?? null}
          plannedMin={todayPlannedMin}
          loggedMin={todayLoggedMin}
          trayOpen={trayOpen}
          onToggleTray={() => setTrayOpen((v) => !v)}
          railOpen={railOpen}
          onToggleRail={() => setRailOpen((v) => !v)}
          unscheduledCount={unscheduled.length}
        />
        {trayDrawer}
        <div className="flex items-start gap-4 w-full min-w-0">
        {calendarRail}
        <div className="flex flex-1 flex-col gap-2.5 min-w-0">
            {scheduleDays.map((iso) => {
              const blocks = blocksByDay.get(iso) ?? [];
              const allDayItems = allDayByDay.get(iso) ?? [];
              const isToday = iso === today;
              const minTracked = tracked.get(iso) ?? 0;
              const d = parseIso(iso);
              const dayNum = d.getDate();
              const totalCount = blocks.length + allDayItems.length;

              return (
                <Surface
                  key={iso}
                  padding="sm"
                  className={cn(
                    "w-full min-w-0 flex flex-col gap-2 transition-colors",
                    isToday && "border-[var(--accent)] bg-[var(--accent-soft)]"
                  )}
                >
                <div
                  className="flex items-center justify-between pb-1.5 border-b"
                  style={{ borderColor: "var(--line)" }}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "w-7 h-7 rounded-full flex items-center justify-center text-[12px] font-bold tabular-nums",
                        isToday
                          ? "bg-[var(--accent)] text-[var(--on-accent)]"
                          : "bg-[var(--panel2)] text-[var(--text)]"
                      )}
                    >
                      {dayNum}
                    </span>
                    <div>
                      <div className="text-[12px] font-bold flex items-center gap-1.5">
                        <span>{fmtDayShort(iso)}</span>
                        {isToday && (
                          <span className="chip !text-[9.5px] !py-0 !px-1.5 text-accent font-bold">
                            Today
                          </span>
                        )}
                      </div>
                      <div className="text-[10.5px]" style={{ color: "var(--mut)" }}>
                        {totalCount} {totalCount === 1 ? "item" : "items"}{" "}
                        {minTracked > 0 && `· ${fmtDur(minTracked)} tracked`}
                      </div>
                    </div>
                  </div>
                  <ActionButton
                    size="sm"
                    variant="secondary"
                    onClick={() => openTaskDialog({ presetDate: iso })}
                    className="h-8 px-2"
                    title="Add to this day"
                    aria-label={`Add task to ${fmtDayShort(iso)}`}
                  >
                    <Plus size={13} />
                  </ActionButton>
                </div>

                {totalCount === 0 ? (
                  <div className="py-2 text-center text-[11.5px] italic" style={{ color: "var(--mut)" }}>
                    No events scheduled
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5 w-full min-w-0">
                    {allDayItems.map((item) => {
                      const p = state.projects.find((x) => x.id === item.projectId);
                      const projColor = p?.color ?? (item.isHabit ? "var(--ok)" : "var(--accent)");
                      return (
                        <div
                          key={item.id}
                          onClick={() => {
                            if (justInteractedRef.current) return;
                            if (item.isHabit) {
                              toggleHabitCompletion(item.taskId, item.date);
                              return;
                            }
                            openTaskDialog({ taskId: item.taskId });
                          }}
                          className={cn(
                            "relative flex items-center gap-2.5 p-2 rounded-[10px] bg-[var(--panel2)] hover:bg-[var(--panel)] cursor-pointer transition-colors w-full min-w-0 border",
                            item.done && "opacity-60 bg-[var(--panel)]"
                          )}
                          style={{
                            borderColor: `color-mix(in srgb, ${projColor} 30%, transparent)`,
                          }}
                        >
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: projColor }}
                          />
                          <div className="flex flex-col shrink-0 min-w-[50px]">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-mut">
                              All Day
                            </span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 truncate">
                              {item.done ? (
                                <Check size={12} className="text-[var(--ok)] font-bold shrink-0" />
                              ) : item.isHabit ? (
                                <span className="text-[11px] shrink-0">🔁</span>
                              ) : item.emoji ? (
                                <span className="text-[12px] shrink-0">{item.emoji}</span>
                              ) : null}
                              <span className={cn("text-[12.5px] font-semibold truncate", item.done && "line-through opacity-75")}>
                                {item.title}
                              </span>
                              {item.label && (
                                <span className="chip !text-[9.5px] !py-0 !px-1 shrink-0">
                                  {item.label}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {blocks.map((b) => {
                      const p = state.projects.find((x) => x.id === b.projectId);
                      const task = state.tasks.find((x) => x.id === b.taskId);
                      const projColor = b.isFocusSession
                        ? "var(--ok)"
                        : b.done
                        ? "var(--ok)"
                        : (p?.color ?? "var(--accent)");
                      return (
                        <div
                          key={b.id}
                          onClick={() => {
                            if (justInteractedRef.current) return;
                            if (b.isHabit) {
                              toggleHabitCompletion(b.taskId, b.date);
                              return;
                            }
                            if (b.isFocusSession && b.sessionId) {
                              const sess = state.sessions.find((s) => s.id === b.sessionId);
                              if (sess) setEditingSession(sess);
                              return;
                            }
                            openTaskDialog({ taskId: b.taskId });
                          }}
                          className={cn(
                            "relative flex items-center gap-2.5 p-2 rounded-[10px] bg-[var(--panel2)] hover:bg-[var(--panel)] cursor-pointer transition-colors w-full min-w-0 border",
                            b.done && "opacity-60 bg-[var(--panel)]"
                          )}
                          style={{
                            borderColor: `color-mix(in srgb, ${projColor} 30%, transparent)`,
                          }}
                        >
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: projColor }}
                          />
                          <div className="flex flex-col shrink-0 min-w-[50px]">
                            <span className="text-[11.5px] font-bold tabular-nums">{b.time}</span>
                            <span className="text-[10px] tabular-nums" style={{ color: "var(--mut)" }}>
                              {b.durationMin}m
                            </span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 truncate">
                              {b.done ? (
                                <Check size={12} className="text-[var(--ok)] font-bold shrink-0" />
                              ) : b.isFocusSession ? (
                                <span className="text-[10px] shrink-0">⚡</span>
                              ) : b.emoji ? (
                                <span className="text-[12px]">{b.emoji}</span>
                              ) : null}
                              <span className={cn("text-[12.5px] font-semibold truncate", b.done && "line-through opacity-75")}>
                                {b.title}
                              </span>
                              {b.label && (
                                <span className="chip !text-[9.5px] !py-0 !px-1 shrink-0">
                                  {b.label}
                                </span>
                              )}
                            </div>
                          </div>
                          {task && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                app.toggleDone(task.id);
                              }}
                              className="p-1 rounded hover:bg-[var(--panel)] shrink-0 text-mut hover:text-accent cursor-pointer"
                              title={task.done ? "Mark incomplete" : "Mark done"}
                            >
                              <Check
                                size={14}
                                className={task.done ? "text-accent" : "opacity-40"}
                              />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </Surface>
            );
          })}
        </div>
        </div>
        {renderFloatingDragBadge()}
      </div>
    );
  }

  /* ---------------- month view ---------------- */
  if (view === "month") {
    const selectedDayBlocks = blocksByDay.get(selectedDay) ?? [];
    const selectedDayAllDay = allDayByDay.get(selectedDay) ?? [];
    const totalSelected = selectedDayBlocks.length + selectedDayAllDay.length;
    const selectedDayTracked = tracked.get(selectedDay) ?? 0;

    return (
      <div className="flex flex-col gap-4 w-full max-w-full overflow-x-hidden">
        <Header
          view={view}
          setView={setView}
          label={label}
          navigate={navigate}
          onToday={() => {
            setAnchor(todayIso());
            setSelectedDay(todayIso());
          }}
          isTodayActive={isTodayActive}
          busyNow={busyNow?.title ?? null}
          plannedMin={todayPlannedMin}
          loggedMin={todayLoggedMin}
          trayOpen={trayOpen}
          onToggleTray={() => setTrayOpen((v) => !v)}
          railOpen={railOpen}
          onToggleRail={() => setRailOpen((v) => !v)}
          unscheduledCount={unscheduled.length}
        />
        {trayDrawer}
        <div className="flex items-start gap-4 w-full min-w-0">
        {calendarRail}
        <div className="flex flex-1 flex-col gap-3 min-w-0">
          <Surface padding="sm" className="overflow-hidden w-full min-w-0">
          <div
            className="grid grid-cols-7 border-b pb-1 mb-1"
            style={{ borderColor: "var(--line)" }}
          >
            {WEEKDAYS_SHORT.map((d) => (
              <div
                key={d}
                className="text-center py-1 text-[11px] font-bold uppercase tracking-wider"
                style={{ color: "var(--mut)" }}
              >
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-y-1">
            {monthCells.map((iso) => {
              const inMonth = parseIso(iso).getMonth() === parseIso(anchor).getMonth();
              const blocks = blocksByDay.get(iso) ?? [];
              const allDay = allDayByDay.get(iso) ?? [];
              const combined = [...allDay, ...blocks];
              const isToday = iso === today;
              const isSelected = iso === selectedDay;
              const isHot =
                activeDragPreview?.currentZone === "month-cell" && activeDragPreview.currentDate === iso;
              const cellDate = parseIso(iso).getDate();

              return (
                <div
                  key={iso}
                  data-month-iso={iso}
                  onClick={() => setSelectedDay(iso)}
                  className={cn(
                    "flex flex-col items-center justify-start py-1.5 px-0.5 rounded-lg cursor-pointer transition-colors min-h-[50px] relative",
                    isHot
                      ? "bg-[var(--accent-soft)] ring-2 ring-[var(--accent)]"
                      : isSelected
                      ? "bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]"
                      : "hover:bg-[var(--panel2)]"
                  )}
                  style={{ opacity: inMonth ? 1 : 0.35 }}
                >
                  <span
                    className={cn(
                      "w-6 h-6 flex items-center justify-center rounded-full text-[12px] font-bold tabular-nums",
                      isToday
                        ? "bg-[var(--accent)] text-[var(--on-accent)] shadow-sm"
                        : isSelected
                        ? "font-extrabold text-accent"
                        : "text-[var(--text)]"
                    )}
                  >
                    {cellDate}
                  </span>

                  <div className="flex items-center justify-center gap-0.5 mt-1 max-w-full flex-wrap px-0.5">
                    {combined.slice(0, 3).map((b, i) => {
                      const p = state.projects.find((x) => x.id === b.projectId);
                      const dotColor = p?.color ?? (b.isHabit ? "var(--ok)" : "var(--accent)");
                      return (
                        <span
                          key={b.id || i}
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ background: dotColor }}
                        />
                      );
                    })}
                    {combined.length > 3 && (
                      <span className="text-[8px] font-bold leading-none text-mut">
                        +{combined.length - 3}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          </Surface>

        <Surface padding="sm" className="flex flex-col gap-2.5 w-full min-w-0">
          <div
            className="flex items-center justify-between pb-2 border-b"
            style={{ borderColor: "var(--line)" }}
          >
            <div>
              <div className="flex items-center gap-2">
                <h3 className="ll-page-title text-[20px] leading-tight">
                  {fmtDateLong(parseIso(selectedDay))}
                </h3>
                {selectedDay === today && (
                  <span className="chip !text-[10px] !py-0 !px-1.5 text-accent font-bold">
                    Today
                  </span>
                )}
              </div>
              <p className="text-[11px] font-medium mt-0.5" style={{ color: "var(--mut)" }}>
                {totalSelected} {totalSelected === 1 ? "item" : "items"}
                {selectedDayTracked > 0 && ` · ${fmtDur(selectedDayTracked)} tracked`}
              </p>
            </div>
            <ActionButton
              size="sm"
              variant="primary"
              onClick={() => openTaskDialog({ presetDate: selectedDay })}
            >
              <Plus size={13} /> Add Block
            </ActionButton>
          </div>

          {totalSelected === 0 ? (
            <div className="py-6 text-center flex flex-col items-center justify-center gap-2">
              <Clock3 size={24} className="opacity-30 text-mut" />
              <p className="text-[12.5px] font-semibold text-mut">
                No blocks scheduled for this day
              </p>
              <ActionButton
                size="sm"
                variant="secondary"
                onClick={() => openTaskDialog({ presetDate: selectedDay })}
              >
                <Plus size={12} /> Schedule task
              </ActionButton>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5 w-full min-w-0">
              {selectedDayAllDay.map((item) => {
                const p = state.projects.find((x) => x.id === item.projectId);
                const projColor = p?.color ?? (item.isHabit ? "var(--ok)" : "var(--accent)");
                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      if (justInteractedRef.current) return;
                      if (item.isHabit) {
                        toggleHabitCompletion(item.taskId, item.date);
                        return;
                      }
                      openTaskDialog({ taskId: item.taskId });
                    }}
                    className={cn(
                      "relative flex items-center gap-2.5 p-2 rounded-lg bg-[var(--panel2)] hover:bg-[var(--panel)] cursor-pointer transition-colors w-full min-w-0 border",
                      item.done && "opacity-60 bg-[var(--panel)]"
                    )}
                    style={{
                      borderColor: `color-mix(in srgb, ${projColor} 30%, transparent)`,
                    }}
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: projColor }}
                    />
                    <div className="flex flex-col shrink-0 min-w-[50px]">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-mut">
                        All Day
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 truncate">
                        {item.done ? (
                          <Check size={12} className="text-[var(--ok)] font-bold shrink-0" />
                        ) : item.isHabit ? (
                          <span className="text-[11px] shrink-0">🔁</span>
                        ) : item.emoji ? (
                          <span className="text-[12px]">{item.emoji}</span>
                        ) : null}
                        <span className={cn("text-[12.5px] font-semibold truncate", item.done && "line-through opacity-75")}>
                          {item.title}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}

              {selectedDayBlocks.map((b) => {
                const p = state.projects.find((x) => x.id === b.projectId);
                const task = state.tasks.find((x) => x.id === b.taskId);
                const projColor = b.isFocusSession
                  ? "var(--ok)"
                  : b.done
                  ? "var(--ok)"
                  : (p?.color ?? "var(--accent)");
                return (
                  <div
                    key={b.id}
                    onClick={() => {
                      if (justInteractedRef.current) return;
                      if (b.isHabit) {
                        toggleHabitCompletion(b.taskId, b.date);
                        return;
                      }
                      if (b.isFocusSession && b.sessionId) {
                        const sess = state.sessions.find((s) => s.id === b.sessionId);
                        if (sess) setEditingSession(sess);
                        return;
                      }
                      openTaskDialog({ taskId: b.taskId });
                    }}
                    className={cn(
                      "relative flex items-center gap-2.5 p-2 rounded-[10px] bg-[var(--panel2)] hover:bg-[var(--panel)] cursor-pointer transition-colors w-full min-w-0 border",
                      b.done && "opacity-60 bg-[var(--panel)]"
                    )}
                    style={{
                      borderColor: `color-mix(in srgb, ${projColor} 30%, transparent)`,
                    }}
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: projColor }}
                    />
                    <div className="flex flex-col shrink-0 min-w-[50px]">
                      <span className="text-[12px] font-bold tabular-nums">{b.time}</span>
                      <span className="text-[10px] tabular-nums" style={{ color: "var(--mut)" }}>
                        {b.durationMin}m
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 truncate">
                        {b.done ? (
                          <Check size={12} className="text-[var(--ok)] font-bold shrink-0" />
                        ) : b.isFocusSession ? (
                          <span className="text-[10px] shrink-0">⚡</span>
                        ) : b.emoji ? (
                          <span className="text-[12px]">{b.emoji}</span>
                        ) : null}
                        <span className={cn("text-[12.5px] font-semibold truncate", b.done && "line-through opacity-75")}>
                          {b.title}
                        </span>
                      </div>
                    </div>
                    {task && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          app.toggleDone(task.id);
                        }}
                        className="p-1 rounded hover:bg-[var(--panel)] shrink-0 text-mut hover:text-accent cursor-pointer"
                        title={task.done ? "Mark incomplete" : "Mark done"}
                      >
                        <Check size={14} className={task.done ? "text-accent" : "opacity-40"} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Surface>
        </div>
        </div>
        {renderFloatingDragBadge()}
      </div>
    );
  }

  /* ---------------- day / 3day / week ---------------- */
  return (
    <div className="flex flex-col gap-4 w-full max-w-full overflow-x-hidden">
      <Header
        view={view}
        setView={setView}
        label={label}
        navigate={navigate}
        onToday={() => {
          setAnchor(todayIso());
          setSelectedDay(todayIso());
        }}
        isTodayActive={isTodayActive}
        busyNow={busyNow?.title ?? null}
        plannedMin={todayPlannedMin}
        loggedMin={todayLoggedMin}
        trayOpen={trayOpen}
        onToggleTray={() => setTrayOpen((v) => !v)}
        railOpen={railOpen}
        onToggleRail={() => setRailOpen((v) => !v)}
        unscheduledCount={unscheduled.length}
      />
      {trayDrawer}
      <div className="flex items-start gap-4 w-full min-w-0">
      {calendarRail}
      <div className="flex flex-1 flex-col min-w-0">
        <div
          ref={timelineScrollerRef}
          className={cn(
            "ll-surface w-full min-w-0 max-h-[calc(100vh-210px)] sm:max-h-[calc(100vh-175px)] overflow-y-auto scrollbar-none",
            view === "day" ? "overflow-x-hidden" : "overflow-x-auto"
          )}
        >
          <div
            className={cn(
              "flex flex-col w-full",
              view === "day" ? "min-w-0" : view === "3day" ? "min-w-[404px]" : "min-w-[876px]"
            )}
          >
          {/* 1. Day headers row */}
          <div
            className="sticky top-0 z-30 flex border-b bg-[var(--surface-solid)] shadow-sm"
            style={{ borderColor: "var(--line)" }}
          >
            <div
              className="w-[50px] shrink-0 border-r h-[34px] bg-[var(--surface-solid)]"
              style={{ borderColor: "var(--line)" }}
            />
            {days.map((iso) => {
              const rawBlocks = blocksByDay.get(iso) ?? [];
              const busyMin = rawBlocks.reduce((a, b) => a + b.durationMin, 0);
              const isToday = iso === today;
              const wk = (parseIso(iso).getDay() + 6) % 7;
              return (
                <div
                  key={iso}
                  className={cn(
                    "flex-1 border-r last:border-r-0 flex h-[34px] items-center justify-between px-2",
                    view === "day" ? "min-w-0" : "min-w-[118px]"
                  )}
                  style={{
                    borderColor: "var(--line)",
                    background: isToday ? "var(--accent-soft)" : "var(--surface-solid)",
                  }}
                >
                  <span className="text-[11.5px] font-bold">
                    <span style={{ color: "var(--mut)" }}>{WEEKDAYS_SHORT[wk]}</span>{" "}
                    <span
                      className="tabular-nums rounded px-1"
                      style={
                        isToday ? { background: "var(--accent)", color: "var(--on-accent)" } : {}
                      }
                    >
                      {parseIso(iso).getDate()}
                    </span>
                  </span>
                  <span
                    className="text-[9.5px] font-bold uppercase tracking-wide tabular-nums"
                    style={{ color: busyMin > 0 ? "var(--accent)" : "var(--mut)" }}
                  >
                    {busyMin > 0 ? `busy ${fmtDur(busyMin)}` : "free"}
                  </span>
                </div>
              );
            })}
          </div>

          {/* 2. All-Day Row */}
          <div
            className="relative z-10 flex border-b bg-[var(--panel2)]"
            style={{ borderColor: "var(--line)" }}
          >
            <div
              className="w-[50px] shrink-0 border-r flex items-center justify-center text-[9px] font-bold uppercase tracking-wider select-none"
              style={{ borderColor: "var(--line)", color: "var(--mut)" }}
            >
              all-day
            </div>
            {days.map((iso) => {
              const allDayItems = allDayByDay.get(iso) ?? [];
              const isAllDayHot =
                activeDragPreview?.currentZone === "all-day" &&
                activeDragPreview.currentDate === iso;
              return (
                <div
                  key={iso}
                  data-allday-iso={iso}
                  className={cn(
                    "flex-1 border-r last:border-r-0 p-1 flex flex-col gap-1 min-h-[34px] justify-center transition-colors",
                    view === "day" ? "min-w-0" : "min-w-[118px]",
                    isAllDayHot && "bg-[var(--accent-soft)] ring-1 ring-inset ring-[var(--accent)]"
                  )}
                  style={{ borderColor: "var(--line)" }}
                  onClick={() => {
                    if (justInteractedRef.current) return;
                    openTaskDialog({ presetDate: iso });
                  }}
                  title="Click to add all-day task · drag tasks or habits here"
                >
                  {allDayItems.length === 0 && (
                    <div className="h-full w-full flex items-center justify-center opacity-0 hover:opacity-100 text-[10px] font-semibold text-mut pointer-events-none select-none">
                      + All-day
                    </div>
                  )}
                  {allDayItems.slice(0, 2).map((item) => {
                    const p = state.projects.find((x) => x.id === item.projectId);
                    const projColor = p?.color ?? (item.isHabit ? "var(--ok)" : "var(--accent)");
                    return (
                      <div
                        key={item.id}
                        onPointerDown={(e) => {
                          if (item.done) return;
                          startPointerSession(e, {
                            mode: "move",
                            source: "all-day",
                            targetItemId: item.id,
                            taskId: item.taskId,
                            blockId: item.blockId,
                            title: item.title,
                            label: item.label,
                            emoji: item.emoji,
                            projectId: item.projectId,
                            isHabit: !!item.isHabit,
                            isContinuation: false,
                            originalDate: item.date,
                            originalStartMin: 540,
                            originalDurationMin: item.durationMin || (item.isHabit ? 30 : 60),
                            sliceStartMin: 540,
                            sliceDurMin: item.durationMin || (item.isHabit ? 30 : 60),
                            pointerStartX: e.clientX,
                            pointerStartY: e.clientY,
                            grabOffsetY: 16,
                            lastClientX: e.clientX,
                            lastClientY: e.clientY,
                            currentDate: item.date,
                            currentStartMin: 540,
                            currentDur: item.durationMin || (item.isHabit ? 30 : 60),
                            currentZone: "all-day",
                            hasMoved: false,
                          });
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (justInteractedRef.current) return;
                          if (item.isHabit) {
                            toggleHabitCompletion(item.taskId, item.date);
                            return;
                          }
                          openTaskDialog({ taskId: item.taskId });
                        }}
                        className={cn(
                          "group relative flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-all select-none cursor-pointer truncate",
                          item.done ? "opacity-60 bg-[var(--panel)]" : "hover:scale-[1.01]"
                        )}
                        style={{
                          touchAction: "none",
                          backgroundColor: item.done
                            ? "var(--panel2)"
                            : `color-mix(in srgb, ${projColor} 16%, var(--panel2))`,
                          borderColor: `color-mix(in srgb, ${projColor} 38%, transparent)`,
                          color: "var(--text)",
                        }}
                        title={`${item.title}${item.isHabit ? " (Habit)" : " (All Day)"}${item.done ? " [DONE]" : ""}`}
                      >
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: projColor }}
                        />
                        {item.done ? (
                          <Check size={11} className="text-emerald-500 font-bold shrink-0" />
                        ) : item.isHabit ? (
                          <span className="text-[10px] shrink-0">🔁</span>
                        ) : item.emoji ? (
                          <span className="text-[11px] shrink-0">{item.emoji}</span>
                        ) : null}
                        <span className={cn("truncate flex-1 min-w-0", item.done && "line-through opacity-70")}>
                          {item.title}
                        </span>
                        {item.label && (
                          <span className="chip !text-[8.5px] !py-0 !px-1 shrink-0 opacity-80">
                            {item.label}
                          </span>
                        )}
                      </div>
                    );
                  })}
                  {allDayItems.length > 2 && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedAllDay((cur) => (cur === iso ? null : iso));
                        }}
                        className="w-full rounded px-1.5 py-0.5 text-left font-mono text-[10px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                      >
                        +{allDayItems.length - 2} more
                      </button>
                      {expandedAllDay === iso && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute left-0 top-full z-40 mt-1 w-52 rounded-[10px] border border-[var(--line)] bg-[var(--surface-solid)] p-2 shadow-xl flex flex-col gap-1"
                        >
                          <div className="flex items-center justify-between text-[10px] font-mono uppercase text-[var(--mut)] px-1">
                            <span>{fmtDayShort(iso)} All-Day</span>
                            <button type="button" onClick={() => setExpandedAllDay(null)} className="cursor-pointer hover:text-[var(--text)]">×</button>
                          </div>
                          {allDayItems.map((extra) => (
                            <button
                              key={extra.id}
                              type="button"
                              onClick={() => {
                                setExpandedAllDay(null);
                                if (extra.isHabit) toggleHabitCompletion(extra.taskId, extra.date);
                                else openTaskDialog({ taskId: extra.taskId });
                              }}
                              className="w-full truncate rounded px-2 py-1 text-left text-[11px] font-medium text-[var(--text)] hover:bg-[var(--panel2)] cursor-pointer"
                            >
                              {extra.done ? "✓ " : ""}{extra.emoji ? `${extra.emoji} ` : ""}{extra.title}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* 3. Hourly Grid */}
          <div className="flex w-full">
            <div
              className="relative w-[50px] shrink-0 border-r bg-[var(--panel)]"
              style={{ borderColor: "var(--line)", height: GRID_H }}
            >
              {Array.from({ length: H1 - H0 }, (_, i) => (
                <div
                  key={i}
                  className="absolute right-1.5 font-mono text-[11px] font-medium tabular-nums"
                  style={{ top: i * HOUR_H - 7, color: "var(--mut)" }}
                >
                  {String(H0 + i).padStart(2, "0")}:00
                </div>
              ))}
            </div>

            {days.map((iso) => {
              const rawBlocks = blocksByDay.get(iso) ?? [];
              const blocks = layoutOverlappingBlocks(rawBlocks);
              const isToday = iso === today;

              const showMoveGhost =
                activeDragPreview &&
                activeDragPreview.mode === "move" &&
                activeDragPreview.currentZone === "grid" &&
                activeDragPreview.currentDate === iso;

              const showCreateGhost =
                activeDragPreview &&
                activeDragPreview.mode === "create" &&
                activeDragPreview.currentDate === iso;

              return (
                <div
                  key={iso}
                  className={cn(
                    "relative flex-1 border-r last:border-r-0",
                    view === "day" ? "min-w-0 w-full" : "min-w-[118px]"
                  )}
                  style={{ borderColor: "var(--line)" }}
                >
                  <div
                    data-day-iso={iso}
                    className="relative"
                    style={{ height: GRID_H, touchAction: "pan-y" }}
                    onPointerDown={(e) => {
                      if (e.button !== 0 && e.pointerType === "mouse") return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const snapped = yToSnappedMinutes(e.clientY, rect.top, 0, HOUR_H, H0, 15);
                      startPointerSession(e, {
                        mode: "create",
                        source: "grid",
                        taskId: "",
                        title: "New Time Block",
                        projectId: "work",
                        isHabit: false,
                        isContinuation: false,
                        originalDate: iso,
                        originalStartMin: snapped,
                        originalDurationMin: 60,
                        sliceStartMin: snapped,
                        sliceDurMin: 15,
                        pointerStartX: e.clientX,
                        pointerStartY: e.clientY,
                        grabOffsetY: 0,
                        lastClientX: e.clientX,
                        lastClientY: e.clientY,
                        currentDate: iso,
                        currentStartMin: snapped,
                        currentDur: 15,
                        currentZone: "grid",
                        hasMoved: false,
                      });
                    }}
                  >
                    {Array.from({ length: (H1 - H0) * 2 }, (_, i) => (
                      <div
                        key={i}
                        className={cn(
                          "absolute left-0 right-0 pointer-events-none",
                          i % 2 !== 0
                            ? "border-t border-dashed border-[var(--line)]/40"
                            : "border-t border-[var(--line)]"
                        )}
                        style={{
                          top: i * (HOUR_H / 2),
                        }}
                      />
                    ))}

                    {isToday && nowMin >= H0 * 60 && nowMin <= H1 * 60 && (
                      <div
                        className="pointer-events-none absolute left-0 right-0 z-30 flex items-center"
                        style={{ top: ((nowMin - H0 * 60) / 60) * HOUR_H }}
                      >
                        <div className="h-2 w-2 rounded-full bg-[var(--danger)] -ml-1 shrink-0" />
                        <div className="h-[2px] flex-1 bg-[var(--danger)]" />
                        <span className="pointer-events-none absolute left-1.5 top-0 -translate-y-1/2 z-20 rounded px-1 py-px bg-[var(--danger)] font-mono text-[9.5px] font-bold leading-none text-white shadow-sm tabular-nums">
                          {minToTime(nowMin)}
                        </span>
                      </div>
                    )}

                    {/* Floating Pointer Move Ghost */}
                    {showMoveGhost && activeDragPreview && (
                      <div
                        className="pointer-events-none absolute left-1 right-1 z-30 flex flex-col justify-between rounded-xl border-2 border-dashed p-2 text-[11px] font-bold shadow-xl"
                        style={{
                          top: ((activeDragPreview.currentStartMin - H0 * 60) / 60) * HOUR_H,
                          height: Math.max(26, ((activeDragPreview.currentDur || 60) / 60) * HOUR_H),
                          borderColor: "var(--accent)",
                          background: "var(--accent-soft)",
                          color: "var(--accent)",
                          willChange: "transform",
                        }}
                      >
                        <span className="truncate">
                          {activeDragPreview.emoji ? `${activeDragPreview.emoji} ` : ""}
                          {activeDragPreview.title}
                        </span>
                        <span className="tabular-nums text-[9.5px] font-semibold opacity-90">
                          {minToTime(activeDragPreview.currentStartMin)} –{" "}
                          {minToTime(activeDragPreview.currentStartMin + (activeDragPreview.currentDur || 60))} ·{" "}
                          {fmtDur(activeDragPreview.currentDur || 60)}
                        </span>
                      </div>
                    )}

                    {/* Direct Drag-to-Create Ghost */}
                    {showCreateGhost && activeDragPreview && (
                      <div
                        className="pointer-events-none absolute left-1 right-1 z-30 flex flex-col justify-between rounded-xl border-2 border-[var(--accent)] bg-[var(--accent-soft)] p-2 text-[11px] font-bold shadow-xl"
                        style={{
                          top: ((activeDragPreview.currentStartMin - H0 * 60) / 60) * HOUR_H,
                          height: Math.max(26, (activeDragPreview.currentDur / 60) * HOUR_H),
                          color: "var(--accent)",
                          willChange: "transform",
                        }}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs">⚡</span>
                          <span className="font-bold truncate">New Time Block</span>
                        </div>
                        <div className="text-[10px] font-semibold tabular-nums opacity-90 mt-auto">
                          {minToTime(activeDragPreview.currentStartMin)} –{" "}
                          {minToTime(activeDragPreview.currentStartMin + activeDragPreview.currentDur)} ·{" "}
                          {fmtDur(activeDragPreview.currentDur)}
                        </div>
                      </div>
                    )}

                    {/* Scheduled and Focus blocks */}
                    {blocks.map((b) => {
                      const start = timeToMin(b.time ?? "09:00");
                      const isActiveTarget =
                        activeDragPreview &&
                        activeDragPreview.targetItemId === b.id &&
                        (activeDragPreview.mode === "resize-top" || activeDragPreview.mode === "resize-bottom");
                      const isMovingThis =
                        activeDragPreview &&
                        activeDragPreview.mode === "move" &&
                        activeDragPreview.targetItemId === b.id;

                      const displayStartMin = isActiveTarget
                        ? activeDragPreview.currentStartMin
                        : start;
                      const displayDuration = isActiveTarget
                        ? activeDragPreview.currentDur
                        : b.durationMin;
                      const top = ((displayStartMin - H0 * 60) / 60) * HOUR_H;
                      const h = Math.max(26, (displayDuration / 60) * HOUR_H);
                      const p = state.projects.find((x) => x.id === b.projectId);
                      const projColor = b.isFocusSession
                        ? "var(--ok)"
                        : b.done
                        ? "var(--ok)"
                        : b.isHabit
                        ? state.habits.find((hx) => hx.id === b.taskId)?.color || "var(--ok)"
                        : (p?.color ?? "var(--accent)");
                      const leftPct = (b.colIndex / b.numCols) * 100;
                      const widthPct = 100 / b.numCols;
                      const canDragOrResize = !b.done && !b.isFocusSession;

                      return (
                        <div
                          key={b.id}
                          onPointerDown={(e) => {
                            if (!canDragOrResize) return;
                            const blockRect = e.currentTarget.getBoundingClientRect();
                            const grabOffsetY = Math.max(0, e.clientY - blockRect.top);
                            startPointerSession(e, {
                              mode: "move",
                              source: "block",
                              targetItemId: b.id,
                              taskId: b.taskId,
                              blockId: b.blockId,
                              subtaskId: b.subtaskId ?? undefined,
                              label: b.label,
                              title: b.title,
                              emoji: b.emoji,
                              projectId: b.projectId,
                              isHabit: !!b.isHabit,
                              isContinuation: !!b.isContinuation,
                              originalDate: b.originalDate ?? b.date,
                              originalStartMin: b.originalStartMin ?? start,
                              originalDurationMin: b.originalDurationMin ?? b.durationMin,
                              sliceStartMin: start,
                              sliceDurMin: b.durationMin,
                              pointerStartX: e.clientX,
                              pointerStartY: e.clientY,
                              grabOffsetY,
                              lastClientX: e.clientX,
                              lastClientY: e.clientY,
                              currentDate: b.date,
                              currentStartMin: start,
                              currentDur: b.originalDurationMin ?? b.durationMin,
                              currentZone: "grid",
                              hasMoved: false,
                            });
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (justInteractedRef.current) return;
                            if (b.isHabit) {
                              toggleHabitCompletion(b.taskId, b.date);
                              return;
                            }
                            if (!b.isFocusSession) {
                              openTaskDialog({ taskId: b.taskId });
                            } else if (b.sessionId) {
                              const sess = state.sessions.find((s) => s.id === b.sessionId);
                              if (sess) setEditingSession(sess);
                            }
                          }}
                          className={cn(
                            "group absolute z-[5] overflow-hidden rounded-[8px] border text-[11px] select-none transition-colors",
                            b.isContinuation && "border-t-2 border-t-dashed",
                            b.done && "opacity-70",
                            isMovingThis && "opacity-35"
                          )}
                          style={{
                            top,
                            height: h,
                            left: `calc(${leftPct}% + 2px)`,
                            width: `calc(${widthPct}% - 4px)`,
                            touchAction: canDragOrResize ? "none" : "auto",
                            backgroundColor: b.isFocusSession
                              ? "color-mix(in srgb, var(--ok) 14%, var(--panel2))"
                              : b.done
                              ? "color-mix(in srgb, var(--ok) 10%, var(--panel2))"
                              : `color-mix(in srgb, ${projColor} ${b.snoozed ? 10 : 16}%, var(--panel2))`,
                            borderColor: b.isFocusSession
                              ? "color-mix(in srgb, var(--ok) 40%, var(--line))"
                              : b.done
                              ? "color-mix(in srgb, var(--ok) 35%, var(--line))"
                              : `color-mix(in srgb, ${projColor} 38%, var(--line))`,
                            cursor: canDragOrResize ? "grab" : "pointer",
                          }}
                          title={`${b.title}${b.label ? ` · ${b.label}` : ""} (${displayDuration}m)${
                            b.done ? " [COMPLETED]" : ""
                          } · ${minToTime(displayStartMin)}–${minToTime(displayStartMin + displayDuration)}`}
                        >
                          {/* Top resize handle (disabled on overnight continuation slices) */}
                          {canDragOrResize && !b.isContinuation && (
                            <div
                              onPointerDown={(e) => {
                                startPointerSession(e, {
                                  mode: "resize-top",
                                  source: "block",
                                  targetItemId: b.id,
                                  taskId: b.taskId,
                                  blockId: b.blockId,
                                  title: b.title,
                                  emoji: b.emoji,
                                  projectId: b.projectId,
                                  isHabit: !!b.isHabit,
                                  isContinuation: false,
                                  originalDate: b.originalDate ?? b.date,
                                  originalStartMin: b.originalStartMin ?? start,
                                  originalDurationMin: b.originalDurationMin ?? b.durationMin,
                                  sliceStartMin: start,
                                  sliceDurMin: b.durationMin,
                                  pointerStartX: e.clientX,
                                  pointerStartY: e.clientY,
                                  grabOffsetY: 0,
                                  lastClientX: e.clientX,
                                  lastClientY: e.clientY,
                                  currentDate: b.date,
                                  currentStartMin: start,
                                  currentDur: b.durationMin,
                                  currentZone: "grid",
                                  hasMoved: false,
                                });
                              }}
                              className="absolute top-0 left-0 right-0 h-2.5 cursor-ns-resize flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-20 hover:bg-black/10 dark:hover:bg-white/10"
                              title="Drag top edge to adjust start time (15m increments)"
                            >
                              <div className="w-5 h-0.5 rounded-full bg-white/60 dark:bg-white/40" />
                            </div>
                          )}

                          <div className="flex flex-col h-full px-2 py-0.5 overflow-hidden leading-tight">
                            {b.isContinuation && (
                              <span className="font-mono text-[9px] uppercase tracking-wider text-[var(--mut)] truncate">
                                Continued from yesterday
                              </span>
                            )}
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{ backgroundColor: projColor }}
                              />
                              {b.done ? (
                                <Check size={11} className="text-[var(--ok)] font-bold shrink-0" />
                              ) : b.isFocusSession ? (
                                <span className="text-[10px] shrink-0 text-[var(--ok)] font-mono">●</span>
                              ) : b.blockId ? (
                                <Layers size={10} className="text-[var(--accent)] shrink-0" />
                              ) : null}
                              <span
                                className={cn(
                                  "truncate font-semibold text-[11px] text-[var(--text)]",
                                  b.done && "line-through opacity-65"
                                )}
                              >
                                {b.emoji ? `${b.emoji} ` : ""}
                                {b.title}
                              </span>
                            </div>

                            {b.label && !b.isContinuation && (
                              <div className="text-[9.5px] font-medium text-[var(--accent)] truncate opacity-90">
                                {b.label}
                                {b.pauses && b.pauses.length > 0 && (
                                  <span className="ml-1 font-mono text-[9px] text-[var(--warn)]">
                                    ({b.pauses.length} {b.pauses.length === 1 ? "pause" : "pauses"})
                                  </span>
                                )}
                              </div>
                            )}

                            {h >= 34 && (
                              <div
                                className="font-mono tabular-nums text-[9.5px] font-medium mt-auto truncate"
                                style={{ color: "var(--mut)" }}
                              >
                                {minToTime(displayStartMin)}–{minToTime(displayStartMin + displayDuration)} · {fmtDur(displayDuration)}
                              </div>
                            )}
                          </div>

                          {/* Bottom resize handle */}
                          {canDragOrResize && (
                            <div
                              onPointerDown={(e) => {
                                startPointerSession(e, {
                                  mode: "resize-bottom",
                                  source: "block",
                                  targetItemId: b.id,
                                  taskId: b.taskId,
                                  blockId: b.blockId,
                                  title: b.title,
                                  emoji: b.emoji,
                                  projectId: b.projectId,
                                  isHabit: !!b.isHabit,
                                  isContinuation: !!b.isContinuation,
                                  originalDate: b.originalDate ?? b.date,
                                  originalStartMin: b.originalStartMin ?? start,
                                  originalDurationMin: b.originalDurationMin ?? b.durationMin,
                                  sliceStartMin: start,
                                  sliceDurMin: b.durationMin,
                                  pointerStartX: e.clientX,
                                  pointerStartY: e.clientY,
                                  grabOffsetY: 0,
                                  lastClientX: e.clientX,
                                  lastClientY: e.clientY,
                                  currentDate: b.date,
                                  currentStartMin: start,
                                  currentDur: b.durationMin,
                                  currentZone: "grid",
                                  hasMoved: false,
                                });
                              }}
                              className="absolute bottom-0 left-0 right-0 h-3 cursor-ns-resize flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-20 hover:bg-black/10 dark:hover:bg-white/10"
                              title="Drag bottom edge to adjust duration (15m increments)"
                            >
                              <div className="w-5 h-1 rounded-full bg-white/60 dark:bg-white/40 shadow-sm" />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* 4. Worked time footer */}
          <div className="flex border-t" style={{ borderColor: "var(--line)" }}>
            <div
              className="w-[50px] shrink-0 border-r h-[26px] flex items-center justify-end pr-1 text-[9px] font-bold uppercase text-mut"
              style={{ borderColor: "var(--line)" }}
            >
              worked
            </div>
            {days.map((iso) => (
              <div
                key={iso}
                className={cn(
                  "flex-1 border-r last:border-r-0 flex h-[26px] items-center justify-between px-2 text-[10px] font-bold",
                  view === "day" ? "min-w-0" : "min-w-[150px]"
                )}
                style={{ borderColor: "var(--line)", color: "var(--mut)" }}
              >
                <span>total</span>
                <span
                  className="tabular-nums"
                  style={{ color: (tracked.get(iso) ?? 0) > 0 ? "var(--ok)" : "var(--mut)" }}
                >
                  {fmtDur(tracked.get(iso) ?? 0)}
                </span>
              </div>
            ))}
          </div>
          </div>
        </div>
      </div>
      </div>

      <div className="text-[11.5px] font-medium" style={{ color: "var(--mut)" }}>
        Drag tasks, subtasks, or habits onto any slot · drag edges to resize (Esc to cancel) · click empty slot to schedule
      </div>

      {editingSession && (
        <EditSessionModal
          session={editingSession}
          tasks={state.tasks}
          projects={state.projects}
          onSave={(updated) => {
            set((st) => ({
              ...st,
              sessions: st.sessions.map((x) => (x.id === updated.id ? updated : x)),
            }));
            toast("Focus session updated", "ok");
          }}
          onDelete={(sessionId) => {
            set((st) => ({
              ...st,
              sessions: st.sessions.filter((x) => x.id !== sessionId),
            }));
            toast("Focus session deleted", "ok");
          }}
          onClose={() => setEditingSession(null)}
        />
      )}

      {quickBlockModal && (
        <QuickBlockSchedulerModal
          open={quickBlockModal.open}
          date={quickBlockModal.date}
          time={quickBlockModal.time}
          durationMin={quickBlockModal.durationMin}
          onClose={() => setQuickBlockModal(null)}
          onAssignTask={handleAssignBacklogTask}
          onCreateAndSchedule={handleCreateAndScheduleNewTask}
          onStartFocusNow={handleStartFocusFromBlock}
          tasks={state.tasks}
          projects={state.projects}
        />
      )}

      {renderFloatingDragBadge()}
    </div>
  );
}

/* ---------------- header & tray ---------------- */
function Header({
  view,
  setView,
  label,
  navigate,
  onToday,
  isTodayActive,
  busyNow,
  plannedMin,
  loggedMin,
  trayOpen,
  onToggleTray,
  railOpen,
  onToggleRail,
  unscheduledCount,
}: {
  view: CalView;
  setView: (v: CalView) => void;
  label: string;
  navigate: (d: -1 | 1) => void;
  onToday: () => void;
  isTodayActive: boolean;
  busyNow: string | null;
  plannedMin?: number;
  loggedMin?: number;
  trayOpen: boolean;
  onToggleTray: () => void;
  railOpen: boolean;
  onToggleRail: () => void;
  unscheduledCount: number;
}) {
  return (
    <div className="flex flex-col gap-3 w-full">
      <PageHeader
        eyebrow={
          <span className="inline-flex items-center gap-2 font-mono tabular-nums">
            <span
              className="inline-flex items-center gap-1.5 font-semibold"
              style={{ color: busyNow ? "var(--danger)" : "var(--ok)" }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: busyNow ? "var(--danger)" : "var(--ok)" }}
              />
              {busyNow ? `Busy · ${busyNow}` : "Free now"}
            </span>
            <span>·</span>
            <span>Planned {fmtDur(plannedMin || 0)} / Logged {fmtDur(loggedMin || 0)}</span>
          </span>
        }
        title={label}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ActionButton
              variant={isTodayActive ? "primary" : "secondary"}
              size="sm"
              onClick={onToday}
              title="Jump to Today"
            >
              Today
            </ActionButton>
            <div className="inline-flex items-center gap-0.5 rounded-[10px] border border-[var(--line)] bg-[var(--panel2)] p-0.5">
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--mut)] hover:bg-[var(--panel)] hover:text-[var(--text)] transition-colors cursor-pointer"
                title="Previous"
                aria-label="Previous"
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                onClick={() => navigate(1)}
                className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--mut)] hover:bg-[var(--panel)] hover:text-[var(--text)] transition-colors cursor-pointer"
                title="Next"
                aria-label="Next"
              >
                <ChevronRight size={15} />
              </button>
            </div>
            <ActionButton
              variant={railOpen ? "secondary" : "ghost"}
              size="sm"
              onClick={onToggleRail}
              className="hidden lg:inline-flex"
              aria-expanded={railOpen}
              title={railOpen ? "Hide Calendar Rail" : "Show Calendar Rail"}
            >
              <PanelLeft size={14} />
              <span>{railOpen ? "Hide Rail" : "Rail"}</span>
            </ActionButton>
            <ActionButton
              variant={trayOpen ? "primary" : "secondary"}
              size="sm"
              onClick={onToggleTray}
              data-testid="calendar-tasks-drawer-toggle"
              aria-expanded={trayOpen}
              title="Toggle Unscheduled Tasks Drawer"
            >
              <Inbox size={14} />
              <span>Tasks</span>
              <span className="font-mono text-[11px] opacity-85">({unscheduledCount})</span>
            </ActionButton>
          </div>
        }
      />

      <SlidingPillTabs<CalView>
        layoutId="calendar-view-tabs"
        value={view}
        onChange={setView}
        tabs={[
          { id: "schedule", label: "Schedule" },
          { id: "day", label: "Day" },
          { id: "3day", label: "3D" },
          { id: "week", label: "Week" },
          { id: "month", label: "Month" },
        ]}
      />
    </div>
  );
}

function Tray({
  unscheduled,
  isHot,
  onPointerStart,
  justInteractedRef,
  overdueCount,
  onAutoScheduleOverdue,
}: {
  unscheduled: UnscheduledItem[];
  isHot: boolean;
  onPointerStart: (
    e: React.PointerEvent,
    opts: {
      source: "tray-task" | "tray-subtask";
      taskId: string;
      blockId?: string;
      subtaskId?: string;
      title: string;
      label?: string;
      emoji?: string | null;
      projectId: string;
      durationMin: number;
    }
  ) => void;
  justInteractedRef: React.MutableRefObject<boolean>;
  overdueCount?: number;
  onAutoScheduleOverdue?: () => void;
}) {
  const { state, openTaskDialog } = useApp();
  const [expandedTaskIds, setExpandedTaskIds] = useState<Set<string>>(() => new Set());

  const toggleExpand = (taskId: string) => {
    setExpandedTaskIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  };

  return (
    <div
      data-calendar-tray="true"
      className={cn(
        "flex flex-col gap-3 w-full transition-colors",
        isHot && "rounded-[12px] p-2 ring-2 ring-[var(--accent)] bg-[var(--accent-soft)]"
      )}
    >
      <div className="flex flex-col gap-2">
        {!!overdueCount && overdueCount > 0 && onAutoScheduleOverdue && (
          <ActionButton
            variant="secondary"
            size="sm"
            onClick={onAutoScheduleOverdue}
            className="w-full justify-center border-[var(--accent)]/40 text-[var(--accent)]"
            title="Auto-place overdue tasks into today's open time slots"
          >
            <span>Auto-schedule overdue ({overdueCount})</span>
          </ActionButton>
        )}
      </div>
      {unscheduled.length === 0 && !isHot && (
        <span className="text-[12.5px] leading-relaxed" style={{ color: "var(--mut)" }}>
          Everything is scheduled. Drag a block here to unblock time.
        </span>
      )}
      <div className="flex flex-col gap-1.5">
      {unscheduled.map((item, idx) => {
        const p = state.projects.find((x) => x.id === item.projectId);
        const hasSubtasks = !!item.subtasks && item.subtasks.length > 0;
        const isExpanded = expandedTaskIds.has(item.taskId);

        return (
          <div
            key={item.blockId ? `${item.taskId}-${item.blockId}` : `${item.taskId}-${idx}`}
            className="flex flex-col gap-1"
          >
            <div
              onPointerDown={(e) =>
                onPointerStart(e, {
                  source: "tray-task",
                  taskId: item.taskId,
                  blockId: item.blockId,
                  title: item.title,
                  label: item.label,
                  emoji: item.emoji,
                  projectId: item.projectId,
                  durationMin: item.durationMin || 60,
                })
              }
              onClick={() => {
                if (justInteractedRef.current) return;
                openTaskDialog({ taskId: item.taskId });
              }}
              className="flex items-center gap-1.5 rounded-[8px] border bg-[var(--panel)] px-2.5 py-1.5 text-[11.5px] font-medium hover:bg-[var(--panel2)] transition-colors select-none cursor-grab"
              style={{
                touchAction: "none",
                borderColor: `color-mix(in srgb, ${p?.color ?? "var(--accent)"} 45%, var(--line))`,
              }}
              title={`${item.title}${item.label ? ` · ${item.label}` : ""} (${item.durationMin}m) — drag onto calendar`}
            >
              <span className="h-2 w-2 rounded-full shrink-0" style={{ background: p?.color || "var(--accent)" }} />
              <span className="truncate flex-1 min-w-0">
                {item.emoji ? `${item.emoji} ` : ""}{item.title}
              </span>
              {item.label && <span className="text-[10px] text-[var(--accent)] shrink-0">[{item.label}]</span>}
              <span className="font-mono text-[10px] tabular-nums shrink-0" style={{ color: "var(--mut)" }}>
                {item.durationMin}m
              </span>
              {hasSubtasks && (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleExpand(item.taskId);
                  }}
                  aria-label={isExpanded ? "Collapse subtasks" : "Expand subtasks"}
                  className="ml-0.5 rounded p-0.5 hover:bg-[var(--panel2)] text-[var(--mut)] cursor-pointer"
                >
                  {isExpanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                </button>
              )}
            </div>

            {hasSubtasks &&
              isExpanded &&
              item.subtasks!.map((st) => (
                <div
                  key={st.id}
                  onPointerDown={(e) =>
                    onPointerStart(e, {
                      source: "tray-subtask",
                      taskId: item.taskId,
                      subtaskId: st.id,
                      title: st.title,
                      label: st.title,
                      emoji: item.emoji,
                      projectId: item.projectId,
                      durationMin: st.estimateMin || 30,
                    })
                  }
                  className="chip shrink-0 !py-0.5 !px-2 text-[11px] border-dashed select-none hover:scale-[1.03] transition-transform"
                  style={{
                    touchAction: "none",
                    borderColor: `color-mix(in srgb, ${p?.color ?? "var(--accent)"} 45%, var(--line))`,
                    cursor: "grab",
                  }}
                  title={`Drag subtask “${st.title}” onto calendar`}
                >
                  <span style={{ color: "var(--accent)" }}>↳</span>
                  <span>{st.title}</span>
                  <span className="tabular-nums" style={{ color: "var(--mut)" }}>
                    · {st.estimateMin || 30}m
                  </span>
                </div>
              ))}
          </div>
        );
      })}
      </div>
    </div>
  );
}
