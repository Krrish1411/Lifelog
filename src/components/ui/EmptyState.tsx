import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="surface-card p-8 sm:p-10 flex flex-col items-center justify-center text-center gap-3">
      <span className="w-11 h-11 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
        {icon}
      </span>
      <div className="space-y-1 max-w-sm">
        <p className="text-sm font-semibold text-[var(--ink-primary)]">{title}</p>
        {description && (
          <p className="text-xs text-[var(--ink-muted)] leading-relaxed">{description}</p>
        )}
      </div>
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="mt-1 rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-4 py-2 text-xs font-semibold tactile-press"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
