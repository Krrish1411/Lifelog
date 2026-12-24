import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  tintHex?: string;
  actions?: ReactNode;
}

export function PageHeader({
  title,
  subtitle,
  icon,
  tintHex,
  actions,
}: PageHeaderProps) {
  return (
    <header className="flex items-start sm:items-center justify-between flex-wrap gap-3">
      <div className="flex items-center gap-3 min-w-0">
        {icon && (
          <span
            className="w-10 h-10 rounded-[var(--radius-input)] flex items-center justify-center shrink-0 border border-[var(--border-subtle)]"
            style={
              tintHex
                ? {
                    backgroundColor: `color-mix(in srgb, ${tintHex} 14%, transparent)`,
                    color: tintHex,
                  }
                : {
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent)',
                  }
            }
          >
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink-primary)] leading-tight truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs text-[var(--ink-muted)] mt-0.5 leading-snug">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {actions && (
        <div className="flex items-center flex-wrap gap-2 shrink-0">
          {actions}
        </div>
      )}
    </header>
  );
}
