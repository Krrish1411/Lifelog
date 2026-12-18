import React from "react";
import { Moon, Plus, Search, Sun } from "lucide-react";
import type { ViewId } from "../../types";
import { PRIMARY_NAV, prefetchView } from "./viewLoaders";
import { Logo } from "./ShellChrome";
import { cn } from "../ui";

interface MonoSwissShellProps {
  view: ViewId;
  dueToday: number;
  isLight: boolean;
  onToggleTheme: () => void;
  onSelectView: (id: ViewId) => void;
  onOpenPalette: () => void;
  onOpenNewTask: () => void;
  children: React.ReactNode;
}

export function MonoSwissShell({
  view,
  dueToday,
  isLight,
  onToggleTheme,
  onSelectView,
  onOpenPalette,
  onOpenNewTask,
  children,
}: MonoSwissShellProps) {
  return (
    <div className="min-h-screen w-full" data-testid="engine-shell-swiss">
      <header
        className="sticky top-0 z-40 hidden lg:flex items-center justify-between gap-6 border-b border-[var(--line)] bg-[var(--surface-solid)] px-8 py-3.5"
        style={{ paddingTop: "calc(14px + var(--safe-top, 0px))" }}
      >
        <div className="flex items-center gap-6 min-w-0">
          <Logo />
          <nav className="flex items-center gap-5 overflow-x-auto scrollbar-none" aria-label="Primary Editorial Navigation">
            {PRIMARY_NAV.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-active={active}
                  onMouseEnter={() => prefetchView(item.id)}
                  onClick={() => onSelectView(item.id)}
                  className={cn(
                    "ll-swiss-nav-link shrink-0 text-[13px] font-medium transition-colors cursor-pointer",
                    active ? "text-[var(--text)] font-semibold" : "text-[var(--mut)] hover:text-[var(--text)]"
                  )}
                >
                  {item.label}
                  {item.id === "tasks" && dueToday > 0 && (
                    <span className="ml-1.5 font-mono text-[11px] text-[var(--accent)]">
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
            className="flex h-8 w-8 items-center justify-center rounded-[3px] border border-[var(--line)] text-[var(--mut)] hover:border-[var(--text)] hover:text-[var(--text)] cursor-pointer"
          >
            {isLight ? <Moon size={13} /> : <Sun size={13} />}
          </button>
          <button
            type="button"
            onClick={onOpenPalette}
            className="flex items-center gap-2 rounded-[3px] border border-[var(--line)] px-2.5 py-1.5 text-[12px] text-[var(--mut)] hover:border-[var(--text)] hover:text-[var(--text)] cursor-pointer"
          >
            <Search size={13} />
            <span className="font-mono text-[11px]">⌘K</span>
          </button>
          <button
            type="button"
            onClick={onOpenNewTask}
            className="flex items-center gap-1.5 rounded-[3px] bg-[var(--accent)] px-3 py-1.5 text-[12px] font-semibold text-[var(--on-accent)] cursor-pointer"
          >
            <Plus size={13} /> New
          </button>
        </div>
      </header>

      {/* Pure Full-Width Editorial Canvas — Zero Sidebars */}
      <main className="zoomable mx-auto w-full max-w-[1180px] px-4 pt-[calc(68px+var(--safe-top,0px))] pb-24 lg:px-10 lg:py-8">
        {children}
      </main>
    </div>
  );
}
