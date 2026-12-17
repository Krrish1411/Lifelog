import { lazy, Suspense, useEffect, useState } from "react";
import { MotionConfig } from "framer-motion";
import { AppProvider, useApp } from "./store";
import { Shell } from "./components/Shell";

const TimerPopout = lazy(() =>
  import("./components/TimerPopout").then((m) => ({ default: m.TimerPopout }))
);

function AppRoot({ isPopout }: { isPopout: boolean }) {
  const { state } = useApp();
  return (
    <MotionConfig reducedMotion={state.settings.reduceMotion ? "always" : "user"}>
      {isPopout ? (
        <Suspense fallback={null}>
          <TimerPopout />
        </Suspense>
      ) : (
        <Shell />
      )}
    </MotionConfig>
  );
}

/**
 * LifeLog — a private, local-first life-logging system.
 * The AppProvider decrypts the at-rest state (or seeds first-run data),
 * then the Shell renders the active layout mode and view.
 */
export default function App() {
  const [isPopout, setIsPopout] = useState(
    () => typeof window !== "undefined" && window.location.hash === "#timer-popout"
  );

  useEffect(() => {
    const handleHash = () => {
      setIsPopout(window.location.hash === "#timer-popout");
    };
    window.addEventListener("hashchange", handleHash);
    return () => window.removeEventListener("hashchange", handleHash);
  }, []);

  return (
    <AppProvider>
      <AppRoot isPopout={isPopout} />
    </AppProvider>
  );
}
