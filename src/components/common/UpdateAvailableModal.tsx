import { useEffect, useState } from 'react';
import { Copy, ExternalLink, Sparkles, X } from 'lucide-react';
import { buildPlatformInstallAdvice, type AvailableUpdateInfo } from '../../core/updates/updateService';
import { getPlatformBridge, type HostOsInfo } from '../../platform/PlatformBridge';
import { useUiStore } from '../../stores/useUiStore';

interface UpdateAvailableModalProps {
  update: AvailableUpdateInfo | null;
  onClose: () => void;
  onSkipVersion: (tagName: string) => void;
}

export function UpdateAvailableModal({ update, onClose, onSkipVersion }: UpdateAvailableModalProps) {
  const [hostOs, setHostOs] = useState<HostOsInfo>('web');
  const pushToast = useUiStore((s) => s.pushToast);

  useEffect(() => {
    if (!update) return;
    void getPlatformBridge().then((b) => b.getHostOsInfo()).then(setHostOs);
  }, [update]);

  if (!update) return null;
  const advice = buildPlatformInstallAdvice(hostOs, update.assets, update.htmlUrl);

  const copyCommand = async () => {
    if (!advice.command) return;
    await navigator.clipboard?.writeText(advice.command);
    pushToast({ message: 'Install command copied.', tone: 'success' });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4" onClick={onClose}>
      <div
        className="w-full max-w-lg max-h-[96%] overflow-y-auto rounded-[var(--radius-modal)] border border-[var(--border-subtle)] glass-chrome shadow-[var(--shadow-modal)] animate-modal-enter p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--accent)]" />
              <span>Update Available — {update.tagName}</span>
            </h2>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">{update.name}</p>
          </div>
          <button type="button" aria-label="Close update dialog" onClick={onClose} className="p-1.5 text-[var(--ink-muted)]">
            <X className="w-4 h-4" />
          </button>
        </div>

        {update.body && (
          <div className="max-h-40 overflow-y-auto rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3 text-xs whitespace-pre-wrap text-[var(--ink-secondary)]">
            {update.body.slice(0, 1200)}
          </div>
        )}

        <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3 space-y-2 text-xs">
          <div className="font-semibold text-[var(--ink-primary)]">{advice.label}</div>
          {advice.command ? (
            <div className="flex items-center gap-2">
              <code className="flex-1 min-w-0 overflow-x-auto rounded bg-[var(--surface-1)] border border-[var(--border-subtle)] px-2.5 py-2 font-mono text-[11px]">
                {advice.command}
              </code>
              <button type="button" onClick={() => void copyCommand()} className="shrink-0 inline-flex items-center gap-1 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-2.5 py-2 font-medium min-h-[36px]">
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </button>
            </div>
          ) : advice.note ? (
            <p className="text-[var(--ink-muted)]">{advice.note}</p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex gap-2">
            <button type="button" onClick={() => onSkipVersion(update.tagName)} className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-3 py-2 text-xs min-h-[40px]">
              Skip This Version
            </button>
            <button type="button" onClick={onClose} className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-3 py-2 text-xs min-h-[40px]">
              Remind Later
            </button>
          </div>
          <button
            type="button"
            onClick={() => void getPlatformBridge().then((b) => b.openExternalUrl(advice.downloadUrl))}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-4 py-2 text-xs font-semibold min-h-[40px]"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Update Now</span>
          </button>
        </div>
      </div>
    </div>
  );
}
