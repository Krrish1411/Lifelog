import { memo } from "react";
import { ArrowLeft, Moon, PanelLeftClose, PanelLeftOpen, Pause, Play, Plus, Search, Square, Sun } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import type { ViewId } from "../../types";
import { useApp } from "../../store";
import { useTimerTick } from "../../context/TimerTickContext";
import { useContextualSidebarState } from "../../context/ContextualSidebarContext";
import { fmtHMS, sessionSeconds } from "../../utils/core";
import { playTimerStopSound, playTimerToggleSound } from "../../utils/audio";
import { dismissRunningTimerNotification, triggerHaptic } from "../../utils/native";
import { contextualSidebarVariants } from "../../utils/motion";
import { cn } from "../ui";
import { Logo } from "./ShellChrome";
import { PRIMARY_NAV, prefetchView } from "./viewLoaders";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  view: ViewId;
  dueToday: number;
  isLight: boolean;
  onToggleTheme: () => void;
  onSelectView: (id: ViewId) => void;
  onOpenPalette: () => void;
  onOpenNewTask: () => void;
}

function SidebarMiniTimer({ collapsed, onOpenFocus }: { collapsed: boolean; onOpenFocus: () => void }) {
  const { state, set, toast } = useApp();
  const tick = useTimerTick();
  void tick;
  const running = state.sessions.find((s) => s.status === "running");
  if (!running) return null;

  const isPaused = running.pauses.length > 0 && running.pauses[running.pauses.length - 1].resumeAt === null;
  const elapsedSec = sessionSeconds(running);
  const remainingSec = running.plannedMin ? Math.max(0, running.plannedMin * 60 - elapsedSec) : null;
  const display = remainingSec !== null ? fmtHMS(remainingSec) : fmtHMS(elapsedSec);
  const task = state.tasks.find((t) => t.id === running.taskId);
  const label = running.mode === "break" ? "Break" : task?.title ?? "Focus";

  const togglePause = () => {
    playTimerToggleSound(!isPaused);
    triggerHaptic("light");
    const ts = Date.now();
    set((s) => ({
      ...s,
      sessions: s.sessions.map((x) => {
        if (x.id !== running.id) return x;
        if (isPaused) {
          return {
            ...x,
            updatedAt: ts,
            pauses: x.pauses.map((p, i) => (i === x.pauses.length - 1 ? { ...p, resumeAt: ts } : p)),
          };
        }
        return { ...x, updatedAt: ts, pauses: [...x.pauses, { at: ts, resumeAt: null }] };
      }),
    }));
  };

  const stop = () => {
    playTimerStopSound();
    triggerHaptic("medium");
    const ts = Date.now();
    set((s) => ({
      ...s,
      sessions: s.sessions.map((x) =>
        x.id === running.id
          ? {
              ...x,
              endedAt: ts,
              status: "stopped",
              updatedAt: ts,
              pauses: x.pauses.map((p) => (p.resumeAt ? p : { ...p, resumeAt: ts })),
            }
          : x
      ),
    }));
    dismissRunningTimerNotification();
    toast("Focus session saved", "ok");
  };

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={onOpenFocus}
        title={`${label} · ${display}`}
        className="mx-auto flex h-10 w-10 flex-col items-center justify-center rounded-[10px] border border-[var(--accent)] bg-[var(--accent-soft)] font-mono text-[10px] font-bold tabular-nums text-[var(--text)] cursor-pointer"
      >
        <span>{display.slice(0, 5)}</span>
      </button>
    );
  }

  return (
    <div className="rounded-[12px] border border-[var(--line)] bg-[var(--panel)] p-2.5">
      <button
        type="button"
        onClick={onOpenFocus}
        className="flex w-full items-center justify-between gap-2 text-left cursor-pointer"
      >
        <span className="flex items-center gap-1.5 min-w-0">
          <span
            className="h-2 w-2 rounded-full shrink-0"
            style={{ background: isPaused ? "var(--warn)" : "var(--ok)" }}
          />
          <span className="truncate text-[11.5px] font-semibold text-[var(--text)]">{label}</span>
        </span>
        <span className="font-mono text-[12px] font-bold tabular-nums text-[var(--accent)] shrink-0">
          {display}
        </span>
      </button>
      <div className="mt-2 flex items-center gap-1.5">
        <button
          type="button"
          onClick={togglePause}
          className="flex-1 inline-flex items-center justify-center gap-1 rounded-[8px] border border-[var(--line)] bg-[var(--panel2)] py-1 text-[11px] font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
        >
          {isPaused ? <Play size={11} /> : <Pause size={11} />}
          <span>{isPaused ? "Resume" : "Pause"}</span>
        </button>
        <button
          type="button"
          onClick={stop}
          aria-label="Stop focus timer"
          className="inline-flex items-center justify-center rounded-[8px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-1 text-[11px] font-semibold text-[var(--danger)] hover:border-[var(--danger)] cursor-pointer"
        >
          <Square size={11} />
        </button>
      </div>
    </div>
  );
}

