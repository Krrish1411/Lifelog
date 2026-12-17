import { describe, it, expect, beforeEach } from "vitest";
import {
  isSafeHttpsUrl,
  isNoticeApplicable,
  resolveActiveNotice,
  type DeveloperNotice,
} from "../services/noticeService";

describe("Developer Notice Service", () => {
  const sampleNotice: DeveloperNotice = {
    id: "v2.0.0-launch",
    enabled: true,
    type: "info",
    platforms: ["all"],
    title: "LifeLog v2.0 Launched",
    message: "Welcome to LifeLog v2.0 with Obsidian Matte and instant navigation.",
    bullets: ["Zero CDN fonts", "Auto-contrast themes"],
    ctaLabel: "View on GitHub",
    ctaUrl: "https://github.com/Krrish1411/Lifelog",
  };

  describe("isSafeHttpsUrl", () => {
    it("allows valid https URLs", () => {
      expect(isSafeHttpsUrl("https://github.com/Krrish1411/Lifelog")).toBe(true);
      expect(isSafeHttpsUrl("https://instagram.com/krrish_1411")).toBe(true);
    });

    it("rejects non-https and dangerous schemes", () => {
      expect(isSafeHttpsUrl("http://insecure.example.com")).toBe(false);
      expect(isSafeHttpsUrl("javascript:alert(1)")).toBe(false);
      expect(isSafeHttpsUrl("file:///etc/passwd")).toBe(false);
      expect(isSafeHttpsUrl("")).toBe(false);
      expect(isSafeHttpsUrl(undefined)).toBe(false);
    });
  });

  describe("isNoticeApplicable", () => {
    it("returns true for enabled notice on matching platform and version", () => {
      expect(
        isNoticeApplicable(sampleNotice, {
          platform: "web",
          currentVersion: "2.0.0",
          dismissedIds: [],
        })
      ).toBe(true);
    });

    it("rejects disabled notices or notices missing title/id", () => {
      expect(isNoticeApplicable({ ...sampleNotice, enabled: false })).toBe(false);
      expect(isNoticeApplicable({ ...sampleNotice, title: "" })).toBe(false);
      expect(isNoticeApplicable({ ...sampleNotice, id: "" })).toBe(false);
      expect(isNoticeApplicable(null)).toBe(false);
    });

    it("filters out dismissed notices unless ignoreDismissed is true", () => {
      expect(
        isNoticeApplicable(sampleNotice, {
          platform: "web",
          dismissedIds: ["v2.0.0-launch"],
          ignoreDismissed: false,
        })
      ).toBe(false);

      expect(
        isNoticeApplicable(sampleNotice, {
          platform: "web",
          dismissedIds: ["v2.0.0-launch"],
          ignoreDismissed: true,
        })
      ).toBe(true);
    });

    it("enforces platform-specific targeting", () => {
      const androidOnly: DeveloperNotice = {
        ...sampleNotice,
        platforms: ["android"],
      };

      expect(
        isNoticeApplicable(androidOnly, {
          platform: "web",
          dismissedIds: [],
        })
      ).toBe(false);

      expect(
        isNoticeApplicable(androidOnly, {
          platform: "android",
          dismissedIds: [],
        })
      ).toBe(true);
    });

    it("enforces maxVersion constraints correctly", () => {
      const legacyNotice: DeveloperNotice = {
        ...sampleNotice,
        maxVersion: "1.9.5",
      };

      // App is on v2.0.0, which is newer than 1.9.5, so notice should NOT show
      expect(
        isNoticeApplicable(legacyNotice, {
          currentVersion: "2.0.0",
          dismissedIds: [],
        })
      ).toBe(false);

      // App is on v1.9.0, which is older than 1.9.5, so notice SHOULD show
      expect(
        isNoticeApplicable(legacyNotice, {
          currentVersion: "1.9.0",
          dismissedIds: [],
        })
      ).toBe(true);
    });
  });

  describe("resolveActiveNotice", () => {
    it("returns root notice when applicable", () => {
      const active = resolveActiveNotice(sampleNotice, {
        platform: "electron",
        dismissedIds: [],
      });
      expect(active?.id).toBe("v2.0.0-launch");
    });

    it("falls back to nested sub-notice if root is dismissed or not applicable", () => {
      const rootWithNested: DeveloperNotice = {
        ...sampleNotice,
        id: "root-dismissed",
        notices: [
          {
            id: "nested-v2-feature",
            enabled: true,
            title: "New Sub Feature",
            message: "Check out sub feature",
            platforms: ["all"],
          },
        ],
      };

      const active = resolveActiveNotice(rootWithNested, {
        platform: "web",
        dismissedIds: ["root-dismissed"],
      });
      expect(active?.id).toBe("nested-v2-feature");
    });

    it("returns null when all notices in payload are dismissed or inapplicable", () => {
      const active = resolveActiveNotice(sampleNotice, {
        platform: "web",
        dismissedIds: ["v2.0.0-launch"],
      });
      expect(active).toBeNull();
    });
  });
});
