import { describe, it, expect } from "vitest";
import {
  parseHex,
  toHex,
  relativeLuminance,
  contrastRatio,
  ensureWcagContrast,
  bestAccentInk,
  softenAccentHex,
  computeAutoContrastTheme,
  getContrastReport,
  STITCH_ACCENTS,
} from "../utils/autoContrast";

describe("autoContrast Engine (WCAG 2.1 & Eye Comfort)", () => {
  describe("Hex parsing & Luminance math", () => {
    it("parses 6-digit and 3-digit hex colors correctly", () => {
      expect(parseHex("#FFFFFF")).toEqual([255, 255, 255]);
      expect(parseHex("#000000")).toEqual([0, 0, 0]);
      expect(parseHex("#FFF")).toEqual([255, 255, 255]);
      expect(parseHex("FF4D3D")).toEqual([255, 77, 61]);
      expect(parseHex("invalid")).toBeNull();
      expect(parseHex(null)).toBeNull();
    });

    it("formats RGB values to uppercase hex string", () => {
      expect(toHex(255, 255, 255)).toBe("#FFFFFF");
      expect(toHex(0, 0, 0)).toBe("#000000");
      expect(toHex(300, -20, 77)).toBe("#FF004D");
    });

    it("calculates relative luminance according to WCAG 2.1", () => {
      expect(relativeLuminance("#FFFFFF")).toBeCloseTo(1, 4);
      expect(relativeLuminance("#000000")).toBeCloseTo(0, 4);
      // Dark Obsidian base has very low luminance
      expect(relativeLuminance("#090A0E")).toBeLessThan(0.01);
      // Warm Alabaster base has high luminance
      expect(relativeLuminance("#F7F6F3")).toBeGreaterThan(0.9);
    });

    it("calculates exact contrast ratios", () => {
      // Pure black on pure white is 21:1
      expect(contrastRatio("#FFFFFF", "#000000")).toBeCloseTo(21, 1);
      // Same color on same color is 1:1
      expect(contrastRatio("#FF4D3D", "#FF4D3D")).toBeCloseTo(1, 1);
    });
  });

  describe("ensureWcagContrast & Ink Selection", () => {
    it("ensures foreground meets minimum contrast against background", () => {
      const fg = ensureWcagContrast("#888888", "#090A0E", 7.0);
      expect(contrastRatio(fg, "#090A0E")).toBeGreaterThanOrEqual(7.0);

      const fgLight = ensureWcagContrast("#888888", "#F7F6F3", 7.0);
      expect(contrastRatio(fgLight, "#F7F6F3")).toBeGreaterThanOrEqual(7.0);
    });

    it("picks high-contrast ink for button accents automatically", () => {
      // Pure yellow background requires dark ink
      expect(bestAccentInk("#FFFF00")).toBe("#090A0E");
      expect(contrastRatio(bestAccentInk("#FFFF00"), "#FFFF00")).toBeGreaterThanOrEqual(4.5);

      // Dark blue background requires white ink
      expect(bestAccentInk("#000033")).toBe("#FFFFFF");
      expect(contrastRatio(bestAccentInk("#000033"), "#000033")).toBeGreaterThanOrEqual(4.5);
    });

    it("softens vibrant accents in soft comfort mode", () => {
      const vibrant = "#FF0000";
      const softened = softenAccentHex(vibrant, 0.2);
      expect(softened).not.toBe(vibrant);
      expect(relativeLuminance(softened)).toBeGreaterThan(0);
    });
  });

  describe("computeAutoContrastTheme & getContrastReport", () => {
    it("builds dark theme with Obsidian Matte base and verified AAA text contrast", () => {
      const palette = computeAutoContrastTheme("dark", "standard", "#FF4D3D");
      expect(palette.bg).toBe("#090A0E");
      expect(palette.sidebar).toBe("#0D0F15");

      const report = getContrastReport(palette);
      expect(report.textRatio).toBeGreaterThanOrEqual(7.0);
      expect(report.mutedRatio).toBeGreaterThanOrEqual(4.5);
      expect(report.grade).toBe("AAA");
      expect(report.accentButtonRatio).toBeGreaterThanOrEqual(4.5);
    });

    it("builds light theme with Warm Alabaster base and verified AAA text contrast", () => {
      const palette = computeAutoContrastTheme("light", "standard", "#10B981");
      expect(palette.bg).toBe("#F7F6F3");
      expect(palette.sidebar).toBe("#F1EFE9");

      const report = getContrastReport(palette);
      expect(report.textRatio).toBeGreaterThanOrEqual(7.0);
      expect(report.mutedRatio).toBeGreaterThanOrEqual(4.5);
      expect(report.grade).toBe("AAA");
      expect(report.accentButtonRatio).toBeGreaterThanOrEqual(4.5);
    });

    it("handles extreme user-picked accents safely without unreadable text", () => {
      // Extreme pure yellow accent
      const yellowPalette = computeAutoContrastTheme("dark", "standard", "#FFFF00");
      const yellowReport = getContrastReport(yellowPalette);
      expect(yellowReport.accentButtonRatio).toBeGreaterThanOrEqual(4.5);
      expect(yellowPalette.onAccent).toBe("#090A0E");

      // Extreme deep navy accent
      const navyPalette = computeAutoContrastTheme("light", "standard", "#000033");
      const navyReport = getContrastReport(navyPalette);
      expect(navyReport.accentButtonRatio).toBeGreaterThanOrEqual(4.5);
      expect(navyPalette.onAccent).toBe("#FFFFFF");
    });

    it("verifies all 5 curated Stitch accents achieve safe button contrast", () => {
      for (const swatch of STITCH_ACCENTS) {
        const darkTheme = computeAutoContrastTheme("dark", "standard", swatch.hex);
        const darkRep = getContrastReport(darkTheme);
        expect(darkRep.accentButtonRatio).toBeGreaterThanOrEqual(4.5);

        const lightTheme = computeAutoContrastTheme("light", "standard", swatch.hex);
        const lightRep = getContrastReport(lightTheme);
        expect(lightRep.accentButtonRatio).toBeGreaterThanOrEqual(4.5);
      }
    });

    it("respects high-comfort mode with heightened contrast targets", () => {
      const highPalette = computeAutoContrastTheme("dark", "high", "#FF4D3D");
      const highRep = getContrastReport(highPalette);
      expect(highRep.textRatio).toBeGreaterThanOrEqual(10.0);
      expect(highRep.mutedRatio).toBeGreaterThanOrEqual(5.8);
      expect(highRep.grade).toBe("AAA");
    });
  });
});
