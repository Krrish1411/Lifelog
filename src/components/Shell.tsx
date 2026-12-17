import { Suspense, startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { Priority, ViewId } from "../types";
import { useApp } from "../store";
import {
  calculateFocusDayStreak,
  sessionSeconds,
  todayIso,
  trackedByDay,
} from "../utils/core";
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
import { Toggle, cn } from "./ui";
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
  WelcomeView,
  preloadCoreViews,
} from "./shell/viewLoaders";
import { Sidebar } from "./shell/Sidebar";
import { ControlTopBar, MobileTopBar, StatusBarFooter } from "./shell/TopBar";
import { MiniTimerPill } from "./shell/MiniTimerPill";
import { ShellOverlays } from "./shell/ShellOverlays";
import { ZenHome } from "./shell/ZenHome";

export { NAV_SECTIONS, ALL_NAV };

export function Shell() {
  const { state, set, view, setView, openTaskDialog, toast } = useApp();
  const layout = state.settings.layout;
  const [greeting, setGreeting] = useState(false);
  const [zenConfig, setZenConfig] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [taskFilter, setTaskFilter] = useState<
    "inbox" | "today" | "all" | { project: string } | { tag: string } | { priority: Priority }
  >("today");
  const [visitedCore, setVisitedCore] = useState<ViewId[]>(() =>
    CORE_KEEP_ALIVE_VIEWS.includes(view) ? [view] : ["dashboard"]
  );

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
  const tracked = useMemo(() => trackedByDay(state.sessions), [state.sessions]);
  const focusStreak = useMemo(() => calculateFocusDayStreak(state.sessions, today), [state.sessions, today]);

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
        return layout === "zen" ? <ZenHome /> : <Dashboard />;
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

  const mainLayoutClass =
    layout === "planify"
      ? "zoomable relative z-10 ml-0 w-full px-3.5 pt-[calc(68px+var(--safe-top,0px))] pb-28 md:ml-[84px] md:w-[calc(100%-84px)] md:px-6 md:py-6"
      : layout === "control"
      ? "zoomable relative z-10 min-h-0 w-full flex-1 px-3.5 pt-[calc(68px+var(--safe-top,0px))] pb-28 md:pt-[72px] md:px-6 md:pb-20"
      : layout === "desk"
      ? "zoomable relative z-10 ml-0 w-full px-3.5 pt-[calc(68px+var(--safe-top,0px))] pb-28 md:ml-[236px] md:w-[calc(100%-236px)] md:px-8 md:pt-6 md:pb-20"
      : layout === "zen"
      ? "zoomable relative z-10 min-h-0 w-full flex-1 px-3.5 pt-[calc(68px+var(--safe-top,0px))] pb-28 md:px-7 md:py-6"
      : "zoomable relative z-10 ml-0 w-full px-3.5 pt-[calc(68px+var(--safe-top,0px))] pb-28 md:ml-[276px] md:w-[calc(100%-276px)] md:px-8 md:py-6";

  return (
    <div className={cn("relative min-h-screen", layout === "control" && "flex flex-col")}>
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

      {layout === "control" ? (
        <ControlTopBar
          view={view}
          themeMode={state.settings.themeMode}
          onSelectView={navigateView}
          onToggleTheme={toggleTheme}
          onOpenPalette={() => setPaletteOpen(true)}
          onOpenNewTask={() => openTaskDialog()}
        />
      ) : (
        <Sidebar
          layout={layout}
          view={view}
          themeMode={state.settings.themeMode}
          dueToday={dueToday}
          zenConfig={zenConfig}
          onToggleZenConfig={() => setZenConfig((v) => !v)}
          onSelectView={navigateView}
          onToggleTheme={toggleTheme}
          onOpenPalette={() => setPaletteOpen(true)}
          onOpenNewTask={() => openTaskDialog()}
        />
      )}

      {layout === "zen" ? (
        <div className="relative z-10 ml-0 w-full min-h-screen md:ml-[68px] md:w-[calc(100%-68px)]">
          {view === "dashboard" && zenConfig && (
            <div
              className="pop mx-4 mt-4 flex flex-wrap items-center gap-4 rounded-xl border px-4 py-2.5 md:mx-6"
              style={{ background: "var(--panel2)", borderColor: "var(--line)" }}
            >
              <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: "var(--mut)" }}>
                Zen panels
              </span>
              {(["plan", "timer", "checkin", "insights"] as const).map((k) => (
                <Toggle
                  key={k}
                  checked={state.settings.zenPanels[k]}
                  onChange={(v) =>
                    set((s) => ({
                      ...s,
                      settings: { ...s.settings, zenPanels: { ...s.settings.zenPanels, [k]: v } },
                    }))
                  }
                  label={k === "checkin" ? "check-in" : k}
                />
              ))}
              <button
                type="button"
                onClick={() => setZenConfig(false)}
                className="ml-auto text-[11.5px] font-bold cursor-pointer hover:opacity-80"
                style={{ color: "var(--mut)" }}
              >
                Done
              </button>
            </div>
          )}
          <main className={mainLayoutClass}>{viewOutlet}</main>
        </div>
      ) : (
        <main className={mainLayoutClass}>{viewOutlet}</main>
      )}

      {(layout === "control" || layout === "desk") && (
        <StatusBarFooter
          dueToday={dueToday}
          todayMin={tracked.get(today) ?? 0}
          focusStreak={focusStreak}
          leftOffsetPx={layout === "desk" ? 236 : 0}
          onGoFocus={() => navigateView("focus")}
        />
      )}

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
