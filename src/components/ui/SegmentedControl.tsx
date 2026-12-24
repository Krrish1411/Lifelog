import type { ReactNode } from 'react';
import { useSlidingPill } from '../common/useSlidingPill';

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (id: T) => void;
  size?: 'sm' | 'md';
  ariaLabel?: string;
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = 'sm',
  ariaLabel,
  className = '',
}: SegmentedControlProps<T>) {
  const { containerRef, registerItem, pillStyle } = useSlidingPill(value);

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`relative inline-flex items-center rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-1 max-w-full overflow-x-auto ${className}`}
    >
      <span
        aria-hidden="true"
        style={pillStyle}
        className="absolute top-0 left-0 rounded-[var(--radius-pill)] bg-[var(--surface-1)] border border-[var(--border-subtle)] shadow-[var(--shadow-xs)] pointer-events-none"
      />
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            ref={registerItem(opt.id)}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className={`relative z-10 inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-pill)] font-medium whitespace-nowrap shrink-0 transition-colors tactile-press ${
              size === 'md' ? 'px-4 py-2 text-xs min-h-[36px]' : 'px-3 py-1.5 text-xs min-h-[32px]'
            } ${active ? 'text-[var(--ink-primary)] font-semibold' : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'}`}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
