import { useState } from "react";
import { AlertCircle, CheckCircle2, Download, ExternalLink, Heart, Mail, Megaphone, RefreshCw, ShieldCheck, Sparkles } from "lucide-react";
import type { AppVersionInfo } from "../../types";
import { useApp } from "../../store";
import { isBrowser, isLinux, isLinuxDesktop, isNativeMobile } from "../../utils/native";
import { fetchRemoteNotice, getCachedNotice, type DeveloperNotice } from "../../services/noticeService";
import { DeveloperNoticeModal } from "../../components/DeveloperNoticeModal";
import { Btn, Labeled, Seg, TextInput, Toggle, cn } from "../../components/ui";
import type { PatchSettingsFn, RenderSectionFn } from "./shared";

export function AboutTab({
  section,
  patch,
  currentAppVersion,
  updateChecking,
  updateResult,
  checkForUpdates,
  onOpenUpdateModal,
  onOpenSecurityAudit,
}: {
  section: RenderSectionFn;
  patch: PatchSettingsFn;
  currentAppVersion: string;
  updateChecking: boolean;
  updateResult: {
    status: "idle" | "latest" | "available" | "error";
    data?: AppVersionInfo;
    errorMsg?: string;
  };
  checkForUpdates: () => void;
  onOpenUpdateModal: () => void;
  onOpenSecurityAudit?: () => void;
}) {
  const { state, set, toast } = useApp();
  const s = state.settings;
  const [noticeChecking, setNoticeChecking] = useState(false);
  const [activeNotice, setActiveNotice] = useState<DeveloperNotice | null>(() => getCachedNotice());
  const [noticeModalOpen, setNoticeModalOpen] = useState(false);

  const handleCheckNotice = async () => {
    setNoticeChecking(true);
    try {
      const { raw, active } = await fetchRemoteNotice({ ignoreDismissed: true });
      const target = active ?? raw;
      setActiveNotice(target);
      setNoticeModalOpen(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not check developer notice", "err");
    } finally {
      setNoticeChecking(false);
    }
  };

  return (
    <>
      {section(
        "Profile",
        "Used in greetings across the app.",
        (
          <div className="flex items-end gap-3">
            <Labeled label="Your name">
              <TextInput
                value={s.profileName}
                onChange={(e) => patch({ profileName: e.target.value })}
                placeholder="e.g. Krish Patel"
              />
            </Labeled>
            <div
              className="rounded-xl border px-3 py-2 text-[12.5px] font-bold"
              style={{
                borderColor: "var(--line)",
                background: "var(--bg)",
                color: "var(--accent)",
              }}
            >
              “Good morning{s.profileName.trim() ? `, ${s.profileName.trim()}` : ""}”
            </div>
          </div>
        )
      )}

      {section(
        "Time Format & Clock",
        "Controls how hours, schedules, and sleep time entries are displayed.",
        (
          <div className="flex flex-col gap-2.5">
            <Seg
              options={[
                { value: "12h", label: "12-Hour (e.g. 11:00 PM)" },
                { value: "24h", label: "24-Hour (e.g. 23:00)" },
              ]}
              value={s.timeFormat || "12h"}
              onChange={(val) => patch({ timeFormat: val as "12h" | "24h" })}
            />
            <span className="text-[11.5px] font-semibold" style={{ color: "var(--mut)" }}>
              Applies across the Life Log routine tracker, calendar blocks, task timestamps, and session history.
            </span>
          </div>
        )
      )}

      {section(
        "LifeLog Stream & Project",
        "Control whether the built-in 'Life Log' project and routine timeline are active across the app.",
        (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between p-3.5 rounded-xl border border-[var(--line)] bg-[var(--bg)]">
              <div className="space-y-1 pr-3">
                <div className="text-[13px] font-bold text-[var(--text)] flex items-center gap-2">
                  <span>🌊 Enable LifeLog Stream Project</span>
                  <span
                    className="chip !py-0.2 text-[9.5px]"
                    style={{
                      color: (s.showLifeLogProject ?? true) ? "var(--ok)" : "var(--mut)",
                    }}
                  >
                    {(s.showLifeLogProject ?? true) ? "Active" : "Hidden"}
                  </span>
                </div>
                <div className="text-[11.5px] font-medium text-[var(--mut)] leading-relaxed">
                  Track everyday lifestyle routines (sleep, reading, YouTube, vibe coding, meals) separately from deep work tasks. When turned off, the Life Log project and its entries are cleanly removed from Reports, Daily Review, Day Log, and project selectors. Your past data remains 100% safe and will instantly return if re-enabled.
                </div>
              </div>
              <Toggle
                checked={s.showLifeLogProject !== false}
                onChange={(checked) => {
                  patch({ showLifeLogProject: checked });
                  toast(checked ? "LifeLog Stream project enabled" : "LifeLog Stream project hidden from views", "ok");
                }}
              />
            </div>
          </div>
        ),
        true,
        undefined,
        false,
        (s.showLifeLogProject ?? true) ? "Active" : "Hidden"
      )}

      {section(
        "Mobile Architecture & Storage",
        "Mobile-optimized architecture with local-only storage and native system bars.",
        (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between rounded-xl border p-3" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
              <div>
                <div className="text-[13px] font-bold">Native Safe Area Insets</div>
                <div className="text-[11px] font-semibold" style={{ color: "var(--mut)" }}>Status bar and notch collision avoidance enabled</div>
              </div>
              <span className="chip !py-0.5 text-[11px] font-mono" style={{ color: "var(--ok)", borderColor: "var(--ok)" }}>Active</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border p-3" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
              <div>
                <div className="text-[13px] font-bold">Tactile Touch Feedback</div>
                <div className="text-[11px] font-semibold" style={{ color: "var(--mut)" }}>Haptic feedback on task completion &amp; reordering</div>
              </div>
              <span className="chip !py-0.5 text-[11px] font-mono" style={{ color: "var(--ok)", borderColor: "var(--ok)" }}>Enabled</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border p-3" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
              <div>
                <div className="text-[13px] font-bold">Local Encrypted Vault</div>
                <div className="text-[11px] font-semibold" style={{ color: "var(--mut)" }}>AES-256 zero-server storage on device</div>
              </div>
              <span className="chip !py-0.5 text-[11px] font-mono" style={{ color: "var(--accent)" }}>Offline Only</span>
            </div>
          </div>
        )
      )}

      {section(
        "Welcome Guide & Product Tour",
        "Explore LifeLog's architecture, 7 core feature pillars, and honest day workflow anytime.",
        (
          <div className="flex flex-col gap-2.5">
            <Btn
              variant="soft"
              className="self-start"
              onClick={() => {
                set((st) => ({ ...st, meta: { ...st.meta, hasSeenWelcome: false } }));
                toast("Opening Welcome Guide", "ok");
              }}
            >
              <Sparkles size={13} style={{ color: "var(--accent)" }} /> View Welcome &amp; Feature Guide
            </Btn>
            <span className="text-[11px] font-semibold" style={{ color: "var(--mut)" }}>
              Opens the full product introduction website with feature breakdowns and step-by-step guidance.
            </span>
          </div>
        )
      )}

      {section(
        "Software Updates & Releases",
        isBrowser
          ? "LifeLog Web Edition is hosted on edge networks and is always up to date. Download our standalone desktop and mobile apps below."
          : "LifeLog has zero background telemetry and never checks for updates without your explicit request. Click below to query the official LifeLog Releases repository.",
        (
          <div className="flex flex-col gap-3">
            <div
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border"
              style={{ borderColor: "var(--line)", background: "var(--bg)" }}
            >
              <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-lg flex items-center justify-center border shrink-0 mt-0.5 sm:mt-0" style={{ borderColor: "var(--line)", background: "var(--panel2)" }}>
                  <Sparkles size={18} style={{ color: "var(--accent)" }} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                    <span className="text-[13.5px] font-bold shrink-0">
                      {isBrowser ? "LifeLog Web Edition" : "LifeLog Desktop & Mobile"}
                    </span>
                    <span className="chip !py-0.5 text-[10.5px] font-mono shrink-0" style={{ borderColor: "var(--accent)", color: "var(--accent)" }}>
                      {isBrowser ? `v${currentAppVersion} · Always Up to Date` : `v${currentAppVersion} Sovereign`}
                    </span>
                    <span className="chip !py-0.5 text-[10.5px] font-mono border-emerald-500/40 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 shrink-0">
                      100% Open Source
                    </span>
                  </div>
                  <div className="text-[11px] font-semibold mt-0.5 break-words" style={{ color: "var(--mut)" }}>
                    {isBrowser
                      ? "Sandboxed Browser Storage · Zero-Cloud P2P · Always Up to Date"
                      : "Cryptographic offline vault · Native SQLite WAL · P2P DTLS Sync"}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
                <a
                  href="https://github.com/Krrish1411/Lifelog"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-ghost !text-xs !py-1.5 gap-1.5 font-bold"
                  title="View full source code on GitHub"
                >
                  Source Code
                </a>
                <Btn
                  variant="primary"
                  size="sm"
                  disabled={updateChecking}
                  onClick={checkForUpdates}
                  className="gap-1.5 font-bold"
                >
                  <RefreshCw size={13} className={cn(updateChecking && "animate-spin")} />
                  {updateChecking ? "Checking..." : "Check for Updates"}
                </Btn>
                {isBrowser && (
                  <a
                    href="https://github.com/Krrish1411/Lifelog-Releases/releases"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-ghost !text-xs !py-1.5 gap-1.5 font-bold cursor-pointer"
                  >
                    <Download size={13} />
                    Download App
                  </a>
                )}
                <a
                  href="https://github.com/Krrish1411/Lifelog-Releases/releases"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-ghost !text-xs !py-1.5 gap-1"
                  title="View Releases on GitHub"
                >
                  <ExternalLink size={12} />
                  Releases
                </a>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border px-3 py-2.5" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
              <div>
                <div className="text-[12.5px] font-bold">Automatic Background Update Check</div>
                <div className="text-[11px] font-semibold" style={{ color: "var(--mut)" }}>
                  Off by default for strict zero-cloud privacy. Turn on to check GitHub Releases once per day.
                </div>
              </div>
              <Toggle
                checked={s.autoCheckUpdates === true}
                onChange={(v) => patch({ autoCheckUpdates: v })}
              />
            </div>

            {isBrowser && updateResult.status === "idle" && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl border text-[12px] font-bold" style={{ borderColor: "var(--ok)", background: "rgba(16, 185, 129, 0.08)", color: "var(--ok)" }}>
                <CheckCircle2 size={15} />
                You are running the sovereign web build (v{currentAppVersion}). Refreshing loads the latest cached assets.
              </div>
            )}

            {updateResult.status === "latest" && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl border text-[12px] font-bold" style={{ borderColor: "var(--ok)", background: "rgba(16, 185, 129, 0.08)", color: "var(--ok)" }}>
                <CheckCircle2 size={15} />
                You are running the latest sovereign build (v{currentAppVersion}). Zero updates pending.
              </div>
            )}

            {!isBrowser && updateResult.status === "available" && updateResult.data && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl border text-[12px]" style={{ borderColor: "var(--accent)", background: "rgba(99, 102, 241, 0.08)" }}>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-[var(--accent)] flex items-center gap-1.5 flex-wrap">
                    <Sparkles size={14} className="shrink-0" /> LifeLog v{updateResult.data.version} is now available!
                  </div>
                  <div className="text-[11px] text-[var(--mut)] mt-0.5 font-medium break-words">
                    Released on {updateResult.data.releaseDate}. Click to view changelog and platform binaries.
                  </div>
                </div>
                <Btn variant="primary" size="sm" onClick={onOpenUpdateModal} className="self-start sm:self-auto shrink-0 font-bold">
                  View Update
                </Btn>
              </div>
            )}

            {!isBrowser && updateResult.status === "error" && (
              <div className="flex items-start gap-2 px-3 py-2 rounded-xl border text-[11.5px] font-semibold" style={{ borderColor: "var(--line)", background: "var(--panel2)", color: "var(--mut)" }}>
                <AlertCircle size={14} className="text-amber-500 shrink-0 mt-0.5" />
                <span>{updateResult.errorMsg}</span>
              </div>
            )}

            {onOpenSecurityAudit && (
              <div className="flex items-center justify-between pt-2 border-t border-[var(--line)] text-[11.5px]">
                <span className="flex items-center gap-1.5 text-[var(--mut)]">
                  <ShieldCheck size={13} className="text-emerald-500" />
                  <span>0 Hidden Cloud Calls — only 3 opt-in URLs exist.</span>
                </span>
                <button
                  type="button"
                  onClick={onOpenSecurityAudit}
                  className="font-bold text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Inspect Network Audit →
                </button>
              </div>
            )}
          </div>
        ),
        true
      )}

      {section(
        "Developer Notice",
        "Check for creator announcements, feedback prompts, or reopen dismissed notices anytime.",
        (
          <div className="flex flex-col gap-3">
            <div
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-3.5"
              style={{ borderColor: "var(--line)", background: "var(--bg)" }}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Megaphone size={15} style={{ color: "var(--accent)" }} />
                  <span className="text-[13px] font-bold">
                    {activeNotice ? activeNotice.title : "Developer Notice Feed"}
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] text-[var(--mut)] truncate">
                  {activeNotice
                    ? `${activeNotice.id} — ${activeNotice.message}`
                    : "Fetches < 1 KB notice.json only when triggered or opted in daily."}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {activeNotice && (
                  <Btn size="sm" variant="outline" onClick={() => setNoticeModalOpen(true)}>
                    View Cached
                  </Btn>
                )}
                <Btn size="sm" variant="primary" disabled={noticeChecking} onClick={handleCheckNotice}>
                  <RefreshCw size={12} className={cn(noticeChecking && "animate-spin")} />
                  {noticeChecking ? "Checking..." : "Check Developer Notice"}
                </Btn>
              </div>
            </div>
          </div>
        ),
        true
      )}

      {section(
        "Feedback & Community Support",
        "Zero telemetry means your voice is the only way we learn about issues, feature wishes, and usability quirks. Reach out directly or open a GitHub issue.",
        (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <a
              href={`mailto:getlifelog@proton.me?subject=${encodeURIComponent(`LifeLog Feedback & Diagnostics [v${currentAppVersion}]`)}&body=${encodeURIComponent(
                `Hi LifeLog Team,\n\n[Describe your feedback, bug report, or idea here]\n\n---\nSystem Diagnostics (No personal, habit, or task data included):\n- App Version: v${currentAppVersion}\n- Platform: ${isNativeMobile ? "Android" : isLinuxDesktop ? "Linux Desktop" : isLinux ? "Linux" : "Desktop/Web"}\n- User Agent: ${typeof navigator !== "undefined" ? navigator.userAgent : "Unknown"}\n`
              )}`}
              className="flex flex-col justify-between p-3.5 rounded-xl border transition-all hover:scale-[1.01] hover:border-[var(--accent)]"
              style={{ borderColor: "var(--line)", background: "var(--bg)" }}
            >
              <div>
                <div className="flex items-center gap-2 font-bold text-[13px] text-[var(--text)]">
                  <Mail size={15} style={{ color: "var(--accent)" }} />
                  <span>Direct Developer Support</span>
                </div>
                <div className="text-[11px] font-semibold mt-1 text-[var(--mut)]">
                  Encrypted email to <span className="font-mono text-[var(--text)]">getlifelog@proton.me</span> with automatic non-identifying diagnostics.
                </div>
              </div>
              <div className="mt-3 inline-flex items-center gap-1 text-[11.5px] font-bold text-[var(--accent)]">
                <span>Send Email</span>
                <ExternalLink size={11} />
              </div>
            </a>

            <a
              href="https://github.com/Krrish1411/Lifelog/issues"
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-col justify-between p-3.5 rounded-xl border transition-all hover:scale-[1.01] hover:border-[var(--accent)]"
              style={{ borderColor: "var(--line)", background: "var(--bg)" }}
            >
              <div>
                <div className="flex items-center gap-2 font-bold text-[13px] text-[var(--text)]">
                  <span>GitHub Public Issue Tracker</span>
                </div>
                <div className="text-[11px] font-semibold mt-1 text-[var(--mut)]">
                  Browse open issues, propose features, and track bug fixes transparently in the open source repo.
                </div>
              </div>
              <div className="mt-3 inline-flex items-center gap-1 text-[11.5px] font-bold text-[var(--accent)]">
                <span>Open Tracker</span>
                <ExternalLink size={11} />
              </div>
            </a>
          </div>
        ),
        true
      )}

      {section(
        "About LifeLog",
        "Personal, offline-first productivity system designed for daily clarity and deep work flow.",
        (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border" style={{ borderColor: "var(--line)", background: "var(--panel2)" }}>
              <div className="min-w-0">
                <div className="text-[14.5px] font-bold">LifeLog</div>
                <div className="text-[12px] font-semibold mt-0.5 break-words" style={{ color: "var(--mut)" }}>
                  Crafted with precision by <span className="font-extrabold text-[var(--accent)] tracking-tight">Krish Patel</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="https://github.com/Krrish1411/Lifelog"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="chip text-[11px] font-mono border-emerald-500/40 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 transition-colors cursor-pointer shrink-0"
                  title="100% Free & Open Source under the MIT License"
                >
                  ⭐ Open Source (MIT)
                </a>
                <span className="chip text-[11px] font-mono shrink-0">v{currentAppVersion} Sovereign</span>
              </div>
            </div>
            <div className="text-[11px] font-medium leading-relaxed" style={{ color: "var(--mut)" }}>
              100% Free &amp; Open Source under the MIT License · Zero telemetry · 100% offline-first · Local SQLite WAL &amp; IndexedDB storage · Source: <a href="https://github.com/Krrish1411/Lifelog" target="_blank" rel="noopener noreferrer" className="text-[var(--accent)] underline font-bold">github.com/Krrish1411/Lifelog</a>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-bold">
              <a href="https://github.com/Krrish1411/Lifelog-Releases" target="_blank" rel="noopener noreferrer" className="text-[var(--accent)] hover:underline inline-flex items-center gap-1">
                <span>Public Releases &amp; Downloads</span>
                <ExternalLink size={10} />
              </a>
              <span className="text-[var(--line)]">·</span>
              <a href="mailto:getlifelog@proton.me" className="text-[var(--accent)] hover:underline inline-flex items-center gap-1">
                <span>getlifelog@proton.me</span>
                <ExternalLink size={10} />
              </a>
            </div>
          </div>
        ),
        true
      )}

      {section(
        "Support LifeLog",
        "LifeLog is 100% free, private, sovereign software with zero trackers, zero telemetry, and zero ads. If LifeLog helps you stay focused and organized, consider supporting its independent development.",
        (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href="https://buymeacoffee.com/Krrish1411"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-bold shadow-xs transition-all hover:scale-[1.02] active:scale-[0.98] border border-black/80"
                style={{ background: "#FFDD00", color: "#000000" }}
              >
                <span>☕ Buy me a coffee</span>
              </a>
              <a
                href="https://github.com/sponsors"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-[12.5px] font-bold transition-all hover:scale-[1.02] active:scale-[0.98]"
                style={{ borderColor: "var(--line)", background: "var(--panel)", color: "var(--text)" }}
              >
                <Heart size={14} className="text-red-500 fill-red-500" /> GitHub Sponsors
              </a>
            </div>

            <div className="flex items-center justify-between rounded-xl border p-3 mt-1" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
              <div>
                <div className="text-[13px] font-bold">Milestone Supporter Prompts</div>
                <div className="text-[11px] font-semibold" style={{ color: "var(--mut)" }}>
                  Show an occasional coffee reminder after reaching major milestones (e.g. 10 completed tasks or 5 hours of deep focus).
                </div>
              </div>
              <Toggle checked={!s.muteSupportPrompt} onChange={(v) => patch({ muteSupportPrompt: !v })} />
            </div>

            <div className="text-[11px] font-medium" style={{ color: "var(--mut)" }}>
              Pay what you want · 100% goes directly to development · $0 mandatory cost for users
            </div>
          </div>
        ),
        true
      )}

      <DeveloperNoticeModal
        open={noticeModalOpen}
        notice={activeNotice}
        onClose={() => setNoticeModalOpen(false)}
      />
    </>
  );
}
