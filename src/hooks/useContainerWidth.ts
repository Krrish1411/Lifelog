import { useEffect, useRef, useState } from "react";

export function useContainerWidth(minWidth = 260) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(minWidth);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const measured = Math.floor(el.getBoundingClientRect().width);
      if (measured > 0) setWidth(Math.max(minWidth, measured));
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [minWidth]);

  return { ref, width };
}
