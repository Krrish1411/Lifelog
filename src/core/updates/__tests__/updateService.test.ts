import { describe, expect, it, vi } from 'vitest';
import {
  buildPlatformInstallAdvice,
  checkUpdatesAndNotices,
  compareSemver,
  GITHUB_RELEASE_URL,
  NOTICE_FALLBACK_URL,
  NOTICE_PRIMARY_URL,
  UPDATE_COOLDOWN_MS,
} from '../updateService';

describe('updateService', () => {
  it('compares semver correctly including pre-release tags', () => {
    expect(compareSemver('0.2.0', '0.1.0-alpha')).toBeGreaterThan(0);
    expect(compareSemver('0.1.0', '0.1.0-alpha')).toBeGreaterThan(0);
    expect(compareSemver('v1.0.0', '1.0.0')).toBe(0);
    expect(compareSemver('0.1.0-alpha', '0.2.0')).toBeLessThan(0);
  });

  it('respects 12h cooldown unless force=true and skips network when auto-check disabled', async () => {
    const mockFetch = vi.fn();
    const now = 1_700_000_000_000;

    const disabled = await checkUpdatesAndNotices({
      autoEnabled: false,
      lastCheckAt: null,
      skippedReleaseTag: null,
      dismissedNoticeIds: [],
      now,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    expect(disabled.skippedByCooldown).toBe(true);
    expect(mockFetch).not.toHaveBeenCalled();

    const cooled = await checkUpdatesAndNotices({
      autoEnabled: true,
      lastCheckAt: now - (UPDATE_COOLDOWN_MS - 1000),
      skippedReleaseTag: null,
      dismissedNoticeIds: [],
      now,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    expect(cooled.skippedByCooldown).toBe(true);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('fetches release + notice fallback cleanly and fails silently offline', async () => {
    const offline = await checkUpdatesAndNotices({
      autoEnabled: true,
      lastCheckAt: null,
      skippedReleaseTag: null,
      dismissedNoticeIds: [],
      force: true,
      fetchImpl: vi.fn(async () => {
        throw new Error('offline');
      }) as unknown as typeof fetch,
    });
    expect(offline.skippedByCooldown).toBe(false);
    expect(offline.update).toBeNull();
    expect(offline.notice).toBeNull();

    const fetchMock = vi.fn(async (url: string) => {
      if (url === GITHUB_RELEASE_URL) {
        return {
          ok: true,
          json: async () => ({
            tag_name: 'v0.2.0',
            name: 'LifeLog OS 0.2.0',
            body: 'Faster sync',
            html_url: 'https://github.com/krrish1411/Lifelog/releases/tag/v0.2.0',
            assets: [{ name: 'lifelog-0.2.0.pkg.tar.zst', browser_download_url: 'https://github.com/krrish1411/Lifelog/releases/download/v0.2.0/lifelog-0.2.0.pkg.tar.zst' }],
          }),
        };
      }
      if (url === NOTICE_PRIMARY_URL) {
        return { ok: false, json: async () => ({}) };
      }
      if (url === NOTICE_FALLBACK_URL) {
        return {
          ok: true,
          json: async () => ({
            id: 'notice_01',
            active: true,
            severity: 'warning',
            title: 'Backup reminder',
            message: 'Export a manual backup before upgrading.',
          }),
        };
      }
      return { ok: false, json: async () => ({}) };
    });

    const res = await checkUpdatesAndNotices({
      autoEnabled: true,
      lastCheckAt: null,
      skippedReleaseTag: null,
      dismissedNoticeIds: [],
      force: true,
      currentVersion: '0.1.0-alpha',
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(res.update?.tagName).toBe('v0.2.0');
    expect(res.notice?.id).toBe('notice_01');
    const archAdvice = buildPlatformInstallAdvice('linux-arch', res.update!.assets);
    expect(archAdvice.command).toContain('sudo pacman -U');
  });
});
