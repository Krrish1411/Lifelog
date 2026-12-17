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
      uiMode: DEFAULT_SETTINGS.uiMode,
      softhourTheme: DEFAULT_SETTINGS.softhourTheme,
      ambientScene: DEFAULT_SETTINGS.ambientScene,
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
    toast("Appearance reset to defaults", "ok");
  };

  const uiMode = s.uiMode === "classic" ? "classic" : "softhour";
  const activeSofthour = s.softhourTheme ?? "midnight";
  const activeScene = s.ambientScene ?? "auto";

  const SOFTHOUR_SWATCHES = [
    { id: "mocha" as const, label: "Mocha", sub: "Warm parchment", bg: "#f3ebe0", fg: "#2c1e16", accent: "#7a4f2f", light: true, rings: ["#b5653d", "#7c5e99", "#a67f3a"] },
    { id: "sage" as const, label: "Sage", sub: "Botanical light", bg: "#e9eee4", fg: "#1c2920", accent: "#355c3c", light: true, rings: ["#4c7d52", "#536f91", "#997436"] },
    { id: "blush" as const, label: "Blush", sub: "Soft rose light", bg: "#f9ebea", fg: "#381c24", accent: "#8f2d4b", light: true, rings: ["#b8516d", "#7b5aa6", "#a66c35"] },
    { id: "midnight" as const, label: "Midnight", sub: "Deep obsidian", bg: "#0a0b0e", fg: "#f2f3f7", accent: "#8aa6ff", light: false, rings: ["#ff8a8a", "#8aa6ff", "#7be0b8"] },
    { id: "plum" as const, label: "Plum", sub: "Dusk violet", bg: "#150c1e", fg: "#f6edff", accent: "#c99bff", light: false, rings: ["#ff8fb8", "#b896ff", "#7fd6ff"] },
  ];

  const SCENE_OPTIONS = [
    { value: "auto", label: "Auto by Theme" },
    { value: "aurora", label: "Aurora & Stars" },
    { value: "fireflies", label: "Fireflies & Petals" },
    { value: "lanterns", label: "Floating Lanterns" },
    { value: "meadow", label: "Botanical Meadow" },
    { value: "campfire", label: "Warm Campfire" },
    { value: "off", label: "Static (Off)" },
  ] as const;

  return (
    <>
      {section(
        "Interface Style (Instant 1-Click Switch)",
        "Switch cleanly between Softhour Studio (calm ambient Today Room & 5 AAA themes) and Classic Obsidian Matte.",
        <div className="flex flex-col gap-3 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => patch({ uiMode: "softhour" })}
              data-testid="settings-uimode-softhour"
              className={cn(
                "flex flex-col gap-1.5 rounded-xl border p-3.5 text-left transition-colors cursor-pointer",
                uiMode === "softhour"
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]"
                  : "border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--panel2)]"
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold text-[var(--text)]">Softhour Studio</span>
                {uiMode === "softhour" && (
                  <span className="rounded px-1.5 py-0.5 text-[10px] font-bold bg-[var(--accent)] text-[var(--on-accent)]">
                    Active
                  </span>
                )}
              </div>
              <p className="text-[11.5px] text-[var(--mut)]">
                Living ambient scenes, Body/Mind/Life rings, liquid habit tiles &amp; 10-min Sunday Reset.
              </p>
            </button>

            <button
              type="button"
              onClick={() => patch({ uiMode: "classic" })}
              data-testid="settings-uimode-classic"
              className={cn(
                "flex flex-col gap-1.5 rounded-xl border p-3.5 text-left transition-colors cursor-pointer",
                uiMode === "classic"
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]"
                  : "border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--panel2)]"
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold text-[var(--text)]">Classic LifeLog</span>
                {uiMode === "classic" && (
                  <span className="rounded px-1.5 py-0.5 text-[10px] font-bold bg-[var(--accent)] text-[var(--on-accent)]">
                    Active
                  </span>
                )}
              </div>
              <p className="text-[11.5px] text-[var(--mut)]">
                Original Obsidian Matte &amp; Warm Alabaster solid dashboard with dense KPI cards.
              </p>
            </button>
          </div>

          {uiMode === "softhour" && (
            <div className="flex flex-col gap-3 pt-1">
              <div>
                <div className="mb-2 text-[11.5px] font-bold text-[var(--mut)]">
                  Softhour Themes (WCAG AAA 7:1 Contrast)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {SOFTHOUR_SWATCHES.map((sw) => {
                    const active = activeSofthour === sw.id;
                    return (
                      <button
                        key={sw.id}
                        type="button"
                        onClick={() =>
                          patch({
                            softhourTheme: sw.id,
                            themeMode: sw.light ? "light" : "dark",
                          })
                        }
                        className={cn(
                          "flex flex-col gap-2 rounded-xl border p-2.5 text-left cursor-pointer transition-transform",
                          active ? "ring-2 ring-[var(--accent)] scale-[1.01]" : "opacity-90 hover:opacity-100"
                        )}
                        style={{
                          background: sw.bg,
                          color: sw.fg,
                          borderColor: active ? sw.accent : "var(--line)",
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[12px] font-bold">{sw.label}</span>
                          <span className="h-2.5 w-2.5 rounded-full" style={{ background: sw.accent }} />
                        </div>
                        <div className="flex items-center gap-1">
                          {sw.rings.map((rc, i) => (
                            <span key={i} className="h-2 w-2 rounded-full" style={{ background: rc }} />
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5">
                <div>
                  <div className="text-xs font-bold">Living World Ambient Scene</div>
                  <div className="text-[11px] text-[var(--mut)]">
                    Pure-CSS sky, lanterns, meadow, or campfire behind Today Room
                  </div>
                </div>
                <select
                  value={activeScene}
                  onChange={(e) => patch({ ambientScene: e.target.value as typeof activeScene })}
                  className="inp text-xs font-semibold min-h-[36px]"
                  aria-label="Living World Ambient Scene"
                >
                  {SCENE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>
      )}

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
                  <span className="text-[12.5px] font-semibold truncate">Ship v1.2 Launch Notice</span>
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
