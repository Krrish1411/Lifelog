import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Plus, Search } from "lucide-react";
import type { ViewId } from "../../types";
import { PRIMARY_NAV, prefetchView } from "./viewLoaders";
import { SPRING_SNAPPY } from "../../utils/motion";
import { triggerHaptic } from "../../utils/native";
import { cn } from "../ui";

interface LiquidGlassShellProps {
  view: ViewId;
  dueToday: number;
  onSelectView: (id: ViewId) => void;
  onOpenPalette: () => void;
  onOpenNewTask: () => void;
  children: React.ReactNode;
}

export function LiquidGlassShell({
  view,
  dueToday,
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
      <main className="zoomable mx-auto w-full max-w-[1260px] px-4 pt-[calc(68px+var(--safe-top,0px))] pb-32 lg:px-8 lg:pt-14 lg:pb-32">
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
                  "relative flex h-11 w-11 items-center justify-center rounded-[15px] transition-colors cursor-pointer",
                  active
                    ? "bg-[var(--accent)] text-[var(--on-accent)] shadow-md"
                    : "text-[var(--mut)] hover:bg-[var(--panel2)] hover:text-[var(--text)]"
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
            className="flex h-11 w-11 items-center justify-center rounded-[15px] text-[var(--mut)] hover:bg-[var(--panel2)] hover:text-[var(--text)] cursor-pointer"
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
