import { useEffect, useState } from "react";
import { ChevronDown, Database, Info, Keyboard, Palette, Radio, Search, ShieldCheck, X } from "lucide-react";
import { APP_VERSION, type AppVersionInfo, type Settings } from "../types";
import { useApp } from "../store";
import { getVaultAuthInfo } from "../db/database";
import { isBrowser, triggerHaptic } from "../utils/native";
import { fetchRemoteVersionInfo, isNewerVersion } from "../utils/updater";
import { UpdateModal } from "../components/UpdateModal";
import { cn } from "../components/ui";
import { AppearanceTab } from "./settings/AppearanceTab";
import { SecurityTab } from "./settings/SecurityTab";
import { DataBackupTab } from "./settings/DataBackupTab";
import { ShortcutsTab } from "./settings/ShortcutsTab";
import { AboutTab } from "./settings/AboutTab";
import { SyncTab } from "./settings/SyncTab";
import type { RenderSectionFn } from "./settings/shared";

type SettingsTab = "appearance" | "sync" | "security" | "data" | "shortcuts" | "about";

const TABS: { id: SettingsTab; label: string; icon: typeof Palette }[] = [
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "security", label: "Security & Network", icon: ShieldCheck },
  { id: "sync", label: "Sync & Devices", icon: Radio },
  { id: "data", label: "Data & Backups", icon: Database },
  { id: "shortcuts", label: "Focus & Shortcuts", icon: Keyboard },
  { id: "about", label: "About", icon: Info },
];

