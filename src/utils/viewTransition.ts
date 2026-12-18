/**
 * Wraps UI engine or dark/light theme switches in the native View Transitions API
 * when supported and motion is not reduced, falling back immediately otherwise.
 */
export function runViewTransition(update: () => void, reduceMotion = false): void {
  const prefersReduced =
    reduceMotion ||
    (typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

  const doc =
    typeof document !== "undefined"
      ? (document as Document & {
          startViewTransition?: (cb: () => void) => { finished: Promise<void> };
        })
      : undefined;

  if (prefersReduced || !doc || typeof doc.startViewTransition !== "function") {
    update();
    return;
  }

  try {
    doc.startViewTransition(() => {
      update();
    });
  } catch {
    update();
  }
}
