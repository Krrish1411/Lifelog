import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface CustomSelectOption {
  value: string;
  label: string;
  hint?: string;
}

interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: CustomSelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  compact?: boolean;
}

export function CustomSelect({
  value,
  onChange,
  options,
  placeholder = 'Select...',
  ariaLabel,
  disabled = false,
  className = '',
  compact = false,
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();

  const selected = options.find((opt) => opt.value === value);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const toggleOpen = () => {
    if (disabled) return;
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        const idx = options.findIndex((opt) => opt.value === value);
        setActiveIndex(idx >= 0 ? idx : 0);
      }
      return next;
    });
  };

  const commitOption = (nextVal: string) => {
    onChange(nextVal);
    setOpen(false);
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        const idx = options.findIndex((opt) => opt.value === value);
        setActiveIndex(idx >= 0 ? idx : 0);
        setOpen(true);
        return;
      }
      setActiveIndex((prev) => {
        if (options.length === 0) return -1;
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        return (prev + delta + options.length) % options.length;
      });
    } else if (e.key === 'Enter' && open && activeIndex >= 0 && options[activeIndex]) {
      e.preventDefault();
      commitOption(options[activeIndex].value);
    }
  };

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={toggleOpen}
        onKeyDown={handleTriggerKeyDown}
        className={`w-full flex items-center justify-between gap-2 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] text-left text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] disabled:opacity-50 disabled:cursor-not-allowed ${
          compact ? 'min-h-[30px] px-2 py-1 text-[11px]' : 'min-h-[38px] px-3 py-2 text-xs'
        }`}
      >
        <span className={`truncate ${selected ? '' : 'text-[var(--ink-muted)]'}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-[var(--ink-muted)] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          id={listId}
          role="listbox"
          aria-label={ariaLabel}
          className="animate-popover-enter absolute left-0 right-0 mt-1.5 min-w-[160px] max-h-60 overflow-y-auto rounded-[var(--radius-input)] border border-[var(--border-strong)] bg-[var(--surface-elevated)] p-1 shadow-[var(--shadow-elevated)] z-50"
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isHighlighted = idx === activeIndex;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => commitOption(opt.value)}
                className={`w-full flex items-center justify-between gap-2 rounded-[8px] px-2.5 py-2 text-left text-xs transition-colors ${
                  isSelected
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                    : isHighlighted
                      ? 'bg-[var(--surface-2)] text-[var(--ink-primary)]'
                      : 'text-[var(--ink-primary)] hover:bg-[var(--surface-2)]'
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{opt.label}</span>
                  {opt.hint && (
                    <span className="block truncate text-[10px] text-[var(--ink-muted)]">
                      {opt.hint}
                    </span>
                  )}
                </span>
                {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
