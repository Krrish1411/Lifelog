import { useEffect, useId } from "react";

export const SPRING_SNAPPY = { type: "spring", stiffness: 460, damping: 32, mass: 0.8 } as const;
export const SPRING_GENTLE = { type: "spring", stiffness: 300, damping: 28, mass: 0.9 } as const;
export const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;
export const EASE_ENTER = [0.23, 1, 0.32, 1] as const;
export const EASE_PUSH = [0.32, 0.72, 0, 1] as const;
export const EASE_EXIT = [0.4, 0, 1, 1] as const;

export const contextualSidebarVariants = {
  initial: (dir: number) => ({ x: dir > 0 ? 36 : -36, opacity: 0 }),
  animate: {
    x: 0,
    opacity: 1,
    transition: { duration: 0.28, ease: EASE_PUSH },
  },
  exit: (dir: number) => ({
    x: dir > 0 ? -24 : 24,
    opacity: 0,
    transition: { duration: 0.18, ease: EASE_EXIT },
  }),
};

export const viewVariants = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.18, ease: EASE_OUT_EXPO } },
  exit: { opacity: 0, y: -4, transition: { duration: 0.12 } },
};

export const modalVariants = {
  initial: { opacity: 0, scale: 0.96, y: 8 },
  animate: { opacity: 1, scale: 1, y: 0, transition: SPRING_SNAPPY },
  exit: { opacity: 0, scale: 0.97, y: 6, transition: { duration: 0.12 } },
};

export const listItemVariants = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0, transition: SPRING_GENTLE },
  exit: { opacity: 0, height: 0, marginBottom: 0, transition: { duration: 0.16 } },
};

// LIFO Escape stack so nested overlays (e.g., Confirm on top of TaskDialog or Palette) close topmost-first.
const escapeStack: { id: string; priority: number }[] = [];

export function useEscapeLayer(active: boolean, onEscape: () => void, priority = 0) {
  const id = useId();

  useEffect(() => {
    if (!active) return;
    escapeStack.push({ id, priority });
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (escapeStack.length === 0) return;
      let top = escapeStack[0];
      for (let i = 1; i < escapeStack.length; i++) {
        if (escapeStack[i].priority >= top.priority) {
          top = escapeStack[i];
        }
      }
      if (top.id === id) {
        e.preventDefault();
        e.stopPropagation();
        onEscape();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      const idx = escapeStack.findIndex((entry) => entry.id === id);
      if (idx !== -1) escapeStack.splice(idx, 1);
    };
  }, [active, onEscape, priority, id]);
}
