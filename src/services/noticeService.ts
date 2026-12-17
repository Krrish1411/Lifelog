import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { APP_VERSION } from "../types";
import { todayIso } from "../utils/core";
import { isNewerVersion } from "../utils/updater";

export type NoticePlatform = "all" | "web" | "electron" | "android";
export type NoticeType = "info" | "warning" | "critical";

export interface DeveloperNoticeLink {
  id: string;
  label: string;
  url: string;
  kind?: string;
  variant?: "primary" | "outline";
}

export interface DeveloperNotice {
  id: string;
  enabled: boolean;
  type?: NoticeType;
  platforms?: NoticePlatform[];
  maxVersion?: string;
  title: string;
  message: string;
  bullets?: string[];
  ctaLabel?: string;
  ctaUrl?: string;
  links?: DeveloperNoticeLink[];
  notices?: DeveloperNotice[];
}

export const PRIMARY_NOTICE_URL =
  "https://raw.githubusercontent.com/Krrish1411/Lifelog-Releases/main/notice.json";
export const FALLBACK_NOTICE_URL =
  "https://krrish1411.github.io/Lifelog-Releases/notice.json";

const DISMISSED_IDS_KEY = "lifelog.notice.dismissed.v1";
const CACHED_NOTICE_KEY = "lifelog.notice.cached.v1";
const DAILY_NOTICE_DATE_KEY = "lifelog.notice.lastCheckDate.v1";

export function isSafeHttpsUrl(raw: string | undefined | null): boolean {
  if (!raw || typeof raw !== "string") return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function detectNoticePlatform(): Exclude<NoticePlatform, "all"> {
  if (typeof window !== "undefined") {
    if (window.electronAPI?.isElectron) return "electron";
    if (Capacitor.isNativePlatform() || Capacitor.getPlatform() === "android") return "android";
  }
  return "web";
}

export function getDismissedNoticeIds(): string[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(DISMISSED_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function dismissNotice(id: string): void {
  if (!id || typeof localStorage === "undefined") return;
  const cur = getDismissedNoticeIds();
  if (!cur.includes(id)) {
    localStorage.setItem(DISMISSED_IDS_KEY, JSON.stringify([...cur, id]));
  }
}

export function getCachedNotice(): DeveloperNotice | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(CACHED_NOTICE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DeveloperNotice;
    return parsed && typeof parsed.id === "string" ? parsed : null;
  } catch {
    return null;
  }
}

export function cacheNotice(notice: DeveloperNotice): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(CACHED_NOTICE_KEY, JSON.stringify(notice));
  } catch {}
}

export function isNoticeApplicable(
  notice: DeveloperNotice | null | undefined,
  opts: {
    platform?: Exclude<NoticePlatform, "all">;
    currentVersion?: string;
    dismissedIds?: string[];
    ignoreDismissed?: boolean;
  } = {}
): boolean {
  if (!notice || !notice.enabled || !notice.id || !notice.title) return false;
  const platform = opts.platform ?? detectNoticePlatform();
  const currentVersion = opts.currentVersion ?? APP_VERSION;
  const dismissedIds = opts.dismissedIds ?? getDismissedNoticeIds();

  if (!opts.ignoreDismissed && dismissedIds.includes(notice.id)) {
    return false;
  }

  const platforms = notice.platforms;
  if (Array.isArray(platforms) && platforms.length > 0) {
    if (!platforms.includes("all") && !platforms.includes(platform)) {
      return false;
    }
  }

  if (notice.maxVersion) {
    // Only show if currentVersion <= maxVersion (i.e. currentVersion is NOT strictly newer than maxVersion)
    if (isNewerVersion(currentVersion, notice.maxVersion)) {
      return false;
    }
  }

  return true;
}

export function resolveActiveNotice(
  root: DeveloperNotice | null | undefined,
  opts: {
    platform?: Exclude<NoticePlatform, "all">;
    currentVersion?: string;
    dismissedIds?: string[];
    ignoreDismissed?: boolean;
  } = {}
): DeveloperNotice | null {
  if (!root) return null;
  if (isNoticeApplicable(root, opts)) return root;
  const subNotices = root.notices;
  if (Array.isArray(subNotices)) {
    for (const sub of subNotices) {
      if (isNoticeApplicable(sub, opts)) return sub;
    }
  }
  return null;
}

async function fetchJson(url: string, timeoutMs = 7000): Promise<DeveloperNotice | null> {
  if (Capacitor.isNativePlatform()) {
    const response = await CapacitorHttp.get({
      url,
      connectTimeout: timeoutMs,
      readTimeout: timeoutMs,
    });
    if (response.status === 200 && response.data) {
      return typeof response.data === "string"
        ? (JSON.parse(response.data) as DeveloperNotice)
        : (response.data as DeveloperNotice);
    }
    throw new Error(`HTTP ${response.status}`);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: "GET", signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as DeveloperNotice;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchRemoteNotice(opts: { ignoreDismissed?: boolean } = {}): Promise<{
  raw: DeveloperNotice;
  active: DeveloperNotice | null;
}> {
  const ts = Date.now();
  let parsed: DeveloperNotice | null = null;
  try {
    parsed = await fetchJson(`${PRIMARY_NOTICE_URL}?_t=${ts}`, 6000);
  } catch {}

  if (!parsed) {
    try {
      parsed = await fetchJson(`${FALLBACK_NOTICE_URL}?_t=${ts}`, 6000);
    } catch {}
  }

  if (!parsed || typeof parsed.id !== "string") {
    throw new Error("Could not fetch developer notice. Check your internet connection.");
  }

  cacheNotice(parsed);
  const active = resolveActiveNotice(parsed, { ignoreDismissed: opts.ignoreDismissed });
  return { raw: parsed, active };
}

/**
 * Opt-in daily Developer Notice check (strictly max 1x/local calendar day).
 * Never runs if autoCheckUpdates !== true.
 */
export async function checkDailyNotice(
  autoCheckUpdates: boolean | undefined
): Promise<DeveloperNotice | null> {
  if (autoCheckUpdates !== true) return null;
  try {
    const today = todayIso();
    const last = typeof localStorage !== "undefined" ? localStorage.getItem(DAILY_NOTICE_DATE_KEY) : null;
    if (last === today) return null;

    const { active } = await fetchRemoteNotice({ ignoreDismissed: false });
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(DAILY_NOTICE_DATE_KEY, today);
    }
    return active;
  } catch {
    return null;
  }
}
