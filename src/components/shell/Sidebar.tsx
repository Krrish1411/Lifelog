import { memo } from "react";
import { motion } from "framer-motion";
import { Moon, Plus, Search, SlidersHorizontal, Sun } from "lucide-react";
import type { LayoutMode, ThemeMode, ViewId } from "../../types";
import { SPRING_SNAPPY } from "../../utils/motion";
import { Btn, cn } from "../ui";
import { Logo, ShellClock } from "./ShellChrome";
import { ALL_NAV, NAV_SECTIONS, prefetchView } from "./viewLoaders";

interface SidebarProps {
  layout: LayoutMode;
  view: ViewId;
  themeMode: ThemeMode;
  dueToday: number;
  zenConfig: boolean;
  onToggleZenConfig: () => void;
  onSelectView: (id: ViewId) => void;
  onToggleTheme: () => void;
  onOpenPalette: () => void;
  onOpenNewTask: () => void;
}

export const Sidebar = memo(function Sidebar({
  layout,
  view,
  themeMode,
  dueToday,
  zenConfig,
  onToggleZenConfig,
  onSelectView,
  onToggleTheme,
  onOpenPalette,
  onOpenNewTask,
}: SidebarProps) {
  const renderNavBtn = (n: (typeof ALL_NAV)[number], iconOnly = false) => {
    const active = view === n.id;
    const Icon = n.icon;

    if (iconOnly) {
      return (
        <button
          key={n.id}
          type="button"
          onClick={() => onSelectView(n.id)}
          onMouseEnter={() => prefetchView(n.id)}
          onFocus={() => prefetchView(n.id)}
          title={n.label}
          aria-label={n.label}
          className="group relative flex h-10 w-10 items-center justify-center rounded-xl transition-colors cursor-pointer"
          style={{ color: active ? "var(--accent)" : "var(--mut)" }}
        >
          {active && (
            <motion.span
              layoutId="nav-active-pill-rail"
              transition={SPRING_SNAPPY}
              className="absolute inset-0 rounded-xl"
              style={{ background: "var(--accent-soft)" }}
            />
          )}
          <Icon size={17} className="relative z-10" />
          {active && (
            <span
              className="absolute -left-2.5 h-5 w-[3px] rounded-full z-10"
              style={{ background: "var(--accent)" }}
            />
          )}
          <span
            className="pointer-events-none absolute left-[52px] z-50 hidden whitespace-nowrap rounded-lg border px-2 py-1 text-[11px] font-bold group-hover:block shadow-md"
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
        onFocus={() => prefetchView(n.id)}
        className={cn(
          "relative flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-bold transition-colors cursor-pointer"
        )}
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
            layoutId="nav-active-pill"
            transition={SPRING_SNAPPY}
            className="absolute inset-0 rounded-xl border"
            style={{
              background: "var(--accent-soft)",
              borderColor: "color-mix(in srgb, var(--accent) 26%, transparent)",
            }}
          />
        )}
        <Icon size={16} className="relative z-10" />
        <span className="relative z-10">{n.label}</span>
        {n.id === "tasks" && dueToday > 0 && (
          <span
            className="relative z-10 ml-auto rounded-md px-1.5 py-px font-mono text-[10.5px] font-bold tnum tabular-nums"
            style={{ background: "var(--accent)", color: "var(--on-accent)" }}
          >
            {dueToday}
          </span>
        )}
      </button>
    );
  };

  if (layout === "planify") {
    return (
      <aside
        className="fixed inset-y-0 left-0 z-40 hidden w-[74px] flex-col items-center gap-1.5 border-r py-5 md:flex md:w-[84px] select-none overflow-y-auto overflow-x-hidden scrollbar-none"
        style={{ background: "var(--sidebar, var(--panel))", borderColor: "var(--line)" }}
      >
        <Logo small />

        <div className="mt-3 flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            title="Toggle theme"
            aria-label="Toggle theme"
            className="flex h-9 w-9 items-center justify-center rounded-xl border transition-colors hover:border-[var(--accent)] cursor-pointer"
            style={{ borderColor: "var(--line)", color: "var(--mut)", background: "var(--panel2)" }}
          >
            {themeMode === "dark" ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          <button
            type="button"
            onClick={onOpenPalette}
            title="Command Palette (Ctrl+K)"
            aria-label="Open command palette"
            className="flex h-9 w-9 items-center justify-center rounded-xl border transition-colors hover:border-[var(--accent)] cursor-pointer"
            style={{ borderColor: "var(--line)", color: "var(--mut)", background: "var(--panel2)" }}
          >
            <Search size={15} />
          </button>
        </div>

        <div className="mt-4 flex w-full flex-col items-center gap-1 px-2">
          {NAV_SECTIONS.map((sec, sIdx) => (
            <div key={sec.title} className="flex w-full flex-col items-center gap-1">
              {sIdx > 0 && <div className="my-1.5 w-6 border-b" style={{ borderColor: "var(--line)" }} />}
              {sec.items.map((n) => renderNavBtn(n, true))}
            </div>
          ))}
        </div>

        <div className="mt-auto flex flex-col items-center gap-3">
          <ShellClock compact />
          <button
            type="button"
            onClick={onOpenNewTask}
            className="flex h-10 w-10 items-center justify-center rounded-xl transition-transform hover:scale-105 cursor-pointer"
            style={{ background: "var(--accent)", color: "var(--on-accent)" }}
            title="New task (Ctrl+N)"
            aria-label="New task"
          >
            <Plus size={18} />
          </button>
        </div>
      </aside>
    );
  }

  if (layout === "zen") {
    return (
      <aside
        className="fixed inset-y-0 left-0 z-40 hidden w-[68px] flex-col items-center gap-1.5 border-r py-4 md:flex select-none overflow-y-auto overflow-x-hidden scrollbar-none"
        style={{ background: "var(--sidebar, var(--bg))", borderColor: "var(--line)" }}
      >
        <Logo small />

        <div className="mt-3 flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex h-9 w-9 items-center justify-center rounded-xl border transition-colors hover:border-[var(--accent)] cursor-pointer"
            style={{ borderColor: "var(--line)", color: "var(--mut)", background: "var(--panel2)" }}
            title="Toggle theme"
            aria-label="Toggle theme"
          >
            {themeMode === "dark" ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          <button
            type="button"
            onClick={onOpenPalette}
            className="flex h-9 w-9 items-center justify-center rounded-xl border transition-colors hover:border-[var(--accent)] cursor-pointer"
            style={{ borderColor: "var(--line)", color: "var(--mut)", background: "var(--panel2)" }}
            title="Command Palette (Ctrl+K)"
            aria-label="Open command palette"
          >
            <Search size={15} />
          </button>
        </div>

        <div className="mt-3 flex w-full flex-col items-center gap-1 px-1.5">
          {NAV_SECTIONS.map((sec, sIdx) => (
            <div key={sec.title} className="flex w-full flex-col items-center gap-1">
              {sIdx > 0 && <div className="my-1.5 w-6 border-b" style={{ borderColor: "var(--line)" }} />}
              {sec.items.map((n) => renderNavBtn(n, true))}
            </div>
          ))}
        </div>

        <div className="mt-auto flex flex-col items-center gap-2.5">
          {view === "dashboard" && (
            <button
              type="button"
              onClick={onToggleZenConfig}
              title="Customise zen panels"
              aria-label="Customise zen panels"
              className="flex h-9 w-9 items-center justify-center rounded-xl transition-colors cursor-pointer"
              style={{ color: zenConfig ? "var(--accent)" : "var(--mut)" }}
            >
              <SlidersHorizontal size={16} />
            </button>
          )}
          <ShellClock compact />
        </div>
      </aside>
    );
  }

  // Unified flat Stitch matte workspace sidebar for both "desk" and "glass"
  const isFloatingCard = layout === "glass";
  return (
    <aside
      className={cn(
        "fixed z-40 hidden flex-col p-4 md:flex select-none overflow-y-auto overflow-x-hidden scrollbar-none",
        isFloatingCard
          ? "inset-y-3 left-3 w-[252px] rounded-2xl border"
          : "inset-y-0 left-0 w-[236px] border-r"
      )}
      style={{
        background: "var(--sidebar, var(--panel))",
        borderColor: "var(--line)",
      }}
    >
      <div className="flex items-center justify-between">
        <Logo />
      </div>

      <div className="mt-3.5 flex items-center gap-1.5 pb-2.5 border-b" style={{ borderColor: "var(--line)" }}>
        <button
          type="button"
          onClick={onOpenPalette}
          className="flex-1 flex items-center gap-2 rounded-lg border px-2.5 h-8 text-xs font-semibold transition-colors hover:border-[var(--accent)] cursor-pointer"
          style={{ borderColor: "var(--line)", color: "var(--mut)", background: "var(--panel2)" }}
          title="Search & Command Palette (Ctrl+K)"
        >
          <Search size={13} />
          <span className="truncate">Search…</span>
          <kbd
            className="ml-auto font-mono text-[10px] px-1 py-0.2 rounded border"
            style={{ borderColor: "var(--line)", background: "var(--bg)" }}
          >
            ⌘K
          </kbd>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          className="flex h-8 w-8 items-center justify-center rounded-lg border transition-colors hover:border-[var(--accent)] cursor-pointer shrink-0"
          style={{ borderColor: "var(--line)", color: "var(--mut)", background: "var(--panel2)" }}
          title="Toggle theme"
          aria-label="Toggle theme"
        >
          {themeMode === "dark" ? <Sun size={14} /> : <Moon size={14} />}
        </button>
      </div>

      <nav className="mt-3 flex flex-1 flex-col gap-3 overflow-y-auto pr-1" aria-label="Primary Navigation">
        {NAV_SECTIONS.map((sec) => (
          <div key={sec.title} className="flex flex-col gap-1">
            <div
              className="px-3 pt-2 text-[10.5px] font-bold uppercase tracking-[0.14em]"
              style={{ color: "var(--mut)" }}
            >
              {sec.title}
            </div>
            {sec.items.map((n) => renderNavBtn(n, false))}
          </div>
        ))}
      </nav>

      <div
        className="mt-auto rounded-xl border p-3"
        style={{ borderColor: "var(--line)", background: "var(--bg)" }}
      >
        <ShellClock />
        <Btn variant="primary" className="mt-2.5 w-full" size="sm" onClick={onOpenNewTask}>
          <Plus size={14} /> New task
        </Btn>
        <div className="mt-2.5 text-center text-[10px] font-bold tracking-wider" style={{ color: "var(--mut)" }}>
          Crafted by <span className="font-extrabold text-[var(--accent)] tracking-tight">Krish Patel</span>
        </div>
      </div>
    </aside>
  );
});
