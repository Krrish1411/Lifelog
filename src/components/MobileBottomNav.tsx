import React from "react";
import { Calendar, Grid, LayoutDashboard, ListTodo, Timer } from "lucide-react";
import type { ViewId } from "../types";
import { useApp } from "../store";
import { triggerHaptic } from "../utils/native";
import { scrollToPageTop } from "../utils/scrollLock";
import { resolveUiEngine } from "../utils/useApplyTheme";
import { prefetchView } from "./shell/viewLoaders";
import { cn } from "./ui";

interface MobileBottomNavProps {
  currentView: ViewId;
  onSelectView: (view: ViewId) => void;
  onOpenMore: () => void;
  moreOpen: boolean;
}

const ITEMS: { id: ViewId | "more"; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "dashboard", label: "Today", icon: LayoutDashboard },
  { id: "tasks", label: "Tasks", icon: ListTodo },
  { id: "calendar", label: "Calendar", icon: Calendar },
  { id: "focus", label: "Focus", icon: Timer },
  { id: "more", label: "More", icon: Grid },
];

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentView,
  onSelectView,
  onOpenMore,
  moreOpen,
}) => {
  const { state } = useApp();
  const engine = resolveUiEngine(state.settings.uiEngine);
  const [imeOpen, setImeOpen] = React.useState(false);
  const baseHeightRef = React.useRef(typeof window !== "undefined" ? window.innerHeight : 800);

  React.useEffect(() => {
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

  const isMoreActive =
    moreOpen || !["dashboard", "tasks", "calendar", "focus"].includes(currentView);

  if (imeOpen) return null;

  const isGlass = engine === "glass";
  const isSwiss = engine === "swiss";
  const isNeoPop = engine === "neopop";

  return (
    <nav
      className={cn(
        "fixed z-40 flex items-center justify-around lg:hidden select-none",
        isGlass
          ? "ll-glass-dock left-3 right-3 rounded-[24px] px-2 py-1.5"
          : isSwiss
          ? "bottom-0 inset-x-0 border-t border-[var(--text)]/20 bg-[var(--surface-solid)] px-2 pt-1.5"
          : isNeoPop
          ? "bottom-0 inset-x-0 border-t-2 border-[var(--engine-border)] bg-[var(--surface-solid)] px-2 pt-1.5"
          : "bottom-0 inset-x-0 border-t border-[var(--line)] bg-[var(--surface-solid)] px-2 pt-1.5"
      )}
      style={
        isGlass
          ? { bottom: "max(10px, var(--safe-bottom))" }
          : { paddingBottom: "max(8px, var(--safe-bottom))" }
      }
      role="navigation"
      aria-label="Mobile Navigation Bar"
    >
      {ITEMS.map((item) => {
        const Icon = item.icon;
        const active = item.id === "more" ? isMoreActive : currentView === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              triggerHaptic("light");
              if (item.id === "more") {
                onOpenMore();
                return;
              }
              if (item.id === currentView) scrollToPageTop("smooth");
              else {
                scrollToPageTop("auto");
                onSelectView(item.id);
              }
            }}
            onMouseEnter={() => {
              if (item.id !== "more") prefetchView(item.id);
            }}
            className={cn(
              "flex min-h-[44px] flex-1 flex-col items-center justify-center py-1 transition-transform active:scale-[0.965] cursor-pointer",
              isGlass
                ? "rounded-[16px]"
                : isSwiss
                ? "rounded-[3px]"
                : isNeoPop
                ? "rounded-[12px]"
                : "rounded-[10px]",
              active
                ? isGlass
                  ? "bg-[var(--accent)]/20 text-[var(--accent)]"
                  : isSwiss
                  ? "border-t-2 border-[var(--text)] text-[var(--text)]"
                  : isNeoPop
                  ? "border-2 border-[var(--engine-border)] bg-[var(--accent)] text-[var(--on-accent)]"
                  : "text-[var(--accent)]"
                : "text-[var(--mut)]"
            )}
            aria-label={item.label}
            aria-current={active && item.id !== "more" ? "page" : undefined}
          >
            <Icon size={19} strokeWidth={active ? 2.15 : 1.75} />
            <span className="mt-0.5 text-[10.5px] font-semibold tracking-tight">
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};
