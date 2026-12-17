import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

const TIMER_TICK_SYM = Symbol.for("lifelog.timerTick.context.v1");
const MINUTE_TICK_SYM = Symbol.for("lifelog.minuteTick.context.v1");
const globalTickStore = globalThis as unknown as Record<symbol, ReturnType<typeof createContext<number>> | undefined>;
const TimerTickCtx = (globalTickStore[TIMER_TICK_SYM] ??= createContext<number>(0));
const MinuteTickCtx = (globalTickStore[MINUTE_TICK_SYM] ??= createContext<number>(0));

/**
 * Isolated ticker provider so 1Hz timer ticks ONLY re-render active clock displays
 * (Focus view & TimerPopout), while Dashboard / Reports / DayLog / Review refresh on a 15s cadence.
 */
export function TimerTickProvider({
  hasRunningTimer,
  children,
}: {
  hasRunningTimer: boolean;
  children: ReactNode;
}) {
  const [timerTick, setTimerTick] = useState(0);
  const [minuteTick, setMinuteTick] = useState(0);

  useEffect(() => {
    if (!hasRunningTimer) return;
    const id = window.setInterval(() => {
      setTimerTick((t) => (t + 1) % 1000000);
    }, 1000);
    return () => window.clearInterval(id);
  }, [hasRunningTimer]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setMinuteTick((t) => (t + 1) % 1000000);
    }, 15000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <MinuteTickCtx.Provider value={minuteTick}>
      <TimerTickCtx.Provider value={timerTick}>{children}</TimerTickCtx.Provider>
    </MinuteTickCtx.Provider>
  );
}

/** 1-second tick active ONLY while a Focus or Break session is actively running (not paused). */
export function useTimerTick(): number {
  return useContext(TimerTickCtx);
}

/** 15-second tick for summary charts/KPIs on Dashboard, DayLog, Reports, and Review. */
export function useMinuteTick(): number {
  return useContext(MinuteTickCtx);
}
