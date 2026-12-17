import { memo } from "react";
import { motion } from "framer-motion";
import { Flame, ListTodo, Menu, Moon, Plus, Search, Sun } from "lucide-react";
import type { ThemeMode, ViewId } from "../../types";
import { useApp } from "../../store";
import { useTimerTick } from "../../context/TimerTickContext";
import { fmtDur, fmtHMS, sessionSeconds } from "../../utils/core";
import { triggerHaptic } from "../../utils/native";
import { SPRING_SNAPPY } from "../../utils/motion";
import { Btn, cn } from "../ui";
import { Logo, ShellClock } from "./ShellChrome";
import { ALL_NAV, NAV_SECTIONS, prefetchView } from "./viewLoaders";

export const MobileTopBar = memo(function MobileTopBar({
  view,
  activeLabel,
  themeMode,
  onOpenTasksDrawer,
  onToggleTheme,
  onOpenPalette,
  onOpenNewTask,
}: {
  view: ViewId;
  activeLabel: string;
  themeMode: ThemeMode;
  onOpenTasksDrawer: () => void;
  onToggleTheme: () => void;
  onOpenPalette: () => void;
  onOpenNewTask: () => void;
}) {
  return (
    <header
      className="fixed top-0 inset-x-0 z-40 flex flex-col border-b select-none md:hidden"
      style={{
        background: "var(--panel)",
        borderColor: "var(--line)",
        paddingTop: "var(--safe-top)",
      }}
    >
      <div className="flex h-14 items-center justify-between px-3.5">
        <div className="flex items-center gap-2 min-w-0">
          {view === "tasks" && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                onOpenTasksDrawer();
              }}
              className="rounded-xl p-2 transition-colors hover:bg-[var(--panel2)] active:scale-95 cursor-pointer text-[var(--text)] shrink-0"
              title="Task filters & projects"
              aria-label="Open task filters"
            >
              <Menu size={20} />
            </button>
          )}
          {view === "notes" && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                window.dispatchEvent(new CustomEvent("lifelog:open-notes-drawer"));
              }}
              className="rounded-xl p-2 transition-colors hover:bg-[var(--panel2)] active:scale-95 cursor-pointer text-[var(--text)] shrink-0"
              title="Folders & Notes"
              aria-label="Open folders and notes"
            >
              <Menu size={20} />
            </button>
          )}
          <Logo small />
          <span className="font-display text-[16px] font-bold truncate max-w-[160px] sm:max-w-[240px] text-[var(--text)]">
            {activeLabel}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex h-9 w-9 items-center justify-center rounded-xl border transition-colors cursor-pointer"
            style={{ borderColor: "var(--line)", color: "var(--mut)", background: "var(--panel2)" }}
            title="Toggle dark/light theme"
            aria-label="Toggle theme"
          >
            {themeMode === "dark" ? <Sun size={15} /> : <Moon size={15} />}
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              onOpenPalette();
            }}
            className="flex h-9 w-9 items-center justify-center rounded-xl border transition-colors cursor-pointer"
            style={{ borderColor: "var(--line)", color: "var(--mut)", background: "var(--panel2)" }}
            title="Search"
            aria-label="Search"
          >
            <Search size={15} />
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic("medium");
              onOpenNewTask();
            }}
            className="flex h-9 w-9 items-center justify-center rounded-xl transition-transform active:scale-95 cursor-pointer"
            style={{ background: "var(--accent)", color: "var(--on-accent)" }}
            title="New task"
            aria-label="New task"
          >
            <Plus size={17} strokeWidth={2.5} />
          </button>
        </div>
      </div>
    </header>
  );
});

