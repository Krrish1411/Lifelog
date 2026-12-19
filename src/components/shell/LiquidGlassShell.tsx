import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Lock, Moon, Plus, Search, Sun } from "lucide-react";
import type { ViewId } from "../../types";
import { PRIMARY_NAV, prefetchView } from "./viewLoaders";
import { SPRING_SNAPPY } from "../../utils/motion";
import { triggerHaptic } from "../../utils/native";
import { cn } from "../ui";

interface LiquidGlassShellProps {
  view: ViewId;
  dueToday: number;
  isLight: boolean;
  onToggleTheme: () => void;
  onSelectView: (id: ViewId) => void;
  onOpenPalette: () => void;
  onOpenNewTask: () => void;
  children: React.ReactNode;
}

export function LiquidGlassShell({
  view,
  dueToday,
  isLight,
  onToggleTheme,
  onSelectView,
  onOpenPalette,
  onOpenNewTask,
  children,
}: LiquidGlassShellProps) {
  const [imeOpen, setImeOpen] = useState(false);
  const baseHeightRef = useRef(typeof window !== "undefined" ? window.innerHeight : 800);

  // Auto-hide floating bottom dock when Android / iOS soft keyboard opens
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    baseHeightRef.current = Math.max(baseHeightRef.current, window.innerHeight, vv.height);
    const onResize = () => {
      if (vv.height > baseHeightRef.current) {
        baseHeightRef.current = vv.height;
      }
      setImeOpen(baseHeightRef.current - vv.height > 120);
    };
    vv.addEventListener("resize", onResize);
    return () => vv.removeEventListener("resize", onResize);
  }, []);

  return (
    <div className="relative min-h-screen w-full" data-testid="engine-shell-glass">
      <header
        className="hidden lg:flex mx-auto mt-3 w-[calc(100%-3rem)] max-w-[1260px] items-center justify-between gap-4 rounded-full px-4 py-2 ll-glass-window-bar select-none"
        style={{ marginTop: "calc(12px + var(--safe-top, 0px))" }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f56]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#ffbd2e]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#27c93f]" />
          </div>
          <span className="font-display text-[13.5px] font-bold tracking-tight text-[var(--text)] truncate">
            LifeLog · Aura Spatial
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--panel2)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--ok)]">
            <Lock size={10} /> AES-256 Local
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            title={isLight ? "Switch to Dark Mode" : "Switch to Light Mode"}
            aria-label={isLight ? "Switch to Dark Mode" : "Switch to Light Mode"}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--panel2)] text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
          >
            {isLight ? <Moon size={14} /> : <Sun size={14} />}
          </button>
          <button
            type="button"
            onClick={onOpenPalette}
            className="flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--panel2)] px-3 py-1 text-[11.5px] font-semibold text-[var(--mut)] hover:text-[var(--text)] cursor-pointer"
          >
            <Search size={12} />
            <span className="font-mono text-[10.5px]">⌘K</span>
          </button>
          <button
            type="button"
            onClick={onOpenNewTask}
            className="flex items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1 text-[11.5px] font-semibold text-[var(--on-accent)] cursor-pointer"
          >
            <Plus size={12} /> New
          </button>
        </div>
      </header>

      <main className="zoomable mx-auto w-full max-w-[1260px] px-4 pt-[calc(68px+var(--safe-top,0px))] pb-44 lg:px-8 lg:pt-6 lg:pb-52">
        {children}
      </main>

      {!imeOpen && (
        <nav
          aria-label="Liquid Glass Dock"
          className="ll-glass-dock fixed left-1/2 z-50 hidden lg:flex -translate-x-1/2 items-center gap-1.5 rounded-[24px] px-3 pt-2 select-none"
          style={{
            bottom: "calc(12px + max(8px, var(--safe-bottom)))",
            paddingBottom: "max(8px, var(--safe-bottom))",
          }}
        >
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                whileHover={{ y: -6, scale: 1.14 }}
                whileTap={{ scale: 0.94 }}
                transition={SPRING_SNAPPY}
                onMouseEnter={() => prefetchView(item.id)}
                onClick={() => {
                  triggerHaptic("light");
                  onSelectView(item.id);
                }}
                title={item.label}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-11 w-11 items-center justify-center rounded-[15px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
                  active
                    ? "bg-[var(--accent)] text-[var(--on-accent)] shadow-md"
                    : "text-[var(--text)] opacity-80 hover:bg-[var(--panel2)] hover:opacity-100"
                )}
              >
                <Icon size={19} strokeWidth={active ? 2.2 : 1.8} />
                {item.id === "tasks" && dueToday > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--danger)] px-1 font-mono text-[9.5px] font-bold text-white">
                    {dueToday}
                  </span>
                )}
              </motion.button>
            );
          })}

          <div className="mx-1 h-6 w-px bg-[var(--line)]" />

          <motion.button
            type="button"
            whileHover={{ y: -4, scale: 1.08 }}
            whileTap={{ scale: 0.94 }}
            transition={SPRING_SNAPPY}
            onClick={onOpenPalette}
            title="Command Palette (⌘K)"
            aria-label="Command Palette"
            className="flex h-11 w-11 items-center justify-center rounded-[15px] text-[var(--text)] opacity-80 hover:bg-[var(--panel2)] hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] cursor-pointer"
          >
            <Search size={18} />
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ y: -4, scale: 1.08 }}
            whileTap={{ scale: 0.94 }}
            transition={SPRING_SNAPPY}
            onClick={onOpenNewTask}
            title="New Task"
            aria-label="New Task"
            className="flex h-11 w-11 items-center justify-center rounded-[15px] bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--on-accent)] cursor-pointer"
          >
            <Plus size={19} />
          </motion.button>
        </nav>
      )}
    </div>
  );
}
