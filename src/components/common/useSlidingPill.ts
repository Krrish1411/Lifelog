import { useCallback, useEffect, useRef, useState } from 'react';

interface PillRect {
  x: number;
  y: number;
  width: number;
  height: number;
  ready: boolean;
}

/** 2D ResizeObserver sliding pill hook with triggerKey support. */
export function useSlidingPill(triggerKey: string | number) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Map<string | number, HTMLElement>>(new Map());
  const [rect, setRect] = useState<PillRect>({ x: 0, y: 0, width: 0, height: 0, ready: false });

  const registerItem = useCallback(
    (key: string | number) => (el: HTMLElement | null) => {
      if (el) {
        itemRefs.current.set(key, el);
      } else {
        itemRefs.current.delete(key);
      }
    },
    [],
  );

  const measure = useCallback(() => {
    const activeEl = itemRefs.current.get(triggerKey);
    if (!activeEl) return;
    setRect({
      x: activeEl.offsetLeft,
      y: activeEl.offsetTop,
      width: activeEl.offsetWidth,
      height: activeEl.offsetHeight,
      ready: true,
    });
  }, [triggerKey]);

  useEffect(() => {
    measure();
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(container);
    return () => ro.disconnect();
  }, [measure]);

  const pillStyle: React.CSSProperties = {
    transform: `translate3d(${rect.x}px, ${rect.y}px, 0)`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    opacity: rect.ready ? 1 : 0,
    transition:
      'transform var(--dur-enter) var(--ease-enter), width var(--dur-enter) var(--ease-enter), height var(--dur-enter) var(--ease-enter), opacity var(--dur-micro) ease',
  };

  return { containerRef, registerItem, pillStyle };
}