export const Sidebar = memo(function Sidebar({
  collapsed,
  onToggleCollapse,
  view,
  dueToday,
  isLight,
  onToggleTheme,
  onSelectView,
  onOpenPalette,
  onOpenNewTask,
}: SidebarProps) {
  const { contextual } = useContextualSidebarState();

  return (
    <aside
      data-testid="engine-shell-bento-sidebar"
      className={cn(
        "fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-[var(--line)] bg-[var(--sidebar)] lg:flex select-none overflow-y-auto overflow-x-hidden scrollbar-none transition-[width] duration-150",
        collapsed ? "w-[64px] px-2 py-3.5" : "w-[216px] px-3 py-3.5"
      )}
    >
      <div className={cn("flex items-center", collapsed ? "flex-col gap-2" : "justify-between gap-2 px-0.5")}>
        <Logo small={collapsed} />
        <button
          type="button"
          onClick={onToggleCollapse}
          className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-transparent text-[var(--mut)] hover:border-[var(--line)] hover:bg-[var(--panel2)] hover:text-[var(--text)] transition-colors cursor-pointer shrink-0"
          title={collapsed ? "Expand sidebar ([)" : "Collapse sidebar ([)"}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <PanelLeftOpen size={15} strokeWidth={1.75} /> : <PanelLeftClose size={15} strokeWidth={1.75} />}
        </button>
      </div>

      <div className="mt-3 pb-3 border-b border-[var(--line)]">
        <button
          type="button"
          onClick={onOpenPalette}
          className={cn(
            "flex items-center rounded-[10px] border border-[var(--line)] bg-[var(--panel)] text-[var(--mut)] hover:border-[var(--accent)] hover:text-[var(--text)] transition-colors cursor-pointer",
            collapsed ? "mx-auto h-9 w-10 justify-center" : "w-full gap-2 px-2.5 h-9 text-[12.5px] font-medium"
          )}
          title="Quick Capture & Command Palette (Ctrl+K)"
          aria-label="Open command palette"
        >
          <Search size={14} strokeWidth={1.8} />
          {!collapsed && (
            <>
              <span className="truncate">Quick Capture…</span>
              <kbd className="ml-auto font-mono text-[10px] px-1.5 py-px rounded-[6px] border border-[var(--line)] bg-[var(--panel2)]">
                ⌘K
              </kbd>
            </>
          )}
        </button>
      </div>

      {collapsed ? (
        <nav className="mt-3 flex flex-1 flex-col gap-1 overflow-y-auto scrollbar-none" aria-label="Primary Navigation">
          {PRIMARY_NAV.map((n) => {
            const active = view === n.id || (view === "review" && n.id === "daylog");
            const Icon = n.icon;
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => onSelectView(n.id)}
                onMouseEnter={() => prefetchView(n.id)}
                onFocus={() => prefetchView(n.id)}
                title={n.label}
                aria-label={n.label}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative mx-auto flex h-10 w-10 items-center justify-center rounded-[10px] transition-colors cursor-pointer",
                  active
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "text-[var(--mut)] hover:bg-[var(--panel2)] hover:text-[var(--text)]"
                )}
              >
                <Icon size={16} strokeWidth={1.85} className="shrink-0" />
                {n.id === "tasks" && dueToday > 0 && (
                  <span
                    className={cn(
                      "absolute -top-1 -right-1 flex h-[16px] min-w-[16px] items-center justify-center rounded-full px-1 font-mono text-[10.5px] font-bold tabular-nums",
                      active
                        ? "bg-[var(--on-accent)]/20 text-[var(--on-accent)]"
                        : "bg-[var(--accent-soft)] text-[var(--accent)]"
                    )}
                  >
                    {dueToday}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          {contextual ? (
            <motion.div
              key={`ctx-${contextual.id}`}
              custom={1}
              variants={contextualSidebarVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className="mt-3 flex flex-1 flex-col min-h-0"
              data-testid="contextual-sidebar-takeover"
            >
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  contextual.onBack();
                }}
                className="mb-3 flex w-full shrink-0 items-center gap-2 rounded-[10px] border border-[var(--line)] bg-[var(--panel2)] px-2.5 py-2 text-[12.5px] font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
              >
                <ArrowLeft size={14} />
                <span className="truncate">Back · {contextual.title}</span>
              </button>
              <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none">
                {contextual.content}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="main-rail"
              custom={-1}
              variants={contextualSidebarVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className="mt-3 flex flex-1 flex-col min-h-0"
            >
              <nav className="flex flex-1 flex-col gap-1 overflow-y-auto scrollbar-none" aria-label="Primary Navigation">
                {PRIMARY_NAV.map((n) => {
                  const active = view === n.id || (view === "review" && n.id === "daylog");
                  const Icon = n.icon;
                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => onSelectView(n.id)}
                      onMouseEnter={() => prefetchView(n.id)}
                      onFocus={() => prefetchView(n.id)}
                      aria-label={n.label}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-[13px] font-semibold transition-colors cursor-pointer",
                        active
                          ? "bg-[var(--accent)] text-[var(--on-accent)]"
                          : "text-[var(--mut)] hover:bg-[var(--panel2)] hover:text-[var(--text)]"
                      )}
                    >
                      <Icon size={16} strokeWidth={1.85} className="shrink-0" />
                      <span className="truncate flex-1">{n.label}</span>
                      {n.id === "tasks" && dueToday > 0 && (
                        <span
                          className={cn(
                            "ml-auto rounded-full px-1.5 py-px font-mono text-[10.5px] font-bold tabular-nums",
                            active
                              ? "bg-[var(--on-accent)]/20 text-[var(--on-accent)]"
                              : "bg-[var(--accent-soft)] text-[var(--accent)]"
                          )}
                        >
                          {dueToday}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </motion.div>
          )}
        </AnimatePresence>
      )}

      <div className={cn("mt-auto pt-3 border-t border-[var(--line)] flex flex-col gap-2", collapsed && "items-center")}>
        <SidebarMiniTimer collapsed={collapsed} onOpenFocus={() => onSelectView("focus")} />
        <div className={cn("flex items-center gap-1.5", collapsed ? "flex-col" : "w-full")}>
          <button
            type="button"
            onClick={onOpenNewTask}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-[10px] bg-[var(--accent)] text-[var(--on-accent)] font-semibold transition-transform active:scale-[0.965] hover:brightness-105 cursor-pointer",
              collapsed ? "h-10 w-10" : "min-h-[38px] flex-1 px-3 text-[13px]"
            )}
            title="New task (Ctrl+N)"
            aria-label="New task"
          >
            <Plus size={16} strokeWidth={2.2} />
            {!collapsed && <span>New Task</span>}
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            title={isLight ? "Switch to Dark Mode" : "Switch to Light Mode"}
            aria-label={isLight ? "Switch to Dark Mode" : "Switch to Light Mode"}
            className={cn(
              "flex items-center justify-center rounded-[10px] border border-[var(--line)] bg-[var(--panel)] text-[var(--mut)] hover:border-[var(--accent)] hover:text-[var(--text)] cursor-pointer shrink-0",
              collapsed ? "h-9 w-10" : "h-[38px] w-[38px]"
            )}
          >
            {isLight ? <Moon size={14} /> : <Sun size={14} />}
          </button>
        </div>
      </div>
    </aside>
  );
});
