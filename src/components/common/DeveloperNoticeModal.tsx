import { AlertTriangle, ExternalLink, Info, ShieldAlert, X } from 'lucide-react';
import type { DeveloperNotice } from '../../core/updates/updateService';
import { getPlatformBridge } from '../../platform/PlatformBridge';

interface DeveloperNoticeModalProps {
  notice: DeveloperNotice | null;
  onDismiss: (noticeId: string) => void;
}

export function DeveloperNoticeModal({ notice, onDismiss }: DeveloperNoticeModalProps) {
  if (!notice) return null;

  const badgeTone =
    notice.severity === 'critical'
      ? 'bg-[var(--status-danger)]/15 text-[var(--status-danger)]'
      : notice.severity === 'warning'
        ? 'bg-[var(--status-warning)]/15 text-[var(--status-warning)]'
        : 'bg-[var(--accent-soft)] text-[var(--accent)]';

  const Icon =
    notice.severity === 'critical' ? ShieldAlert : notice.severity === 'warning' ? AlertTriangle : Info;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4">
      <div className="w-full max-w-md max-h-[96%] overflow-y-auto rounded-[var(--radius-modal)] border border-[var(--border-subtle)] glass-chrome shadow-[var(--shadow-modal)] animate-modal-enter p-5 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1">
            <span className={`inline-flex items-center gap-1 rounded-[var(--radius-pill)] px-2 py-0.5 text-[11px] font-semibold uppercase ${badgeTone}`}>
              <Icon className="w-3 h-3" />
              {notice.severity}
            </span>
            <h2 className="text-base font-semibold">{notice.title}</h2>
          </div>
          <button type="button" aria-label="Dismiss notice" onClick={() => onDismiss(notice.id)} className="p-1.5 text-[var(--ink-muted)]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-[var(--ink-secondary)] whitespace-pre-wrap leading-relaxed">{notice.message}</p>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          {notice.actionUrl && notice.actionLabel && (
            <button
              type="button"
              onClick={() => void getPlatformBridge().then((b) => b.openExternalUrl(notice.actionUrl!))}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium min-h-[40px]"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{notice.actionLabel}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onDismiss(notice.id)}
            className="rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-4 py-2 text-xs font-semibold min-h-[40px]"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}
