import type { HostOsInfo } from '../../platform/PlatformBridge';
import { APP_VERSION } from '../backup/retentionConfig';

export const UPDATE_COOLDOWN_MS = 12 * 60 * 60 * 1000; // 12 hours
export const GITHUB_RELEASE_URL = 'https://api.github.com/repos/krrish1411/Lifelog/releases/latest';
export const NOTICE_PRIMARY_URL = 'https://krrish1411.github.io/Lifelog/notice.json';
export const NOTICE_FALLBACK_URL = 'https://raw.githubusercontent.com/krrish1411/Lifelog/main/public/notice.json';

export interface ReleaseAsset {
  name: string;
  browser_download_url: string;
}

export interface AvailableUpdateInfo {
  tagName: string;
  version: string;
  name: string;
  body: string;
  htmlUrl: string;
  publishedAt?: string;
  assets: ReleaseAsset[];
}

export interface DeveloperNotice {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  actionLabel?: string;
  actionUrl?: string;
}

export interface UpdateCheckResult {
  skippedByCooldown: boolean;
  checkedAt: number;
  update: AvailableUpdateInfo | null;
  notice: DeveloperNotice | null;
}

export interface PlatformInstallAdvice {
  label: string;
  command: string | null;
  downloadUrl: string;
  note?: string;
}

function parseVersionParts(v: string): { core: number[]; pre: string | null } {
  const clean = v.trim().replace(/^v/i, '');
  const [coreStr, pre = null] = clean.split('-', 2);
  const core = coreStr.split('.').map((p) => {
    const n = Number.parseInt(p, 10);
    return Number.isFinite(n) ? n : 0;
  });
  return { core, pre };
}

