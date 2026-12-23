import { useEffect, useRef, useState } from 'react';

/** Reusable ResizeObserver hook returning measured width clamped >= minWidth (default 260px). */
export function useContainerWidth(minWidth = 260) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState<number>(minWidth);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const measured = Math.floor(el.getBoundingClientRect().width);
      if (measured > 0) {
        setWidth(Math.max(minWidth, measured));
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    return () => ro.disconnect();
  }, [minWidth]);

  return { ref, width };
}
