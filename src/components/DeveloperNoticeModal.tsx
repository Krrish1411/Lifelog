import { AlertOctagon, AlertTriangle, ExternalLink, Info, Megaphone } from "lucide-react";
import {
  dismissNotice,
  isSafeHttpsUrl,
  type DeveloperNotice,
} from "../services/noticeService";
import { Btn, Modal, cn } from "./ui";

interface DeveloperNoticeModalProps {
  open: boolean;
  notice: DeveloperNotice | null;
  onClose: () => void;
  onDismissForever?: (id: string) => void;
}

export function DeveloperNoticeModal({
  open,
  notice,
  onClose,
  onDismissForever,
}: DeveloperNoticeModalProps) {
  if (!notice) return null;

  const type = notice.type ?? "info";
  const badgeStyle =
    type === "critical"
      ? {
          label: "Critical Notice",
          color: "#FF4D3D",
          bg: "rgba(255, 77, 61, 0.12)",
          border: "rgba(255, 77, 61, 0.35)",
          Icon: AlertOctagon,
        }
      : type === "warning"
      ? {
          label: "Important Notice",
          color: "#F59E0B",
          bg: "rgba(245, 158, 11, 0.12)",
          border: "rgba(245, 158, 11, 0.35)",
          Icon: AlertTriangle,
        }
      : {
          label: "Developer Notice",
          color: "#3B82F6",
          bg: "rgba(59, 130, 246, 0.12)",
          border: "rgba(59, 130, 246, 0.35)",
          Icon: Info,
        };

  const BadgeIcon = badgeStyle.Icon;

  const safeLinks = (notice.links ?? []).filter((l) => isSafeHttpsUrl(l.url));
  const hasCtaFallback =
    safeLinks.length === 0 && notice.ctaLabel && isSafeHttpsUrl(notice.ctaUrl);

  const handleDontShowAgain = () => {
    dismissNotice(notice.id);
    onDismissForever?.(notice.id);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2.5">
          <span
            className="flex h-7 w-7 items-center justify-center rounded-lg border shrink-0"
            style={{
              background: badgeStyle.bg,
              borderColor: badgeStyle.border,
              color: badgeStyle.color,
            }}
          >
            <Megaphone size={14} />
          </span>
          <span className="truncate">{notice.title}</span>
        </div>
      }
      width={540}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <Btn variant="ghost" size="sm" onClick={handleDontShowAgain}>
            Got it — Don't show again
          </Btn>
          <Btn variant="primary" size="sm" onClick={onClose}>
            Close
          </Btn>
        </div>
      }
    >
      <div className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-bold"
            style={{
              color: badgeStyle.color,
              background: badgeStyle.bg,
              borderColor: badgeStyle.border,
            }}
          >
            <BadgeIcon size={12} />
            {badgeStyle.label}
          </span>
          <span className="font-mono text-[10.5px] tnum text-[var(--mut)]">{notice.id}</span>
        </div>

        <p className="text-[13px] leading-relaxed text-[var(--text)] font-medium">
          {notice.message}
        </p>

        {Array.isArray(notice.bullets) && notice.bullets.length > 0 && (
          <ul
            className="flex flex-col gap-2 rounded-xl border p-3.5 text-[12.5px] leading-relaxed"
            style={{ borderColor: "var(--line)", background: "var(--bg)" }}
          >
            {notice.bullets.map((b, i) => (
              <li key={i} className="flex items-start gap-2.5 text-[var(--text)]">
                <span
                  className="mt-1.5 h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ background: badgeStyle.color }}
                />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        )}

        {(safeLinks.length > 0 || hasCtaFallback) && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {safeLinks.map((lnk) => (
              <a
                key={lnk.id}
                href={lnk.url}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors",
                  lnk.variant === "primary"
                    ? "bg-[var(--accent)] text-[var(--on-accent)] hover:brightness-110"
                    : "border border-[var(--line)] bg-[var(--panel2)] text-[var(--text)] hover:border-[var(--accent)]"
                )}
              >
                <span>{lnk.label}</span>
                <ExternalLink size={12} />
              </a>
            ))}
            {hasCtaFallback && (
              <a
                href={notice.ctaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] text-[var(--on-accent)] px-3.5 py-2 text-xs font-bold hover:brightness-110"
              >
                <span>{notice.ctaLabel}</span>
                <ExternalLink size={12} />
              </a>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
