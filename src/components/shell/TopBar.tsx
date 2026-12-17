import { memo } from "react";
import { Plus, Search } from "lucide-react";
import type { ViewId } from "../../types";
import { triggerHaptic } from "../../utils/native";
import { Logo } from "./ShellChrome";

export const MobileTopBar = memo(function MobileTopBar({
  view,
  activeLabel,
  onOpenPalette,
  onOpenNewTask,
}: {
  view: ViewId;
  activeLabel: string;
  onOpenPalette: () => void;
  onOpenNewTask: () => void;
}) {
  return (
    <header
      className="fixed top-0 inset-x-0 z-40 flex flex-col border-b border-[var(--line)] bg-[var(--surface-solid)] select-none lg:hidden"
      style={{ paddingTop: "var(--safe-top)" }}
    >
      <div className="flex h-14 items-center justify-between px-3.5 gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <Logo small />
          <span className="sf-serif text-[21px] leading-none truncate text-[var(--text)]">
            {view === "dashboard" ? "Today" : activeLabel}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              onOpenPalette();
            }}
            className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--line)] bg-[var(--panel2)] text-[var(--mut)] hover:text-[var(--text)] active:scale-[0.965] cursor-pointer"
            title="Search & Quick Capture"
            aria-label="Search"
          >
            <Search size={16} />
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic("medium");
              onOpenNewTask();
            }}
            className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--accent)] text-[var(--on-accent)] active:scale-[0.965] cursor-pointer"
            title="New task"
            aria-label="New task"
          >
            <Plus size={18} strokeWidth={2.2} />
          </button>
        </div>
      </div>
    </header>
  );
});