export function SettingsView() {
  const { state, set, toast } = useApp();
  const [activeTab, setActiveTab] = useState<SettingsTab>("appearance");
  const [viewMode, setViewMode] = useState<"accordion" | "expanded">(() => {
    return (localStorage.getItem("lifelog.settings.viewMode") as "accordion" | "expanded") || "expanded";
  });
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const [settingsSearch, setSettingsSearch] = useState("");
  const [vaultHasMasterPw, setVaultHasMasterPw] = useState(false);

  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateResult, setUpdateResult] = useState<{
    status: "idle" | "latest" | "available" | "error";
    data?: AppVersionInfo;
    errorMsg?: string;
  }>({ status: "idle" });
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [currentAppVersion, setCurrentAppVersion] = useState<string>(APP_VERSION);

  useEffect(() => {
    getVaultAuthInfo()
      .then((info) => setVaultHasMasterPw(info.hasMasterPassword))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (isBrowser) {
      fetch("./version.json", { cache: "no-cache" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.version) setCurrentAppVersion(d.version);
        })
        .catch(() => {});
    }
  }, []);

  const checkForUpdates = async () => {
    setUpdateChecking(true);
    setUpdateResult({ status: "idle" });
    try {
      const data = await fetchRemoteVersionInfo();
      if (isNewerVersion(data.version, APP_VERSION)) {
        setUpdateResult({ status: "available", data });
        setShowUpdateModal(true);
      } else {
        setUpdateResult({ status: "latest", data });
        toast(`LifeLog is up to date (v${APP_VERSION})`, "ok");
      }
    } catch (err) {
      setUpdateResult({
        status: "error",
        errorMsg: err instanceof Error ? err.message : "Could not reach the releases server. Verify your connection.",
      });
    } finally {
      setUpdateChecking(false);
    }
  };

  const patch = (p: Partial<Settings>) =>
    set((st) => ({ ...st, settings: { ...st.settings, ...p } }));

  const toggleSection = (key: string) => {
    triggerHaptic("light");
    setExpandedSections((prev) => {
      const current = prev[key] !== undefined ? prev[key] : viewMode === "expanded";
      return { ...prev, [key]: !current };
    });
  };

  const expandAll = (expand: boolean) => {
    triggerHaptic("medium");
    const nextMode = expand ? "expanded" : "accordion";
    setViewMode(nextMode);
    localStorage.setItem("lifelog.settings.viewMode", nextMode);
    setExpandedSections({});
  };

  const section: RenderSectionFn = (title, sub, body, span = false, className, isPro, previewBadge) => {
    const isSearchActive = settingsSearch.trim().length > 0;
    const q = settingsSearch.trim().toLowerCase();
    const matchesSearch =
      !isSearchActive ||
      title.toLowerCase().includes(q) ||
      sub.toLowerCase().includes(q) ||
      (previewBadge ? previewBadge.toLowerCase().includes(q) : false);

    if (!matchesSearch) return null;

    const isExpanded = isSearchActive
      ? true
      : expandedSections[title] !== undefined
      ? expandedSections[title]
      : viewMode === "expanded";

    return (
      <div
        className={cn(
          "rounded-[12px] border border-[var(--line)] bg-[var(--panel)] w-full min-w-0 overflow-hidden transition-colors",
          span && "lg:col-span-2",
          className
        )}
      >
        <button
          type="button"
          onClick={() => toggleSection(title)}
          className="w-full p-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[var(--panel2)] transition-colors select-none"
          aria-expanded={isExpanded}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text)]">
                {title}
              </span>
              {previewBadge && (
                <span className="rounded-[6px] border border-[var(--accent)] bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--accent)] shrink-0">
                  {previewBadge}
                </span>
              )}
              {isPro && (
                <span className="px-1.5 py-0.5 rounded-[6px] text-[9px] font-mono font-semibold uppercase tracking-wider bg-[var(--panel2)] text-[var(--warn)] border border-[var(--line)] shrink-0">
                  PRO
                </span>
              )}
            </div>
            <div className="mt-0.5 text-[12px] text-[var(--mut)] truncate">{sub}</div>
          </div>
          <ChevronDown
            size={16}
            strokeWidth={1.75}
            className={cn("text-[var(--mut)] transition-transform duration-200 shrink-0", isExpanded && "rotate-180 text-[var(--accent)]")}
          />
        </button>

        {isExpanded && <div className="p-4 pt-3 border-t border-[var(--line)]">{body}</div>}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-5 w-full min-w-0">
      <div>
        <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-[var(--text)]">Settings</h1>
        <p className="mt-0.5 text-[13px] text-[var(--mut)]">
          Personalize themes, vault encryption, device sync, backups, and focus shortcuts.
        </p>
      </div>

      <div className="flex flex-col md:flex-row items-start gap-5 w-full min-w-0">
        {/* Left 220px Matte Category Rail */}
        <aside className="w-full md:w-[220px] shrink-0 rounded-[12px] border border-[var(--line)] bg-[var(--sidebar)] p-2">
          <nav aria-label="Settings categories" className="grid grid-cols-2 sm:grid-cols-3 md:flex md:flex-col gap-1">
            {TABS.map((t) => {
              const active = activeTab === t.id;
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(t.id);
                    triggerHaptic("light");
                  }}
                  className={cn(
                    "relative flex items-center gap-2.5 rounded-[8px] px-3 py-2 text-[12.5px] font-semibold transition-colors cursor-pointer select-none text-left border",
                    active
                      ? "bg-[var(--panel2)] text-[var(--text)] border-[var(--line)]"
                      : "border-transparent text-[var(--mut)] hover:text-[var(--text)] hover:bg-[var(--panel)]"
                  )}
                >
                  {active && (
                    <span className="hidden md:block absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[var(--accent)]" />
                  )}
                  <Icon
                    size={15}
                    strokeWidth={1.75}
                    className={cn("shrink-0", active ? "text-[var(--accent)]" : "text-[var(--mut)]")}
                  />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Card Stack */}
        <div className="flex-1 min-w-0 w-full flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 p-2 rounded-[12px] border border-[var(--line)] bg-[var(--panel)]">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--mut)]" strokeWidth={1.75} />
              <input
                type="text"
                value={settingsSearch}
                onChange={(e) => setSettingsSearch(e.target.value)}
                placeholder="Filter settings (theme, vault, lan, backup, shortcut)..."
                className="w-full pl-9 pr-8 py-1.5 text-[12.5px] bg-transparent border-none text-[var(--text)] placeholder:text-[var(--mut)] focus:outline-none"
              />
              {settingsSearch && (
                <button
                  type="button"
                  onClick={() => setSettingsSearch("")}
                  aria-label="Clear settings search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--mut)] hover:text-[var(--text)] p-0.5 rounded-[6px] cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0 justify-end">
              <button
                type="button"
                onClick={() => expandAll(viewMode !== "expanded")}
                className="px-2.5 py-1 text-[11.5px] font-semibold rounded-[6px] border border-[var(--line)] bg-[var(--panel2)] hover:border-[var(--accent)] text-[var(--text)] transition-colors cursor-pointer"
              >
                {viewMode === "expanded" ? "Collapse all" : "Expand all"}
              </button>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2 w-full min-w-0">
            {activeTab === "appearance" && <AppearanceTab section={section} patch={patch} />}
            {activeTab === "sync" && (
              <SyncTab
                section={section}
                patch={patch}
                onOpenSecurityAudit={() => setActiveTab("security")}
              />
            )}
            {activeTab === "security" && (
              <SecurityTab
                section={section}
                patch={patch}
                vaultHasMasterPw={vaultHasMasterPw}
                setVaultHasMasterPw={setVaultHasMasterPw}
                updateChecking={updateChecking}
                checkForUpdates={checkForUpdates}
              />
            )}
            {activeTab === "data" && <DataBackupTab section={section} />}
            {activeTab === "shortcuts" && <ShortcutsTab section={section} patch={patch} />}
            {activeTab === "about" && (
              <AboutTab
                section={section}
                patch={patch}
                currentAppVersion={currentAppVersion}
                updateChecking={updateChecking}
                updateResult={updateResult}
                checkForUpdates={checkForUpdates}
                onOpenUpdateModal={() => setShowUpdateModal(true)}
                onOpenSecurityAudit={() => setActiveTab("security")}
              />
            )}
          </div>
        </div>
      </div>

      <UpdateModal
        open={showUpdateModal}
        onClose={() => setShowUpdateModal(false)}
        data={updateResult.data || null}
      />
    </div>
  );
}
