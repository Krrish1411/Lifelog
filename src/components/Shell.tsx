import { Suspense, startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { Priority, ViewId } from "../types";
import { useApp } from "../store";
import { sessionSeconds, todayIso } from "../utils/core";
import { playTimerChime, playTimerStopSound } from "../utils/audio";
import { toggleThemeModePatch } from "../utils/themes";
import { useApplyTheme } from "../utils/useApplyTheme";
import { scrollToPageTop } from "../utils/scrollLock";
import {
  configureStatusBar,
  dismissRunningTimerNotification,
  initNativeSystemBars,
  initNotificationActionListener,
  initNotificationChannels,
  initRunningTimerTrayListener,
  sendDesktopNotification,
  showRunningTimerNotification,
} from "../utils/native";
import { cn } from "./ui";
import { MobileDrawer } from "./MobileDrawer";
import {
  ALL_NAV,
  CORE_KEEP_ALIVE_VIEWS,
  CalendarView,
  Dashboard,
  DayLogView,
  FocusView,
  HabitsView,
  NAV_SECTIONS,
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

export { NAV_SECTIONS, ALL_NAV };

export function Shell() {
  const { state, set, view, setView, openTaskDialog, toast } = useApp();
  const [greeting, setGreeting] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem("lifelog.sidebar.collapsed") === "1";
    } catch {
      return false;
    }
  });
  const [taskFilter, setTaskFilter] = useState<
    "inbox" | "today" | "all" | { project: string } | { tag: string } | { priority: Priority }
  >("today");
  const [visitedCore, setVisitedCore] = useState<ViewId[]>(() =>
    CORE_KEEP_ALIVE_VIEWS.includes(view) ? [view] : ["dashboard"]
  );

  const toggleSidebarCollapse = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("lifelog.sidebar.collapsed", next ? "1" : "0");
      } catch {}
      return next;
    });
  }, []);

  const navigateView = useCallback(
    (id: ViewId) => {
      scrollToPageTop("auto");
      startTransition(() => {
        setView(id);
      });
    },
    [setView]
  );

  // Track visited core views so they stay mounted (keep-alive) for instant re-entry
  useEffect(() => {
    if (CORE_KEEP_ALIVE_VIEWS.includes(view)) {
      setVisitedCore((prev) => (prev.includes(view) ? prev : [...prev, view]));
    }
  }, [view]);

  // Preload core view bundles on idle once booted
  useEffect(() => {
    if (state.meta?.hasSeenWelcome) {
      preloadCoreViews();
    }
  }, [state.meta?.hasSeenWelcome]);

  // Android Native Status Bar & Notification Channels
  useEffect(() => {
    initNativeSystemBars();
    configureStatusBar(state.settings.themeMode === "dark");
    initNotificationChannels();
  }, [state.settings.themeMode]);

  // Android Running Timer Notification tray listener
  useEffect(() => {
    return initRunningTimerTrayListener(() => {
      const sess = state.sessions.find((s) => s.status === "running" && !s.endedAt);
      if (!sess) return null;
      const isPaused = sess.pauses.length > 0 && !sess.pauses[sess.pauses.length - 1].resumeAt;
      const task = state.tasks.find((t) => t.id === sess.taskId);
      const remainingSec = sess.plannedMin
        ? Math.max(0, sess.plannedMin * 60 - sessionSeconds(sess))
        : undefined;
      return {
        running: true,
        taskTitle: sess.mode === "break" ? "Break" : task?.title ?? "Focus Session",
        mode: sess.mode,
        remainingSec,
        totalSec: sess.plannedMin ? sess.plannedMin * 60 : undefined,
        isPaused,
        startedAt: sess.startedAt,
        elapsedSec: sessionSeconds(sess),
      };
    });
  }, [state.sessions, state.tasks]);

  // Lock screen & notification shade actions (Pause, Resume, Stop)
  useEffect(() => {
    return initNotificationActionListener({
      onPause: () => {
        const sess = state.sessions.find((s) => s.status === "running" && !s.endedAt);
        if (!sess) return;
        const isPaused = sess.pauses.length > 0 && !sess.pauses[sess.pauses.length - 1].resumeAt;
        if (isPaused) return;
        const ts = Date.now();
        const task = state.tasks.find((t) => t.id === sess.taskId);
        const remainingSec = sess.plannedMin ? Math.max(0, sess.plannedMin * 60 - sessionSeconds(sess)) : undefined;
        set((s) => ({
          ...s,
          sessions: s.sessions.map((x) =>
            x.id === sess.id ? { ...x, updatedAt: ts, pauses: [...x.pauses, { at: ts, resumeAt: null }] } : x
          ),
        }));
        showRunningTimerNotification(
          sess.mode === "break" ? "Break" : task?.title ?? "Focus Session",
          sess.mode,
          remainingSec,
          true,
          sess.plannedMin ? sess.plannedMin * 60 : undefined,
          sess.startedAt,
          sessionSeconds(sess)
        );
      },
      onResume: () => {
        const sess = state.sessions.find((s) => s.status === "running" && !s.endedAt);
        if (!sess) return;
        const isPaused = sess.pauses.length > 0 && !sess.pauses[sess.pauses.length - 1].resumeAt;
        if (!isPaused) return;
        const ts = Date.now();
        const task = state.tasks.find((t) => t.id === sess.taskId);
        const remainingSec = sess.plannedMin ? Math.max(0, sess.plannedMin * 60 - sessionSeconds(sess)) : undefined;
        set((s) => ({
          ...s,
          sessions: s.sessions.map((x) => {
            if (x.id !== sess.id) return x;
            const pauses = [...x.pauses];
            const last = pauses[pauses.length - 1];
            if (last && !last.resumeAt) pauses[pauses.length - 1] = { ...last, resumeAt: ts };
            return { ...x, updatedAt: ts, pauses };
          }),
        }));
        showRunningTimerNotification(
          sess.mode === "break" ? "Break" : task?.title ?? "Focus Session",
          sess.mode,
          remainingSec,
          false,
          sess.plannedMin ? sess.plannedMin * 60 : undefined,
          sess.startedAt,
          sessionSeconds(sess)
        );
      },
      onStop: () => {
        const sess = state.sessions.find((s) => s.status === "running" && !s.endedAt);
        if (!sess) return;
        playTimerStopSound();
        const ts = Date.now();
        set((s) => ({
          ...s,
          sessions: s.sessions.map((x) =>
            x.id === sess.id
              ? {
                  ...x,
                  endedAt: ts,
                  status: "stopped",
                  updatedAt: ts,
                  pauses: x.pauses.map((p) => (p.resumeAt ? p : { ...p, resumeAt: ts })),
                }
              : x
          ),
        }));
        dismissRunningTimerNotification();
      },
    });
  }, [state.sessions, state.tasks, set]);

  // Sync view with URL hash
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
  }, [view]);

  useEffect(() => {
    scrollToPageTop("auto");
  }, [view]);

  useApplyTheme(state.settings);

  // Launch greeting
  useEffect(() => {
    const today = todayIso();
    if (state.settings.greeting === "every" || state.meta.lastGreetingDay !== today) setGreeting(true);
  }, []);
  const closeGreeting = useCallback(() => {
    setGreeting(false);
    set((s) => ({ ...s, meta: { ...s.meta, lastGreetingDay: todayIso() } }));
  }, [set]);

  // Global session watchdog
  const alertedGoalSessionsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const t = setInterval(() => {
      const running = state.sessions.find((s) => s.status === "running");
      if (!running || running.mode === "flow" || !running.plannedMin) return;
      if (sessionSeconds(running) >= running.plannedMin * 60) {
        if (running.mode === "break") {
          const ts = Date.now();
          set((st) => ({
            ...st,
            sessions: st.sessions.map((x) =>
              x.id === running.id
                ? {
                    ...x,
                    endedAt: ts,
                    status: "done",
                    updatedAt: ts,
                    pauses: x.pauses.map((p) => (p.resumeAt ? p : { ...p, resumeAt: ts })),
                  }
                : x
            ),
          }));
          playTimerChime("break");
          if (state.settings.notifyEnabled) {
            sendDesktopNotification("Break Finished", "Break is over — ready to focus again.");
          }
          toast("Break over — back to it", "ok");
        } else if (!alertedGoalSessionsRef.current.has(running.id)) {
          alertedGoalSessionsRef.current.add(running.id);
          playTimerChime("complete");
          if (state.settings.notifyEnabled) {
            sendDesktopNotification(
              "Focus Goal Reached",
              `Target achieved (${running.plannedMin}m). Keep flowing or finish when done.`
            );
          }
          toast("Focus goal reached! Continuing in overtime until stopped.", "ok");
        }
      }
    }, 1000);
    return () => clearInterval(t);
  }, [state.sessions, state.settings.notifyEnabled, toast, set]);

  const toggleTheme = useCallback(() => {
    const patch = toggleThemeModePatch(state.settings);
    set((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
    toast(`Switched to ${patch.themeMode} mode`, "ok");
  }, [state.settings, set, toast]);

  const today = todayIso();
  const dueToday = useMemo(
    () =>
      state.tasks.filter(
        (t) => !t.done && t.due && t.due <= today && (!t.snoozedUntil || t.snoozedUntil <= Date.now())
      ).length,
    [state.tasks, today]
  );

  const selectedTaskFilterKey = useMemo(() => {
    if (typeof taskFilter === "string") return taskFilter;
    if ("project" in taskFilter) return `p:${taskFilter.project}`;
    if ("tag" in taskFilter) return `t:${taskFilter.tag}`;
    return `pr:${taskFilter.priority}`;
  }, [taskFilter]);

  if (state.meta && !state.meta.hasSeenWelcome) {
    return (
      <Suspense fallback={null}>
        <WelcomeView
          onEnter={() => set((s) => ({ ...s, meta: { ...s.meta, hasSeenWelcome: true } }))}
        />
      </Suspense>
    );
  }

  const activeNavLabel = ALL_NAV.find((n) => n.id === view)?.label ?? "LifeLog";

  const renderCorePane = (id: ViewId) => {
    switch (id) {
      case "dashboard":
        return (
          <Suspense fallback={null}>
            {state.settings.uiMode !== "classic" ? (
              <TodayRoom onNavigate={navigateView} />
            ) : (
              <Dashboard />
            )}
          </Suspense>
        );
      case "tasks":
        return (
          <TasksView
            filter={taskFilter}
            onFilterChange={setTaskFilter}
            onOpenDrawer={() => setMobileNavOpen(true)}
          />
        );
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

  const viewOutlet = (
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
    <div className="relative min-h-screen">
      <MobileTopBar
        view={view}
        activeLabel={activeNavLabel}
        themeMode={state.settings.themeMode}
        onOpenTasksDrawer={() => setMobileNavOpen(true)}
        onToggleTheme={toggleTheme}
        onOpenPalette={() => setPaletteOpen(true)}
        onOpenNewTask={() => openTaskDialog()}
      />

      <MobileDrawer
        open={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        currentView={view}
        onSelectView={(v) => {
          navigateView(v);
          window.location.hash = v;
        }}
        onSelectTaskFilter={(f) => {
          setTaskFilter(f);
          navigateView("tasks");
          window.location.hash = "tasks";
        }}
        selectedTaskFilter={selectedTaskFilterKey}
      />

      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={toggleSidebarCollapse}
        view={view}
        themeMode={state.settings.themeMode}
        dueToday={dueToday}
        onSelectView={navigateView}
        onToggleTheme={toggleTheme}
        onOpenPalette={() => setPaletteOpen(true)}
        onOpenNewTask={() => openTaskDialog()}
      />

      <main
        className={cn(
          "zoomable relative z-10 ml-0 w-full px-3.5 pt-[calc(68px+var(--safe-top,0px))] pb-24 transition-[margin,width] duration-150 md:py-5 md:px-6",
          sidebarCollapsed ? "md:ml-[64px] md:w-[calc(100%-64px)]" : "md:ml-[224px] md:w-[calc(100%-224px)]"
        )}
      >
        {viewOutlet}
      </main>

      <ShellOverlays
        greeting={greeting}
        closeGreeting={closeGreeting}
        paletteOpen={paletteOpen}
        setPaletteOpen={setPaletteOpen}
        drawerOpen={mobileNavOpen}
        onCloseDrawer={() => setMobileNavOpen(false)}
        onToggleTheme={toggleTheme}
      />

      <MiniTimerPill />
    </div>
  );
}
