import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { EASE_ENTER, SPRING_SNAPPY } from "../utils/motion";
import { triggerHaptic } from "../utils/native";
import { cn } from "../components/ui";

/**
 * 1. SpotlightCard: GPU-cheap pointer-tracked radial border highlight.
 * Uses direct DOM custom properties (--mx, --my) so React never re-renders on mousemove.
 */
export function SpotlightCard({
  children,
  className,
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    ref.current.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    ref.current.style.setProperty("--my", `${e.clientY - rect.top}px`);
  }, []);

  return (
    <div
      ref={ref}
      onPointerMove={handlePointerMove}
      onClick={onClick}
      className={cn("ll-spotlight-card", className)}
    >
      {children}
    </div>
  );
}

/**
 * 2. RollingNumber: Smooth tabular-nums vertical roll for KPI counters.
 */
export function RollingNumber({
  value,
  className,
}: {
  value: string | number;
  className?: string;
}) {
  const str = String(value);
  return (
    <span className={cn("relative inline-flex overflow-hidden h-[1.25em] leading-[1.25em] align-bottom tabular-nums whitespace-nowrap", className)}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={str}
          initial={{ y: "100%", opacity: 0 }}
          animate={{ y: "0%", opacity: 1 }}
          exit={{ y: "-100%", opacity: 0 }}
          transition={{ duration: 0.22, ease: EASE_ENTER }}
          className="inline-block"
        >
          {str}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/**
 * 3. AnimatedStrikethrough: Crisp SVG-like line draw for completed tasks.
 */
export function AnimatedStrikethrough({
  done,
  children,
  className,
}: {
  done: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("relative inline-block max-w-full transition-opacity duration-200", done && "opacity-60", className)}>
      {children}
      <motion.span
        aria-hidden="true"
        initial={false}
        animate={{ scaleX: done ? 1 : 0 }}
        transition={{ duration: 0.22, ease: EASE_ENTER }}
        style={{ transformOrigin: "left center" }}
        className="pointer-events-none absolute left-0 right-0 top-1/2 h-[1.5px] bg-current"
      />
    </span>
  );
}

/**
 * 4. HoldToConfirmButton: 900ms tactile crimson sweep for destructive actions.
 * Cancels cleanly on pointerUp / pointerLeave / blur.
 */
export function HoldToConfirmButton({
  label,
  holdingLabel = "Hold to confirm…",
  durationMs = 900,
  onConfirm,
  className,
}: {
  label: string;
  holdingLabel?: string;
  durationMs?: number;
  onConfirm: () => void;
  className?: string;
}) {
  const [holding, setHolding] = useState(false);
  const timerRef = useRef<number | null>(null);

  const cancel = useCallback(() => {
    setHolding(false);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => () => cancel(), [cancel]);

  const start = () => {
    setHolding(true);
    triggerHaptic("light");
    timerRef.current = window.setTimeout(() => {
      setHolding(false);
      timerRef.current = null;
      triggerHaptic("medium");
      onConfirm();
    }, durationMs);
  };

  return (
    <button
      type="button"
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onBlur={cancel}
      className={cn(
        "relative overflow-hidden rounded-[10px] border border-[var(--danger)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--danger)] select-none cursor-pointer",
        className
      )}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 bg-[var(--danger)]/20"
        style={{
          width: holding ? "100%" : "0%",
          transition: holding ? `width ${durationMs}ms linear` : "width 140ms ease-out",
        }}
      />
      <span className="relative z-10">{holding ? holdingLabel : label}</span>
    </button>
  );
}

/**
 * 5. SlidingPillTabs: Shared layoutId sliding horizontal tab bar (Settings & Calendar).
 */
export function SlidingPillTabs<T extends string>({
  tabs,
  value,
  onChange,
  layoutId = "ll-sliding-pill",
  className,
  triggerKey,
}: {
  tabs: { id: T; label: string; icon?: React.ComponentType<{ size?: number | string; className?: string }> }[];
  value: T;
  onChange: (id: T) => void;
  layoutId?: string;
  className?: string;
  triggerKey?: string | number | boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pillRect, setPillRect] = useState<{ left: number; width: number } | null>(null);

  const measure = useCallback(() => {
    const activeBtn = btnRefs.current[value];
    const parent = containerRef.current;
    if (!activeBtn || !parent) return;
    const pRect = parent.getBoundingClientRect();
    const bRect = activeBtn.getBoundingClientRect();
    if (bRect.width === 0) return;
    setPillRect({
      left: bRect.left - pRect.left + parent.scrollLeft,
      width: bRect.width,
    });
  }, [value]);

  useEffect(() => {
    measure();
    const raf = window.requestAnimationFrame(measure);
    const parent = containerRef.current;
    if (!parent || typeof ResizeObserver === "undefined") {
      return () => window.cancelAnimationFrame(raf);
    }
    const ro = new ResizeObserver(measure);
    ro.observe(parent);
    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [measure, triggerKey, tabs.length]);

  return (
    <div
      ref={containerRef}
      role="tablist"
      data-layout-id={layoutId}
      className={cn(
        "relative inline-flex max-w-full items-center gap-1 overflow-x-auto scrollbar-none rounded-[12px] border border-[var(--line)] bg-[var(--panel2)] p-1",
        className
      )}
    >
      {pillRect && (
        <motion.span
          aria-hidden="true"
          initial={false}
          animate={{ x: pillRect.left - 4, width: pillRect.width }}
          transition={SPRING_SNAPPY}
          className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-[9px] bg-[var(--surface-solid)] border border-[var(--line)] shadow-xs"
        />
      )}
      {tabs.map((tab) => {
        const active = tab.id === value;
        const Icon = tab.icon;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              btnRefs.current[tab.id] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              triggerHaptic("light");
              onChange(tab.id);
            }}
            className={cn(
              "relative z-10 flex shrink-0 items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-[12.5px] font-semibold transition-colors cursor-pointer",
              active ? "text-[var(--text)]" : "text-[var(--mut)] hover:text-[var(--text)]"
            )}
          >
            {Icon && <Icon size={14} className="relative z-10 shrink-0" />}
            <span className="relative z-10 whitespace-nowrap">{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
