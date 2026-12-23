import { Eye, EyeOff } from 'lucide-react';
import { useFeatureFlag, useSettingsStore } from '../../stores/useSettingsStore';
import { useVaultStore } from '../../stores/useVaultStore';

interface PrivacyBlurButtonProps {
  compact?: boolean;
  label?: string;
}

/**
 * 1-tap global Privacy Blur toggle bound directly to `settings.privacyBlurActive`
 * and gated by `ui.privacyBlurButton`.
 */
export function PrivacyBlurButton({ compact = false, label }: PrivacyBlurButtonProps) {
  const show = useFeatureFlag('ui.privacyBlurButton');
  const active = useSettingsStore((s) => s.settings.privacyBlurActive);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const dek = useVaultStore((s) => s.dek);

  if (!show) return null;

  const handleToggle = () => {
    void updateSettings({ privacyBlurActive: !active }, dek);
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={active ? 'Disable privacy blur' : 'Enable privacy blur'}
      aria-pressed={active}
      title={active ? 'Privacy Blur ON (click to reveal)' : 'Privacy Blur OFF (click to mask sensitive text)'}
      className={
        label
          ? `flex items-center gap-2.5 rounded-[var(--radius-input)] px-3 py-2 text-sm tactile-press transition-colors ${
              active
                ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-2)]'
            }`
          : `${compact ? 'min-w-[44px] min-h-[44px]' : 'p-2 min-w-[40px] min-h-[40px] border border-[var(--border-subtle)]'} flex items-center justify-center rounded-[var(--radius-input)] tactile-press transition-colors ${
              active
                ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/40'
                : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-2)]'
            }`
      }
    >
      {active ? <EyeOff className="w-4 h-4 shrink-0" /> : <Eye className="w-4 h-4 shrink-0" />}
      {label && <span>{active ? 'Privacy Blur: On' : label}</span>}
    </button>
  );
}
