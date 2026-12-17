import { useEffect, useState } from "react";
import { ArrowRight, Download, ExternalLink, RefreshCw, ShieldCheck, Sparkles } from "lucide-react";
import { Modal, Btn } from "./ui";
import { AppVersionInfo, APP_VERSION } from "../types";
import { detectDistribution, AppDistribution } from "../utils/native";
import { setSkippedVersion } from "../utils/updater";
import { useApp } from "../store";

interface UpdateModalProps {
  open: boolean;
  onClose: () => void;
  data: AppVersionInfo | null;
}

export function UpdateModal({ open, onClose, data }: UpdateModalProps) {
  const { set, toast } = useApp();
  const [dist, setDist] = useState<AppDistribution>("web");

  useEffect(() => {
    if (open) {
      detectDistribution().then(setDist);
    }
  }, [open]);

  if (!data) return null;

  let platformLabel = "Your Platform";
  let targetDownloadUrl: string | undefined = undefined;
  let ctaLabel = "Download Update";
  let helperNote = "Download the latest release package.";

  switch (dist) {
    case "windows-portable":
      platformLabel = "Windows (Portable)";
      targetDownloadUrl = data.downloads.windowsPortable || data.downloads.windows;
      ctaLabel = "Download Portable.exe";
      helperNote = "Replace your existing portable executable. Your encrypted vault stays intact.";
      break;
    case "windows-setup":
      platformLabel = "Windows (Installer)";
      targetDownloadUrl = data.downloads.windows;
      ctaLabel = "Download Setup.exe";
      helperNote = "Run the installer to update LifeLog in place.";
      break;
    case "linux-appimage":
      platformLabel = "Linux (.AppImage)";
      targetDownloadUrl = data.downloads.linux;
      ctaLabel = "Download AppImage";
      helperNote = "Replace your AppImage and keep executable permission (chmod +x).";
      break;
    case "linux-deb":
      platformLabel = "Linux (Debian / Ubuntu)";
      targetDownloadUrl = data.downloads.linuxDeb || data.downloads.linux;
      ctaLabel = "Download .deb";
      helperNote = "Install via software manager or sudo dpkg -i.";
      break;
    case "mac":
      platformLabel = "macOS (Universal)";
      targetDownloadUrl = data.downloads.mac;
      ctaLabel = "Download DMG";
      helperNote = "Open the DMG and drag LifeLog to Applications.";
      break;
    case "android":
      platformLabel = "Android (APK)";
      targetDownloadUrl = data.downloads.android;
      ctaLabel = "Download APK";
      helperNote = "Install directly over your current APK — your offline SQLite vault is preserved.";
      break;
    case "web":
    default:
      platformLabel = "Web / PWA";
      targetDownloadUrl = undefined;
      ctaLabel = "Reload App";
      helperNote = "Reload to activate the newest cached LifeLog Web build.";
      break;
  }

  const githubReleaseUrl = `https://github.com/Krrish1411/Lifelog-Releases/releases/tag/v${data.version}`;

  const handleSkipVersion = () => {
    setSkippedVersion(data.version);
    set((st) => ({
      ...st,
      settings: { ...st.settings, skippedUpdateVersion: data.version },
    }));
    toast(`Skipped update notifications for v${data.version}`, "ok");
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2.5 flex-wrap">
          <Sparkles style={{ color: "var(--accent)" }} size={17} />
          <span>Update Available</span>
          <span
            className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 font-mono text-[11.5px] font-bold tnum"
            style={{ borderColor: "var(--line)", background: "var(--bg)" }}
          >
            <span className="text-[var(--mut)]">v{APP_VERSION}</span>
            <ArrowRight size={11} className="text-[var(--mut)]" />
            <span style={{ color: "var(--accent)" }}>v{data.version}</span>
          </span>
        </div>
      }
      width={520}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <Btn variant="ghost" size="sm" onClick={handleSkipVersion}>
            Skip this version
          </Btn>
          <div className="flex items-center gap-2">
            <Btn variant="outline" size="sm" onClick={onClose}>
              Remind me later
            </Btn>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between text-[11px] font-mono tnum text-[var(--mut)]">
          <span>Target: {platformLabel}</span>
          <span>Released {data.releaseDate}</span>
        </div>

        {/* Clean Bulleted Changelog */}
        <div
          className="rounded-xl border p-3.5"
          style={{ borderColor: "var(--line)", background: "var(--bg)" }}
        >
          <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--mut)]">
            What's New in v{data.version}
          </div>
          <ul className="flex flex-col gap-1.5 text-[12.5px] leading-relaxed text-[var(--text)]">
            {data.changelog.map((c, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span
                  className="mt-1.5 h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ background: "var(--accent)" }}
                />
                <span>{c}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Primary Platform CTA */}
        <div
          className="rounded-xl border p-3.5 flex flex-col gap-2.5"
          style={{ borderColor: "var(--line)", background: "var(--panel2)" }}
        >
          <div className="text-[11.5px] font-medium text-[var(--mut)]">{helperNote}</div>

          {dist === "web" ? (
            <Btn
              variant="primary"
              onClick={() => window.location.reload()}
              className="w-full justify-center"
            >
              <RefreshCw size={14} />
              <span>{ctaLabel}</span>
            </Btn>
          ) : targetDownloadUrl ? (
            <a
              href={targetDownloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-colors hover:brightness-110"
              style={{ background: "var(--accent)", color: "var(--on-accent)" }}
            >
              <Download size={14} />
              <span>{ctaLabel}</span>
            </a>
          ) : null}
        </div>

        {/* Android SHA256SUMS + GitHub Release Link */}
        <div
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-[11px]"
          style={{ borderColor: "var(--line)", background: "var(--bg)" }}
        >
          <div className="flex items-center gap-2 text-[var(--mut)]">
            <ShieldCheck size={14} className="text-emerald-500 shrink-0" />
            <span>
              Verify <span className="font-mono font-bold text-[var(--text)]">SHA256SUMS.txt</span> on GitHub Releases before installing APK/desktop binaries.
            </span>
          </div>
          <a
            href={githubReleaseUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-bold text-[var(--accent)] hover:underline shrink-0"
          >
            <span>Release & Checksums</span>
            <ExternalLink size={11} />
          </a>
        </div>
      </div>
    </Modal>
  );
}
