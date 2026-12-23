interface ModulePlaceholderProps {
  title: string;
  phase: string;
}

export function ModulePlaceholder({ title, phase }: ModulePlaceholderProps) {
  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-6 space-y-1.5">
      <h1 className="text-lg font-semibold">{title}</h1>
      <p className="text-sm text-[var(--ink-secondary)]">
        Scheduled for implementation in {phase}.
      </p>
    </div>
  );
}
