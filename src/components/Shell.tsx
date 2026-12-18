import { Suspense, startTransition, useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import type { ViewId } from "../types";
import { useApp } from "../store";
import { todayIso } from "../utils/core";
import { useApplyTheme, isLightThemePreset, resolveUiEngine } from "../utils/useApplyTheme";
import { scrollToPageTop } from "../utils/scrollLock";
import { ContextualSidebarProvider } from "../context/ContextualSidebarContext";
import { cn } from "./ui";
import {
  ALL_NAV,
  CORE_KEEP_ALIVE_VIEWS,
  CalendarView,
  DayLogView,
  FocusView,
  HabitsView,
  NotesView,
  ReportsView,
  ReviewView,
  SettingsView,
  TasksView,
  TodayRoom,
  WelcomeView,
  preloadCoreViews,
} from "./shell/viewLoaders";
import { Sidebar } from "./shell/Sidebar";
import { MobileTopBar } from "./shell/TopBar";
import { MiniTimerPill } from "./shell/MiniTimerPill";
import { ShellOverlays } from "./shell/ShellOverlays";
import { DynamicIslandPill } from "./shell/DynamicIslandPill";
import { MonoSwissShell } from "./shell/MonoSwissShell";
import { LiquidGlassShell } from "./shell/LiquidGlassShell";
import { PulseNeoPopShell } from "./shell/PulseNeoPopShell";
import { useShellWatchdog } from "./shell/useShellWatchdog";

export { ALL_NAV };

export function Shell() {
  const { state, set, view, setView, openTaskDialog, toast } = useApp();
  const [greeting, setGreeting] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem("lifelog.sidebar.collapsed") === "1";
    } catch {
      return false;
    }
  });
  const [visitedCore, setVisitedCore] = useState<ViewId[]>(() =>
    CORE_KEEP_ALIVE_VIEWS.includes(view) ? [view] : ["dashboard"]
  );

  useApplyTheme(state.settings);
  useShellWatchdog();

  const engine = resolveUiEngine(state.settings.uiEngine);
  const isLight = isLightThemePreset(state.settings.softhourTheme ?? "midnight");

  const toggleSidebarCollapse = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("lifelog.sidebar.collapsed", next ? "1" : "0");
      } catch {}
      return next;
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (engine !== "bento") return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "[") {
        e.preventDefault();
        toggleSidebarCollapse();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [engine, toggleSidebarCollapse]);

  const navigateView = useCallback(
    (id: ViewId) => {
      scrollToPageTop("auto");
      startTransition(() => setView(id));
    },
    [setView]
  );

  useEffect(() => {
    if (CORE_KEEP_ALIVE_VIEWS.includes(view)) {
      setVisitedCore((prev) => (prev.includes(view) ? prev : [...prev, view]));
    }
  }, [view]);

  useEffect(() => {
    if (state.meta?.hasSeenWelcome) preloadCoreViews();
  }, [state.meta?.hasSeenWelcome]);

  useEffect(() => {
    const handleHash = () => {
      const hash = window.location.hash.replace(/^#/, "") as ViewId;
      if (hash && ALL_NAV.some((n) => n.id === hash)) {
        startTransition(() => setView(hash));
      }
    };
    handleHash();
    window.addEventListener("hashchange", handleHash);
    return () => window.removeEventListener("hashchange", handleHash);
  }, [setView]);

  useEffect(() => {
    if (window.location.hash.replace(/^#/, "") !== view) {
      window.location.hash = `#${view}`;
    }
    scrollToPageTop("auto");
  }, [view]);

  useEffect(() => {
    const today = todayIso();
    if (state.settings.greeting === "every" || state.meta.lastGreetingDay !== today) setGreeting(true);
  }, []);

  const closeGreeting = useCallback(() => {
    setGreeting(false);
    set((s) => ({ ...s, meta: { ...s.meta, lastGreetingDay: todayIso() } }));
  }, [set]);

  const toggleTheme = useCallback(() => {
    const current = state.settings.softhourTheme ?? "midnight";
    const nextPreset = isLightThemePreset(current)
      ? current === "blush"
        ? "plum"
        : "midnight"
      : current === "plum"
      ? "blush"
      : "mocha";
    const nextMode = isLightThemePreset(nextPreset) ? "light" : "dark";
    set((s) => ({
      ...s,
      settings: { ...s.settings, softhourTheme: nextPreset, themeMode: nextMode },
    }));
    toast(`Theme switched to ${nextPreset}`, "ok");
  }, [state.settings.softhourTheme, set, toast]);

  const today = todayIso();
  const dueToday = useMemo(
    () =>
      state.tasks.filter(
        (t) => !t.done && t.due && t.due <= today && (!t.snoozedUntil || t.snoozedUntil <= Date.now())
      ).length,
    [state.tasks, today]
  );

  if (state.meta && !state.meta.hasSeenWelcome) {
    return (
      <Suspense fallback={null}>
        <WelcomeView onEnter={() => set((s) => ({ ...s, meta: { ...s.meta, hasSeenWelcome: true } }))} />
      </Suspense>
    );
  }

  const activeNavLabel = ALL_NAV.find((n) => n.id === view)?.label ?? "Today";

  const renderCorePane = (id: ViewId) => {
    switch (id) {
      case "dashboard":
        return <TodayRoom onNavigate={navigateView} />;
      case "tasks":
        return <TasksView />;
      case "calendar":
        return <CalendarView />;
      case "notes":
        return <NotesView />;
      case "habits":
        return <HabitsView />;
      case "focus":
        return <FocusView />;
      default:
        return null;
    }
  };

  const renderNonCorePane = () => {
    switch (view) {
      case "daylog":
        return <DayLogView />;
      case "reports":
        return <ReportsView />;
      case "review":
        return <ReviewView />;
      case "settings":
        return <SettingsView />;
      default:
        return null;
    }
  };

  const contentNode = (
    <Suspense fallback={null}>
      {visitedCore.map((coreId) => {
        const isActive = view === coreId;
        return (
          <div key={coreId} hidden={!isActive} className={isActive ? "block w-full" : "hidden"}>
            <motion.div
              key={isActive ? `active-${coreId}` : coreId}
              initial={isActive ? { opacity: 0.94, y: 3 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
              className="w-full"
            >
              {renderCorePane(coreId)}
            </motion.div>
          </div>
        );
      })}
      {!CORE_KEEP_ALIVE_VIEWS.includes(view) && (
        <motion.div
          key={`view-${view}`}
          initial={{ opacity: 0.94, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
          className="w-full"
        >
          {renderNonCorePane()}
        </motion.div>
      )}
    </Suspense>
  );

  return (
    <ContextualSidebarProvider>
      <div className="relative min-h-screen">
        <MobileTopBar
          view={view}
          activeLabel={activeNavLabel}
          onOpenPalette={() => setPaletteOpen(true)}
          onOpenNewTask={() => openTaskDialog()}
        />

        <DynamicIslandPill />

        {engine === "swiss" ? (
          <MonoSwissShell
            view={view}
            dueToday={dueToday}
            isLight={isLight}
            onToggleTheme={toggleTheme}
            onSelectView={navigateView}
            onOpenPalette={() => setPaletteOpen(true)}
            onOpenNewTask={() => openTaskDialog()}
          >
            {contentNode}
          </MonoSwissShell>
        ) : engine === "glass" ? (
          <LiquidGlassShell
            view={view}
            dueToday={dueToday}
            isLight={isLight}
            onToggleTheme={toggleTheme}
            onSelectView={navigateView}
            onOpenPalette={() => setPaletteOpen(true)}
            onOpenNewTask={() => openTaskDialog()}
          >
            {contentNode}
          </LiquidGlassShell>
        ) : engine === "neopop" ? (
          <PulseNeoPopShell
            view={view}
            dueToday={dueToday}
            isLight={isLight}
            onToggleTheme={toggleTheme}
            onSelectView={navigateView}
            onOpenPalette={() => setPaletteOpen(true)}
            onOpenNewTask={() => openTaskDialog()}
          >
            {contentNode}
          </PulseNeoPopShell>
        ) : (
          <div data-testid="engine-shell-bento">
            <Sidebar
              collapsed={sidebarCollapsed}
              onToggleCollapse={toggleSidebarCollapse}
              view={view}
              dueToday={dueToday}
              isLight={isLight}
              onToggleTheme={toggleTheme}
              onSelectView={navigateView}
              onOpenPalette={() => setPaletteOpen(true)}
              onOpenNewTask={() => openTaskDialog()}
            />

            <main
              className={cn(
                "zoomable relative z-10 ml-0 w-full px-3.5 pt-[calc(68px+var(--safe-top,0px))] pb-24 transition-[margin,width] duration-150 lg:py-6 lg:px-7",
                sidebarCollapsed ? "lg:ml-[64px] lg:w-[calc(100%-64px)]" : "lg:ml-[216px] lg:w-[calc(100%-216px)]"
              )}
            >
              {contentNode}
            </main>
          </div>
        )}

        <ShellOverlays
          greeting={greeting}
          closeGreeting={closeGreeting}
          paletteOpen={paletteOpen}
          setPaletteOpen={setPaletteOpen}
          onToggleTheme={toggleTheme}
        />

        <div className="lg:hidden">
          <MiniTimerPill />
        </div>
      </div>
    </ContextualSidebarProvider>
  );
}
