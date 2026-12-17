import { memo, useEffect, useState } from "react";
import { fmtDateLong } from "../../utils/core";

export function todayIsoOf(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const ShellClock = memo(function ShellClock({ compact = false }: { compact?: boolean }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const p = (n: number) => String(n).padStart(2, "0");

  if (compact) {
    return (
      <div className="text-center font-mono text-[12px] font-semibold tnum" style={{ color: "var(--mut)" }}>
        <div style={{ color: "var(--text)" }}>
          {p(now.getHours())}:{p(now.getMinutes())}
        </div>
        <div className="text-[10px]">{p(now.getSeconds())}</div>
      </div>
    );
  }

  const shortDate = now.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

  return (
    <div className="flex flex-col leading-tight select-none min-w-0">
      <span className="font-mono text-[15px] font-semibold tnum whitespace-nowrap" style={{ color: "var(--text)" }}>
        {p(now.getHours())}:{p(now.getMinutes())}
        <span style={{ color: "var(--mut)" }}>:{p(now.getSeconds())}</span>
      </span>
      <span className="text-[11px] font-medium whitespace-nowrap truncate" style={{ color: "var(--mut)" }}>
        {shortDate}
      </span>
    </div>
  );
});

export const Logo = memo(function Logo({ small = false }: { small?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg width={small ? 26 : 30} height={small ? 26 : 30} viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="9" fill="var(--panel2)" stroke="var(--line)" />
        <circle
          cx="16"
          cy="16"
          r="9"
          fill="none"
          stroke="var(--accent)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray="42 15"
          transform="rotate(-90 16 16)"
        />
        <circle cx="16" cy="16" r="3" fill="var(--accent)" />
      </svg>
      {!small && (
        <div className="leading-none">
          <div className="font-display text-[15.5px] font-bold tracking-tight">LifeLog</div>
          <div className="mt-1 font-mono text-[10.5px] font-medium text-[var(--ok)] whitespace-nowrap">
            Local · AES-256
          </div>
        </div>
      )}
    </div>
  );
});
