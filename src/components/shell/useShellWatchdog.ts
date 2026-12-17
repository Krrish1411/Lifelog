import { useEffect, useRef } from "react";
import { useApp } from "../../store";
import { sessionSeconds } from "../../utils/core";
import { playTimerChime, playTimerStopSound } from "../../utils/audio";
import {
  configureStatusBar,
  dismissRunningTimerNotification,
  initNativeSystemBars,
  initNotificationActionListener,
  initNotificationChannels,
  initRunningTimerTrayListener,
  sendDesktopNotification,
  showRunningTimerNotification,
} from "../../utils/native";

/**
 * Handles Android native system bars, lock-screen timer controls,
 * and the 1-second session completion / overtime watchdog.
 */
export function useShellWatchdog(): void {
  const { state, set, toast } = useApp();
  const alertedGoalSessionsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    initNativeSystemBars();
    configureStatusBar(state.settings.themeMode === "dark");
    initNotificationChannels();
  }, [state.settings.themeMode]);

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
}
