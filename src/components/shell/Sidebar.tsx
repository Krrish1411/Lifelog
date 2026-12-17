import { memo } from "react";
import { Moon, PanelLeftClose, PanelLeftOpen, Plus, Search, Sun } from "lucide-react";
import type { ThemeMode, ViewId } from "../../types";
import { cn } from "../ui";
import { Logo, ShellClock } from "./ShellChrome";
import { ALL_NAV, NAV_SECTIONS, prefetchView } from "./viewLoaders";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  view: ViewId;
  themeMode: ThemeMode;
  dueToday: number;
  onSelectView: (id: ViewId) => void;
  onToggleTheme: () => void;
  onOpenPalette: () => void;
  onOpenNewTask: () => void;
}

export const Sidebar = memo(function Sidebar({
  collapsed,
  onToggleCollapse,
  view,
  themeMode,
  dueToday,
  onSelectView,
  onToggleTheme,
  onOpenPalette,
  onOpenNewTask,
}: SidebarProps) {
  const renderNavBtn = (n: (typeof ALL_NAV)[number]) => {
    const active = view === n.id;
    const Icon = n.icon;

    if (collapsed) {
      return (
        <button
          key={n.id}
          type="button"
          onClick={() => onSelectView(n.id)}
          onMouseEnter={() => prefetchView(n.id)}
          onFocus={() => prefetchView(n.id)}
          title={n.label}
          aria-label={n.label}
          className={cn(
            "group relative mx-auto flex h-9 w-10 items-center justify-center rounded-[8px] transition-colors cursor-pointer",
            active ? "bg-[var(--panel2)] text-[var(--text)]" : "text-[var(--mut)] hover:bg-[var(--panel2)] hover:text-[var(--text)]"
          )}
        >
          {active && (
            <span
              className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-r"
              style={{ background: "var(--accent)" }}
            />
          )}
          <Icon
            size={16}
            strokeWidth={1.75}
            style={{ color: active ? "var(--accent)" : undefined }}
          />
          {n.id === "tasks" && dueToday > 0 && (
            <span
              className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-[6px] font-mono text-[9px] font-bold tabular-nums flex items-center justify-center"
              style={{ background: "var(--accent)", color: "var(--on-accent)" }}
            >
              {dueToday}
            </span>
          )}
          <span
            className="pointer-events-none absolute left-[48px] z-50 hidden whitespace-nowrap rounded-[8px] border px-2 py-1 text-[11px] font-semibold group-hover:block"
            style={{ background: "var(--panel2)", borderColor: "var(--line)", color: "var(--text)" }}
          >
            {n.label}
          </span>
        </button>
      );
    }

    return (
      <button
        key={n.id}
        type="button"
        onClick={() => onSelectView(n.id)}
        onMouseEnter={() => prefetchView(n.id)}
        onFocus={() => prefetchView(n.id)}
        className={cn(
          "relative flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-1.5 text-[13px] font-semibold transition-colors cursor-pointer text-left",
          active
            ? "bg-[var(--panel2)] text-[var(--text)]"
            : "text-[var(--mut)] hover:bg-[var(--panel2)] hover:text-[var(--text)]"
        )}
      >
        {active && (
          <span
            className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-r"
            style={{ background: "var(--accent)" }}
          />
        )}
        <Icon
          size={16}
          strokeWidth={1.75}
          className="shrink-0"
          style={{ color: active ? "var(--accent)" : undefined }}
        />
        <span className="truncate flex-1">{n.label}</span>
        {n.id === "tasks" && dueToday > 0 && (
          <span
            className="ml-auto rounded-[6px] px-1.5 py-px font-mono text-[11px] font-bold tabular-nums"
            style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
          >
            {dueToday}
          </span>
        )}
      </button>
    );
  };

  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-40 hidden flex-col border-r md:flex select-none overflow-y-auto overflow-x-hidden scrollbar-none transition-[width] duration-150",
        collapsed ? "w-[64px] px-2 py-3.5" : "w-[224px] px-3 py-3.5"
      )}
      style={{
        background: "var(--sidebar, var(--panel))",
        borderColor: "var(--line)",
      }}
    >
      {/* Top Brand Row + Collapse Toggle */}
      <div className={cn("flex items-center", collapsed ? "flex-col gap-2" : "justify-between gap-2 px-0.5")}>
        <Logo small={collapsed} />
        <button
          type="button"
          onClick={onToggleCollapse}
          className="flex h-7 w-7 items-center justify-center rounded-[8px] border border-transparent text-[var(--mut)] hover:border-[var(--line)] hover:bg-[var(--panel2)] hover:text-[var(--text)] transition-colors cursor-pointer shrink-0"
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <PanelLeftOpen size={15} strokeWidth={1.75} /> : <PanelLeftClose size={15} strokeWidth={1.75} />}
        </button>
      </div>

      {/* Quick Search / Command Palette Trigger */}
      <div className="mt-3 pb-2.5 border-b" style={{ borderColor: "var(--line)" }}>
        {collapsed ? (
          <button
            type="button"
            onClick={onOpenPalette}
            className="mx-auto flex h-8 w-10 items-center justify-center rounded-[8px] border text-[var(--mut)] hover:border-[var(--accent)] hover:text-[var(--text)] transition-colors cursor-pointer"
            style={{ borderColor: "var(--line)", background: "var(--panel)" }}
            title="Search & Command Palette (Ctrl+K)"
            aria-label="Open command palette"
          >
            <Search size={14} strokeWidth={1.75} />
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenPalette}
            className="flex w-full items-center gap-2 rounded-[8px] border px-2.5 h-8 text-[12.5px] font-medium text-[var(--mut)] hover:border-[var(--accent)] hover:text-[var(--text)] transition-colors cursor-pointer"
            style={{ borderColor: "var(--line)", background: "var(--panel)" }}
            title="Search & Command Palette (Ctrl+K)"
          >
            <Search size={13} strokeWidth={1.75} />
            <span className="truncate">Search…</span>
            <kbd
              className="ml-auto font-mono text-[10px] px-1.5 py-px rounded-[6px] border"
              style={{ borderColor: "var(--line)", background: "var(--bg)" }}
            >
              ⌘K
            </kbd>
          </button>
        )}
      </div>

      {/* Grouped Navigation Sections */}
      <nav className="mt-2.5 flex flex-1 flex-col gap-3 overflow-y-auto" aria-label="Primary Navigation">
        {NAV_SECTIONS.map((sec, sIdx) => (
          <div key={sec.title} className="flex flex-col gap-0.5">
            {collapsed ? (
              sIdx > 0 && <div className="mx-auto my-1 w-6 border-b" style={{ borderColor: "var(--line)" }} />
            ) : (
              <div
                className="px-2.5 pt-1 pb-0.5 text-[10.5px] font-semibold uppercase tracking-[0.06em]"
                style={{ color: "var(--mut)" }}
              >
                {sec.title}
              </div>
            )}
            {sec.items.map(renderNavBtn)}
          </div>
        ))}
      </nav>

      {/* Bottom Utility Dock: Clock + Theme Toggle + New Task CTA */}
      <div
        className={cn(
          "mt-auto pt-3 border-t flex flex-col gap-2",
          collapsed && "items-center"
        )}
        style={{ borderColor: "var(--line)" }}
      >
        <div className={cn("flex items-center", collapsed ? "flex-col gap-2" : "justify-between gap-2 px-1")}>
          <ShellClock compact={collapsed} />
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex h-7 w-7 items-center justify-center rounded-[8px] border transition-colors hover:border-[var(--accent)] hover:text-[var(--text)] cursor-pointer shrink-0"
            style={{ borderColor: "var(--line)", color: "var(--mut)", background: "var(--panel)" }}
            title={themeMode === "dark" ? "Switch to Light mode" : "Switch to Dark mode"}
            aria-label="Toggle theme"
          >
            {themeMode === "dark" ? <Sun size={14} strokeWidth={1.75} /> : <Moon size={14} strokeWidth={1.75} />}
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenNewTask}
          className={cn(
            "flex items-center justify-center gap-1.5 rounded-[8px] font-semibold transition-opacity hover:opacity-90 active:scale-[0.98] cursor-pointer",
            collapsed ? "h-9 w-10" : "h-8 w-full px-3 text-[12.5px]"
          )}
          style={{ background: "var(--accent)", color: "var(--on-accent)" }}
          title="New task (Ctrl+N)"
          aria-label="New task"
        >
          <Plus size={15} strokeWidth={2} />
          {!collapsed && <span>New Task</span>}
        </button>
      </div>
    </aside>
  );
});
