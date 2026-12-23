import { useRef, useState } from 'react';
import { getPlatformBridge } from '../../platform/PlatformBridge';

interface HoldToConfirmButtonProps {
  label: string;
  onConfirm: () => void;
  durationMs?: number;
  className?: string;
}

export function HoldToConfirmButton({
  label,
  onConfirm,
  durationMs = 1100,
  className = '',
}: HoldToConfirmButtonProps) {
  const [holding, setHolding] = useState(false);
  const timerRef = useRef<number | null>(null);

  const start = () => {
    setHolding(true);
    timerRef.current = window.setTimeout(() => {
      setHolding(false);
      void getPlatformBridge().then((b) => b.triggerHaptic('warning'));
      onConfirm();
    }, durationMs);
  };

  const cancel = () => {
    setHolding(false);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  return (
    <button
      type="button"
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      className={`relative overflow-hidden rounded-[var(--radius-input)] border border-[var(--status-danger)] px-4 py-2.5 text-sm font-medium text-[var(--status-danger)] select-none tactile-press ${className}`}
    >
      <span
        aria-hidden="true"
        className="absolute inset-0 bg-[var(--status-danger)]/20 origin-left"
        style={{
          transform: holding ? 'scaleX(1)' : 'scaleX(0)',
          transition: holding ? `transform ${durationMs}ms linear` : 'transform 140ms ease',
        }}
      />
      <span className="relative z-10">{label}</span>
    </button>
  );
}
