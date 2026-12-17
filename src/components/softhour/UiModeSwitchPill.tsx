import { LayoutTemplate, Sparkles } from "lucide-react";
import type { UiMode } from "../../types";
import { useApp } from "../../store";
import { prefetchDashboardModes } from "../shell/viewLoaders";
import { cn } from "../ui";

/**
 * Lightweight 1-click switcher between Softhour Studio and Classic LifeLog UI modes.
 */
export function UiModeSwitchPill({ compact = false }: { compact?: boolean }) {
  const { state, set, toast } = useApp();
  const mode: UiMode = state.settings.uiMode === "classic" ? "classic" : "softhour";

  const toggle = () => {
    prefetchDashboardModes();
    const next: UiMode = mode === "softhour" ? "classic" : "softhour";
    set((s) => ({
      ...s,
      settings: {
        ...s.settings,
        uiMode: next,
      },
    }));
    toast(
      next === "softhour"
        ? "Switched to Softhour Studio"
        : "Switched to Classic LifeLog UI",
      "ok"
    );
  };

  return (
    <button
      type="button"
      onClick={toggle}
      onMouseEnter={prefetchDashboardModes}
      onFocus={prefetchDashboardModes}
      aria-label={`Interface style: ${mode === "softhour" ? "Softhour Studio" : "Classic LifeLog"}. Click to switch.`}
      data-testid="ui-mode-switch-pill"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--line)] bg-[var(--panel2)] text-[var(--text)] font-medium whitespace-nowrap shrink-0 transition-colors hover:border-[var(--accent)] cursor-pointer",
        compact ? "px-2.5 py-1.5 text-[11.5px] min-h-[36px]" : "px-3 py-1.5 text-[12px] min-h-[38px]"
      )}
    >
      {mode === "softhour" ? (
        <Sparkles size={13} className="text-[var(--accent)] shrink-0" />
      ) : (
        <LayoutTemplate size={13} className="text-[var(--accent)] shrink-0" />
      )}
      <span>{mode === "softhour" ? "Softhour" : "Classic"}</span>
      <span className="text-[var(--mut)] text-[10.5px] hidden sm:inline">Switch</span>
    </button>
  );
}
