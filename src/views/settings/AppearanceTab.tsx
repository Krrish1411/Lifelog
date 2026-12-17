import { useMemo } from "react";
import { Check, Eye, Moon, RotateCcw, ShieldCheck, Sparkles, Sun } from "lucide-react";
import { DEFAULT_SETTINGS, FONT_PAIRS, type FontPair } from "../../types";
import { useApp } from "../../store";
import {
  computeAutoContrastTheme,
  getContrastReport,
  STITCH_ACCENTS,
  type ComfortLevel,
} from "../../utils/autoContrast";
import { Btn, Seg, Toggle, cn } from "../../components/ui";
import type { PatchSettingsFn, RenderSectionFn } from "./shared";

export function AppearanceTab({
  section,
  patch,
}: {
  section: RenderSectionFn;
  patch: PatchSettingsFn;
}) {
  const { state, toast } = useApp();
  const s = state.settings;
  const mode = s.themeMode === "dark" ? "dark" : "light";
  const comfort: ComfortLevel = s.highContrast ? "high" : s.eyeComfort ?? "standard";

  const palette = useMemo(
    () => computeAutoContrastTheme(mode, comfort, s.accent || "#FF4D3D"),
    [mode, comfort, s.accent]
  );
  const report = useMemo(() => getContrastReport(palette), [palette]);

  const setComfort = (next: ComfortLevel) => {
    patch({
      eyeComfort: next,
      highContrast: next === "high",
      tokens: {},
    });
  };

  const resetDefaults = () => {
    patch({
      themeMode: DEFAULT_SETTINGS.themeMode,
      accent: DEFAULT_SETTINGS.accent,
      eyeComfort: "standard",
      highContrast: false,
      compactDensity: false,
      fontPair: "inter",
      uiZoom: 100,
      reduceMotion: false,
      tokens: {},
    });
    toast("Appearance reset to Obsidian Matte defaults", "ok");
  };

  return (
    <>
      {section(
        "Live Eye-Comfort Preview",
        "Auto-Contrast enforces WCAG AAA legibility across every surface and custom accent.",
        <div className="flex flex-col gap-3 pt-1">
          <div
            className="rounded-xl border p-4 flex flex-col gap-3"
            style={{ background: palette.bg, borderColor: palette.line, color: palette.text }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-bold"
                  style={{
                    borderColor: palette.ok,
                    color: palette.ok,
                    background: palette.panel,
                  }}
                >
                  <ShieldCheck size={12} />
                  Eye Comfort: {report.grade} {report.textRatio}:1
                </span>
                <span className="text-[11px] font-mono tnum" style={{ color: palette.mut }}>
                  Muted {report.mutedRatio}:1 · Button {report.accentButtonRatio}:1
                </span>
              </div>
              <span
                className="rounded-md px-2.5 py-1 text-[11px] font-bold font-mono tnum"
                style={{ background: palette.accent, color: palette.onAccent }}
              >
                24:59 Focus
              </span>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <div
                className="flex items-center justify-between rounded-lg border px-3 py-2"
                style={{ background: palette.panel, borderColor: palette.line }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-3.5 w-3.5 rounded-full border-2 shrink-0"
                    style={{ borderColor: palette.accent }}
                  />
                  <span className="text-[12.5px] font-semibold truncate">Ship v2.0 Launch Notice</span>
                </div>
                <span className="text-[10.5px] font-mono tnum" style={{ color: palette.mut }}>
                  30m
                </span>
              </div>
              <div
                className="flex items-center justify-between rounded-lg border px-3 py-2"
                style={{ background: palette.panel, borderColor: palette.line }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: palette.ok }} />
                  <span className="text-[12.5px] font-semibold truncate">Morning Run · 14d streak</span>
                </div>
                <Check size={13} style={{ color: palette.ok }} />
              </div>
            </div>
          </div>
        </div>,
        true,
        undefined,
        false,
        `Eye Comfort: ${report.grade} ${report.textRatio}:1`
      )}

      {section(
        "Theme Surface & Eye Comfort",
        "Switch between Obsidian Matte Dark and Warm Alabaster Light with low-fatigue presets.",
        <div className="flex flex-col gap-4 pt-1">
          <div className="grid grid-cols-2 gap-3">
            {[
              {
                id: "dark" as const,
                label: "Obsidian Matte",
                sub: "Deep #090A0E surface",
                bg: "#090A0E",
                card: "#11131A",
                fg: "#F3F4F6",
                Icon: Moon,
              },
              {
                id: "light" as const,
                label: "Warm Alabaster",
                sub: "Crisp #F7F6F3 paper",
                bg: "#F7F6F3",
                card: "#FFFFFF",
                fg: "#111318",
                Icon: Sun,
              },
            ].map((item) => {
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => patch({ themeMode: item.id, tokens: {} })}
                  className={cn(
                    "flex flex-col gap-2 rounded-xl border p-3 text-left transition-colors cursor-pointer",
                    active ? "border-[var(--accent)] ring-1 ring-[var(--accent)]" : "border-[var(--line)]"
                  )}
                  style={{ background: item.bg, color: item.fg }}
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-[12.5px] font-bold">
                      <item.Icon size={14} /> {item.label}
                    </span>
                    {active && (
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ background: palette.accent }}
                      />
                    )}
                  </div>
                  <div
                    className="rounded-md border px-2 py-1 text-[10.5px] opacity-85"
                    style={{ background: item.card, borderColor: item.id === "dark" ? "#232734" : "#DFDCD2" }}
                  >
                    {item.sub}
                  </div>
                </button>
              );
            })}
          </div>

          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[11.5px] font-bold text-[var(--mut)]">
              <Eye size={13} /> Eye Comfort Level
            </div>
            <Seg
              value={comfort}
              onChange={(v) => setComfort(v as ComfortLevel)}
              options={[
                { value: "standard", label: "Standard" },
                { value: "soft", label: "Soft (Low Fatigue)" },
                { value: "high", label: "High Contrast" },
              ]}
            />
          </div>
        </div>
      )}

      {section(
        "Accent Color",
        "Curated Stitch accents or any custom hex — button ink and borders auto-adjust.",
        <div className="flex flex-col gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {STITCH_ACCENTS.map((sw) => {
              const active = (s.accent || "").toLowerCase() === sw.hex.toLowerCase();
              return (
                <button
                  key={sw.hex}
                  type="button"
                  onClick={() => patch({ accent: sw.hex, tokens: {} })}
                  className={cn(
                    "flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-bold cursor-pointer transition-colors",
                    active
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text)]"
                      : "border-[var(--line)] bg-[var(--bg)] text-[var(--mut)] hover:text-[var(--text)]"
                  )}
                >
                  <span className="h-3.5 w-3.5 rounded-full shrink-0" style={{ background: sw.hex }} />
                  <span>{sw.name}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2">
            <span className="flex items-center gap-1.5 text-xs font-bold">
              <Sparkles size={13} style={{ color: palette.accent }} /> Custom Accent Hex
            </span>
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label="Custom accent color picker"
                value={s.accent || "#FF4D3D"}
                onChange={(e) => patch({ accent: e.target.value, tokens: {} })}
                className="h-7 w-9 cursor-pointer rounded border border-[var(--line)] bg-transparent p-0.5"
              />
              <span className="font-mono text-xs text-[var(--mut)]">{palette.accent}</span>
            </div>
          </div>
        </div>
      )}

      {section(
        "Typography, Density & Motion",
        "Keep UI dense for focus or spacious for relaxed reading.",
        <div className="flex flex-col gap-3 pt-1">
          <div className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2">
            <span className="text-xs font-bold">Font Stack</span>
            <Seg
              size="sm"
              value={s.fontPair === "system" ? "system" : "inter"}
              onChange={(v) => patch({ fontPair: v as FontPair })}
              options={[
                { value: "inter", label: FONT_PAIRS.inter.label.split(" ")[0] },
                { value: "system", label: "System Native" },
              ]}
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2">
            <div>
              <div className="text-xs font-bold">Compact Density</div>
              <div className="text-[11px] text-[var(--mut)]">Tighter spacing for task lists and tables</div>
            </div>
            <Toggle checked={!!s.compactDensity} onChange={(v) => patch({ compactDensity: v })} />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2">
            <div>
              <div className="text-xs font-bold">Reduce Motion</div>
              <div className="text-[11px] text-[var(--mut)]">Minimize animations across route switches</div>
            </div>
            <Toggle checked={!!s.reduceMotion} onChange={(v) => patch({ reduceMotion: v })} />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2">
            <span className="text-xs font-bold">UI Scale ({s.uiZoom || 100}%)</span>
            <input
              type="range"
              min={90}
              max={130}
              step={5}
              value={s.uiZoom || 100}
              onChange={(e) => patch({ uiZoom: Number(e.target.value) })}
              className="w-32 accent-[var(--accent)]"
            />
          </div>

          <div className="flex justify-end pt-1">
            <Btn size="sm" variant="ghost" onClick={resetDefaults}>
              <RotateCcw size={12} /> Reset Appearance
            </Btn>
          </div>
        </div>,
        true
      )}
    </>
  );
}