export const ControlTopBar = memo(function ControlTopBar({
  view,
  themeMode,
  onSelectView,
  onToggleTheme,
  onOpenPalette,
  onOpenNewTask,
}: {
  view: ViewId;
  themeMode: ThemeMode;
  onSelectView: (id: ViewId) => void;
  onToggleTheme: () => void;
  onOpenPalette: () => void;
  onOpenNewTask: () => void;
}) {
  const renderHorizontalItem = (n: (typeof ALL_NAV)[number]) => {
    const active = view === n.id;
    const Icon = n.icon;
    return (
      <button
        key={n.id}
        type="button"
        onClick={() => onSelectView(n.id)}
        onFocus={() => prefetchView(n.id)}
        className="relative flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] font-bold transition-colors cursor-pointer"
        style={{ color: active ? "var(--accent)" : "var(--mut)" }}
        onMouseEnter={(e) => {
          prefetchView(n.id);
          if (!active) e.currentTarget.style.color = "var(--text)";
        }}
        onMouseLeave={(e) => {
          if (!active) e.currentTarget.style.color = "var(--mut)";
        }}
      >
        {active && (
          <motion.span
            layoutId="nav-active-pill-h"
            transition={SPRING_SNAPPY}
            className="absolute inset-0 rounded-lg border"
            style={{
              background: "var(--accent-soft)",
              borderColor: "color-mix(in srgb, var(--accent) 26%, transparent)",
            }}
          />
        )}
        <Icon size={15} className="relative z-10" />
        <span className="relative z-10">{n.label}</span>
      </button>
    );
  };

  return (
    <header
      className="fixed top-0 inset-x-0 z-40 hidden h-[56px] items-center gap-3 border-b px-5 md:flex select-none"
      style={{ background: "var(--panel)", borderColor: "var(--line)" }}
    >
      <Logo small />
      <nav className="flex flex-1 items-center gap-1 overflow-x-auto" aria-label="Primary Navigation">
        {NAV_SECTIONS.map((sec, sIdx) => (
          <div key={sec.title} className="flex items-center gap-1">
            {sIdx > 0 && <div className="mx-1.5 h-4 border-r" style={{ borderColor: "var(--line)" }} />}
            {sec.items.map(renderHorizontalItem)}
          </div>
        ))}
      </nav>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleTheme}
          className="flex h-8 w-8 items-center justify-center rounded-lg border transition-colors hover:border-[var(--accent)] cursor-pointer"
          style={{ borderColor: "var(--line)", color: "var(--mut)", background: "var(--panel2)" }}
          title="Toggle theme"
          aria-label="Toggle theme"
        >
          {themeMode === "dark" ? <Sun size={14} /> : <Moon size={14} />}
        </button>

        <button
          type="button"
          onClick={onOpenPalette}
          className="flex h-8 w-8 items-center justify-center rounded-lg border transition-colors hover:border-[var(--accent)] cursor-pointer"
          style={{ borderColor: "var(--line)", color: "var(--mut)", background: "var(--panel2)" }}
          title="Search (Ctrl+K)"
          aria-label="Search"
        >
          <Search size={14} />
        </button>

        <ShellClock />

        <Btn variant="primary" size="sm" onClick={onOpenNewTask}>
          <Plus size={13} /> Task
        </Btn>
      </div>
    </header>
  );
});

function ActiveSessionBadge({ onGoFocus }: { onGoFocus: () => void }) {
  const { state } = useApp();
  const timerTick = useTimerTick();
  void timerTick;
  const running = state.sessions.find((s) => s.status === "running");
  if (!running) return null;

  return (
    <button
      type="button"
      onClick={onGoFocus}
      className="ml-auto flex items-center gap-2 rounded-lg px-2.5 py-1 font-mono text-[12.5px] font-bold tnum transition-opacity hover:opacity-80 cursor-pointer"
      style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
    >
      <span
        className="h-[7px] w-[7px] rounded-full"
        style={{ background: "var(--ok)", animation: "nowpulse 1.6s infinite" }}
      />
      {running.mode} · {fmtHMS(sessionSeconds(running))}
    </button>
  );
}

export const StatusBarFooter = memo(function StatusBarFooter({
  dueToday,
  todayMin,
  focusStreak,
  leftOffsetPx = 0,
  onGoFocus,
}: {
  dueToday: number;
  todayMin: number;
  focusStreak: number;
  leftOffsetPx?: number;
  onGoFocus: () => void;
}) {
  const { state } = useApp();
  const hasRunning = state.sessions.some((s) => s.status === "running");

  return (
    <footer
      className={cn(
        "fixed bottom-0 right-0 z-40 hidden h-[52px] items-center gap-4 border-t px-5 md:flex select-none",
        leftOffsetPx > 0 && "border-l"
      )}
      style={{
        left: `${leftOffsetPx}px`,
        background: "var(--panel)",
        borderColor: "var(--line)",
      }}
    >
      <span className="chip !py-0.5 text-[11px]">
        <Flame size={11} style={{ color: "var(--accent)" }} /> {fmtDur(todayMin)} today
      </span>
      <span className="chip !py-0.5 text-[11px]">
        <ListTodo size={11} style={{ color: "var(--mut)" }} /> {dueToday} due
      </span>
      <span className="chip !py-0.5 text-[11px]">
        <Flame size={11} style={{ color: "var(--accent)" }} /> {focusStreak}d focus streak
      </span>

      <ActiveSessionBadge onGoFocus={onGoFocus} />

      <span
        className={cn("ml-auto text-[10.5px] font-bold tracking-wider", hasRunning && "ml-0")}
        style={{ color: "var(--mut)" }}
      >
        Crafted by <span className="font-extrabold text-[var(--accent)] tracking-tight">Krish Patel</span> · AES-256 Local Only
      </span>
    </footer>
  );
});
