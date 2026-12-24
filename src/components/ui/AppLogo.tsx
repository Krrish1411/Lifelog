interface AppLogoProps {
  size?: 'sm' | 'md' | 'lg';
  compact?: boolean;
  showWordmark?: boolean;
}

export function AppLogo({
  size = 'md',
  compact = false,
  showWordmark = true,
}: AppLogoProps) {
  const px = size === 'lg' ? 36 : size === 'sm' ? 22 : 28;
  const textCls =
    size === 'lg'
      ? 'text-lg font-semibold tracking-tight'
      : size === 'sm'
        ? 'text-sm font-semibold tracking-tight'
        : 'text-base font-semibold tracking-tight';

  return (
    <span className="inline-flex items-center gap-2.5 shrink-0 select-none">
      <svg
        width={px}
        height={px}
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
        style={{ filter: 'drop-shadow(0 2px 6px color-mix(in srgb, var(--accent) 28%, transparent))' }}
      >
        <rect x="2" y="2" width="28" height="28" rx="8" fill="var(--accent)" />
        <rect
          x="2.75"
          y="2.75"
          width="26.5"
          height="26.5"
          rx="7.25"
          stroke="white"
          strokeOpacity="0.22"
          strokeWidth="1.5"
        />
        <path
          d="M11 8.5V21.5C11 22.0523 11.4477 22.5 12 22.5H21.5V19.5H14V8.5H11Z"
          fill="var(--accent-ink)"
        />
      </svg>
      {showWordmark && !compact && (
        <span className={`${textCls} text-[var(--ink-primary)] whitespace-nowrap`}>
          LifeLog OS
        </span>
      )}
    </span>
  );
}