/**
 * Compares two semver strings. Returns >0 if `a > b`, <0 if `a < b`, 0 if equal.
 * Stable release ranks above pre-release of the same core version.
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseVersionParts(a);
  const pb = parseVersionParts(b);
  const len = Math.max(pa.core.length, pb.core.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa.core[i] ?? 0) - (pb.core[i] ?? 0);
    if (diff !== 0) return diff;
  }
  if (pa.pre === pb.pre) return 0;
  if (pa.pre === null) return 1;
  if (pb.pre === null) return -1;
  return pa.pre.localeCompare(pb.pre);
}

function isSafeHttpsUrl(url: unknown): url is string {
  return typeof url === 'string' && url.startsWith('https://');
}

function findAsset(assets: ReleaseAsset[], patterns: RegExp[]): ReleaseAsset | undefined {
  return assets.find((a) => patterns.some((re) => re.test(a.name)) && isSafeHttpsUrl(a.browser_download_url));
}

export function buildPlatformInstallAdvice(
  hostOs: HostOsInfo,
  assets: ReleaseAsset[],
  fallbackUrl = 'https://github.com/krrish1411/Lifelog/releases/latest',
): PlatformInstallAdvice {
  const safeFallback = isSafeHttpsUrl(fallbackUrl) ? fallbackUrl : 'https://github.com/krrish1411/Lifelog/releases/latest';

  if (hostOs === 'linux-arch') {
    const pkg = findAsset(assets, [/\.pkg\.tar\.zst$/i]);
    if (pkg) {
      return { label: 'Arch Linux (.pkg.tar.zst)', command: `curl -LO "${pkg.browser_download_url}" && sudo pacman -U "${pkg.name}"`, downloadUrl: pkg.browser_download_url };
    }
  }
  if (hostOs === 'linux-fedora') {
    const rpm = findAsset(assets, [/\.rpm$/i]);
    if (rpm) {
      return { label: 'Fedora / RPM', command: `curl -LO "${rpm.browser_download_url}" && sudo dnf install "./${rpm.name}"`, downloadUrl: rpm.browser_download_url };
    }
  }
  if (hostOs === 'linux-debian') {
    const deb = findAsset(assets, [/\.deb$/i]);
    if (deb) {
      return { label: 'Debian / Ubuntu (.deb)', command: `curl -LO "${deb.browser_download_url}" && sudo apt install "./${deb.name}"`, downloadUrl: deb.browser_download_url };
    }
  }
  if (hostOs === 'linux-appimage' || hostOs === 'linux-other') {
    const appImg = findAsset(assets, [/\.AppImage$/i]);
    if (appImg) {
      return { label: 'Linux AppImage', command: `curl -LO "${appImg.browser_download_url}" && chmod +x "${appImg.name}" && "./${appImg.name}"`, downloadUrl: appImg.browser_download_url };
    }
  }
  if (hostOs === 'windows') {
    const win = findAsset(assets, [/\.exe$/i, /\.msi$/i]);
    return { label: 'Windows Installer', command: null, downloadUrl: win?.browser_download_url ?? safeFallback, note: 'Download and run the installer to update in place.' };
  }
  if (hostOs === 'macos') {
    const dmg = findAsset(assets, [/\.dmg$/i]);
    return { label: 'macOS (.dmg)', command: null, downloadUrl: dmg?.browser_download_url ?? safeFallback, note: 'If macOS shows a warning, Right-Click the app → Open.' };
  }
  if (hostOs === 'android') {
    const apk = findAsset(assets, [/\.apk$/i]);
    return { label: 'Android (.apk)', command: null, downloadUrl: apk?.browser_download_url ?? safeFallback, note: 'Install the signed APK over your current app to keep all vault data.' };
  }
  return { label: 'Release Downloads', command: null, downloadUrl: safeFallback, note: 'Open the release page to download the latest build for your device.' };
}

async function fetchJsonSafe<T>(url: string, fetchImpl: typeof fetch): Promise<T | null> {
  try {
    const res = await fetchImpl(url, { headers: { Accept: 'application/json' }, cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function checkUpdatesAndNotices(params: {
  autoEnabled: boolean;
  lastCheckAt: number | null;
  skippedReleaseTag: string | null;
  dismissedNoticeIds: string[];
  currentVersion?: string;
  force?: boolean;
  now?: number;
  fetchImpl?: typeof fetch;
}): Promise<UpdateCheckResult> {
  const {
    autoEnabled,
    lastCheckAt,
    skippedReleaseTag,
    dismissedNoticeIds,
    currentVersion = APP_VERSION,
    force = false,
    now = Date.now(),
    fetchImpl = fetch,
  } = params;

  if (!force) {
    if (!autoEnabled) {
      return { skippedByCooldown: true, checkedAt: lastCheckAt ?? now, update: null, notice: null };
    }
    if (lastCheckAt !== null && now - lastCheckAt < UPDATE_COOLDOWN_MS) {
      return { skippedByCooldown: true, checkedAt: lastCheckAt, update: null, notice: null };
    }
  }

  let update: AvailableUpdateInfo | null = null;
  const release = await fetchJsonSafe<{
    tag_name?: string;
    name?: string;
    body?: string;
    html_url?: string;
    published_at?: string;
    assets?: ReleaseAsset[];
  }>(GITHUB_RELEASE_URL, fetchImpl);

  if (release?.tag_name && release.tag_name !== skippedReleaseTag && compareSemver(release.tag_name, currentVersion) > 0) {
    update = {
      tagName: release.tag_name,
      version: release.tag_name.replace(/^v/i, ''),
      name: release.name ?? release.tag_name,
      body: release.body ?? '',
      htmlUrl: isSafeHttpsUrl(release.html_url) ? release.html_url : 'https://github.com/krrish1411/Lifelog/releases/latest',
      publishedAt: release.published_at,
      assets: Array.isArray(release.assets) ? release.assets : [],
    };
  }

  type RawNotice = Partial<DeveloperNotice> & { active?: boolean };
  let rawPayload = await fetchJsonSafe<RawNotice | { notices?: RawNotice[] }>(NOTICE_PRIMARY_URL, fetchImpl);
  if (!rawPayload) {
    rawPayload = await fetchJsonSafe<RawNotice | { notices?: RawNotice[] }>(NOTICE_FALLBACK_URL, fetchImpl);
  }

  const candidates: RawNotice[] = rawPayload
    ? Array.isArray((rawPayload as { notices?: RawNotice[] }).notices)
      ? (rawPayload as { notices: RawNotice[] }).notices
      : [rawPayload as RawNotice]
    : [];

  const matched = candidates.find(
    (n) =>
      n &&
      n.active !== false &&
      typeof n.id === 'string' &&
      n.id.trim() !== '' &&
      typeof n.title === 'string' &&
      typeof n.message === 'string' &&
      !dismissedNoticeIds.includes(n.id),
  );

  let notice: DeveloperNotice | null = null;
  if (matched && matched.id && matched.title && matched.message) {
    const severity =
      matched.severity === 'critical' || matched.severity === 'warning' ? matched.severity : 'info';
    notice = {
      id: matched.id,
      title: matched.title,
      message: matched.message,
      severity,
      actionLabel: typeof matched.actionLabel === 'string' ? matched.actionLabel : undefined,
      actionUrl: isSafeHttpsUrl(matched.actionUrl) ? matched.actionUrl : undefined,
    };
  }

  return { skippedByCooldown: false, checkedAt: now, update, notice };
}
