import React from "react";
import { LayoutDashboard, ListTodo, Plus, Timer, Grid } from "lucide-react";
import type { MobileLayoutMode, ViewId } from "../types";
import { triggerHaptic } from "../utils/native";
import { scrollToPageTop } from "../utils/scrollLock";
import { prefetchView } from "./shell/viewLoaders";

interface MobileBottomNavProps {
  currentView: ViewId;
  onSelectView: (view: ViewId) => void;
  onOpenNewTask: () => void;
  onOpenMore: () => void;
  moreOpen: boolean;
  mobileLayout?: MobileLayoutMode;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentView,
  onSelectView,
  onOpenNewTask,
  onOpenMore,
  moreOpen,
}) => {
  const handleTab = (v: ViewId) => {
    triggerHaptic("light");
    if (v === currentView) {
      scrollToPageTop("smooth");
    } else {
      scrollToPageTop("auto");
      onSelectView(v);
    }
  };

  const handleFab = () => {
    triggerHaptic("medium");
    onOpenNewTask();
  };

  const handleMore = () => {
    triggerHaptic("light");
    onOpenMore();
  };

  const isMoreActive = moreOpen || !["dashboard", "tasks", "focus"].includes(currentView);

  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-40 flex items-center justify-around px-2 pt-2 md:hidden select-none"
      style={{
        background: "var(--panel)",
        borderTop: "1px solid var(--line)",
        paddingBottom: "max(10px, var(--safe-bottom, env(safe-area-inset-bottom, 10px)))",
      }}
      role="navigation"
      aria-label="Mobile Navigation Bar"
    >
      <button
        type="button"
        onClick={() => handleTab("dashboard")}
        onMouseEnter={() => prefetchView("dashboard")}
        onFocus={() => prefetchView("dashboard")}
        className="flex flex-col items-center justify-center flex-1 py-1 transition-transform active:scale-95 cursor-pointer"
        style={{ color: currentView === "dashboard" ? "var(--accent)" : "var(--mut)" }}
      >
        <LayoutDashboard size={20} strokeWidth={1.75} />
        <span className="mt-1 text-[10px] font-semibold tracking-tight">Today</span>
      </button>

      <button
        type="button"
        onClick={() => handleTab("tasks")}
        onMouseEnter={() => prefetchView("tasks")}
        onFocus={() => prefetchView("tasks")}
        className="flex flex-col items-center justify-center flex-1 py-1 transition-transform active:scale-95 cursor-pointer"
        style={{ color: currentView === "tasks" ? "var(--accent)" : "var(--mut)" }}
      >
        <ListTodo size={20} strokeWidth={1.75} />
        <span className="mt-1 text-[10px] font-semibold tracking-tight">Tasks</span>
      </button>

      <div className="flex flex-col items-center justify-center -mt-4 px-1">
        <button
          type="button"
          onClick={handleFab}
          className="flex h-[46px] w-[46px] items-center justify-center rounded-[12px] border transition-transform active:scale-95 cursor-pointer"
          style={{
            background: "var(--accent)",
            color: "var(--on-accent)",
            borderColor: "var(--accent)",
          }}
          title="New Task"
          aria-label="Create new task"
        >
          <Plus size={22} strokeWidth={2.2} />
        </button>
      </div>

      <button
        type="button"
        onClick={() => handleTab("focus")}
        onMouseEnter={() => prefetchView("focus")}
        onFocus={() => prefetchView("focus")}
        className="flex flex-col items-center justify-center flex-1 py-1 transition-transform active:scale-95 cursor-pointer"
        style={{ color: currentView === "focus" ? "var(--accent)" : "var(--mut)" }}
      >
        <Timer size={20} strokeWidth={1.75} />
        <span className="mt-1 text-[10px] font-semibold tracking-tight">Focus</span>
      </button>

      <button
        type="button"
        onClick={handleMore}
        className="flex flex-col items-center justify-center flex-1 py-1 transition-transform active:scale-95 cursor-pointer"
        style={{ color: isMoreActive ? "var(--accent)" : "var(--mut)" }}
      >
        <Grid size={20} strokeWidth={1.75} />
        <span className="mt-1 text-[10px] font-semibold tracking-tight">More</span>
      </button>
    </nav>
  );
};
