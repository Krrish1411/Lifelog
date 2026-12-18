import React from "react";
import { Moon, Plus, Search, Sun } from "lucide-react";
import type { ViewId } from "../../types";
import { PRIMARY_NAV, prefetchView } from "./viewLoaders";
import { Logo } from "./ShellChrome";
import { cn } from "../ui";

interface PulseNeoPopShellProps {
  view: ViewId;
  dueToday: number;
  isLight: boolean;
  onToggleTheme: () => void;
  onSelectView: (id: ViewId) => void;
  onOpenPalette: () => void;
  onOpenNewTask: () => void;
  children: React.ReactNode;
}

export function PulseNeoPopShell({
  view,
  dueToday,
  isLight,
  onToggleTheme,
  onSelectView,
  onOpenPalette,
  onOpenNewTask,
  children,
}: PulseNeoPopShellProps) {
  return (
    <div className="min-h-screen w-full" data-testid="engine-shell-neopop">
      <header
        className="sticky top-0 z-40 hidden lg:flex items-center justify-between gap-4 border-b-2 border-[var(--engine-border)] bg-[var(--surface-solid)] px-7 py-3"
        style={{ paddingTop: "calc(12px + var(--safe-top, 0px))" }}
      >
        <div className="flex items-center gap-5 min-w-0">
          <Logo />
          <nav
            className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5"
            aria-label="Pulse Neo-Pop Navigation"
          >
            {PRIMARY_NAV.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => prefetchView(item.id)}
                  onClick={() => onSelectView(item.id)}
                  className={cn(
                    "ll-btn shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-bold transition-transform cursor-pointer",
                    active
                      ? "border-[var(--engine-border)] bg-[var(--accent)] text-[var(--on-accent)] -translate-y-px"
                      : "border-transparent bg-transparent text-[var(--mut)] hover:border-[var(--engine-border)] hover:bg-[var(--panel2)] hover:text-[var(--text)]"
                  )}
                  style={
                    active
                      ? undefined
                      : { borderColor: "transparent", boxShadow: "none" }
                  }
                >
                  <span>{item.label}</span>
                  {item.id === "tasks" && dueToday > 0 && (
                    <span className="ll-neopop-badge rounded-[6px] px-1.5 py-px font-mono text-[10px] font-extrabold leading-none">
                      {dueToday}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            title={isLight ? "Switch to Dark Mode" : "Switch to Light Mode"}
            aria-label={isLight ? "Switch to Dark Mode" : "Switch to Light Mode"}
            className="ll-btn flex h-9 w-9 items-center justify-center border-2 border-[var(--engine-border)] bg-[var(--panel2)] text-[var(--text)] cursor-pointer"
          >
            {isLight ? <Moon size={15} /> : <Sun size={15} />}
          </button>

          <button
            type="button"
            onClick={onOpenPalette}
            className="ll-btn flex items-center gap-2 border-2 border-[var(--engine-border)] bg-[var(--panel2)] px-3 py-1.5 text-[12px] font-bold text-[var(--text)] cursor-pointer"
          >
            <Search size={13} />
            <span className="font-mono text-[11px]">⌘K</span>
          </button>

          <button
            type="button"
            onClick={onOpenNewTask}
            className="ll-btn flex items-center gap-1.5 border-2 border-[var(--engine-border)] bg-[var(--accent)] px-3.5 py-1.5 text-[12.5px] font-extrabold text-[var(--on-accent)] cursor-pointer"
          >
            <Plus size={14} strokeWidth={2.5} /> New
          </button>
        </div>
      </header>

      <main className="zoomable mx-auto w-full max-w-[1220px] px-4 pt-[calc(68px+var(--safe-top,0px))] pb-24 lg:px-8 lg:py-7">
        {children}
      </main>
    </div>
  );
}
