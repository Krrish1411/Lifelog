import { useMemo } from "react";
import { Check, Layers, LayoutGrid, Minus, RotateCcw, ShieldCheck, Zap } from "lucide-react";
import { DEFAULT_SETTINGS, FONT_PAIRS, type FontPair, type SofthourTheme, type UiEngine } from "../../types";
import { useApp } from "../../store";
import { contrastRatio } from "../../utils/autoContrast";
import { resolveUiEngine } from "../../utils/useApplyTheme";
import { runViewTransition } from "../../utils/viewTransition";
import { Toggle, cn } from "../../components/ui";
import { ActionButton, PillTabs } from "../../ui/primitives";
import type { PatchSettingsFn, RenderSectionFn } from "./shared";

const UI_ENGINES: {
  id: UiEngine;
  label: string;
  tag: string;
  desc: string;
  icon: typeof LayoutGrid;
}[] = [
  {
    id: "bento",
    label: "Kinetic Bento",
    tag: "01 · Default",
    desc: "Collapsible rail + Contextual Sidebar Takeover + 22px Spotlight cards",
    icon: LayoutGrid,
  },
  {
    id: "glass",
    label: "Aura Spatial · Liquid Glass",
    tag: "02 · Spatial",
    desc: "Centered Focus Orb + frosted window chrome + magnifying dock",
    icon: Layers,
  },
  {
    id: "swiss",
    label: "Mono Swiss",
    tag: "03 · Editorial",
    desc: "Daily Dispatch masthead + numbered ledger + Chronograph dossier",
    icon: Minus,
  },
  {
    id: "neopop",
    label: "Pulse Neo-Pop",
    tag: "04 · Neo-Brutalist",
    desc: "Syne bold display + 2px crisp ink borders + tactile neo-shadows",
    icon: Zap,
  },
];

interface AtmosphericPreset {
  id: SofthourTheme;
  label: string;
  sub: string;
  bg: string;
  panel: string;
  line: string;
  fg: string;
  mut: string;
  accent: string;
  onAccent: string;
  ok: string;
  light: boolean;
  rings: [string, string, string];
}

const ATMOSPHERIC_PRESETS: AtmosphericPreset[] = [
  {
    id: "midnight",
    label: "Midnight",
    sub: "Deep obsidian sky",
    bg: "#0a0b0e",
    panel: "#14161b",
    line: "#272b35",
    fg: "#f2f3f7",
    mut: "#a9adba",
    accent: "#8aa6ff",
    onAccent: "#0a0c14",
    ok: "#7be0b8",
    light: false,
    rings: ["#ff8a8a", "#8aa6ff", "#7be0b8"],
  },
  {
    id: "plum",
    label: "Plum",
    sub: "Dusk violet",
    bg: "#150c1e",
    panel: "#22152f",
    line: "#38244b",
    fg: "#f6edff",
    mut: "#d1bee3",
    accent: "#c99bff",
    onAccent: "#1b0f27",
    ok: "#8fe3b4",
    light: false,
    rings: ["#ff8fb8", "#b896ff", "#7fd6ff"],
  },
  {
    id: "mocha",
    label: "Mocha",
    sub: "Warm parchment",
    bg: "#f3ebe0",
    panel: "#fbf6ef",
    line: "#d8c7b5",
    fg: "#2c1e16",
    mut: "#543e31",
    accent: "#7a4f2f",
    onAccent: "#fff8f0",
    ok: "#2e5d2b",
    light: true,
    rings: ["#b5653d", "#7c5e99", "#a67f3a"],
  },
  {
    id: "sage",
    label: "Sage",
    sub: "Botanical daylight",
    bg: "#e9eee4",
    panel: "#f7faf3",
    line: "#c4d1bf",
    fg: "#1c2920",
    mut: "#384c3d",
    accent: "#3d6644",
    onAccent: "#f6fbf2",
    ok: "#2c5e35",
    light: true,
    rings: ["#4c7d52", "#536f91", "#997436"],
  },
  {
    id: "blush",
    label: "Blush",
    sub: "Soft rose paper",
    bg: "#f9ebea",
    panel: "#fff7f6",
    line: "#e2c3ca",
    fg: "#381c24",
    mut: "#593541",
    accent: "#9e3353",
    onAccent: "#fff5f7",
    ok: "#2c633f",
    light: true,
    rings: ["#b8516d", "#7b5aa6", "#a66c35"],
  },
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

export function AppearanceTab({
  section,
  patch,
}: {
  section: RenderSectionFn;
  patch: PatchSettingsFn;
}) {
  const { state, toast } = useApp();
  const s = state.settings;
  const activePresetId: SofthourTheme =
    s.softhourTheme && ATMOSPHERIC_PRESETS.some((p) => p.id === s.softhourTheme)
      ? s.softhourTheme
      : s.themeMode === "light"
      ? "mocha"
      : "midnight";
  const activePreset =
    ATMOSPHERIC_PRESETS.find((p) => p.id === activePresetId) ?? ATMOSPHERIC_PRESETS[0];
  const activeScene = s.ambientScene ?? "auto";

  const contrastStats = useMemo(() => {
    const textRatio = Math.round(Math.min(
      contrastRatio(activePreset.fg, activePreset.bg),
      contrastRatio(activePreset.fg, activePreset.panel)
    ) * 10) / 10;
    const mutedRatio = Math.round(Math.min(
      contrastRatio(activePreset.mut, activePreset.bg),
      contrastRatio(activePreset.mut, activePreset.panel)
    ) * 10) / 10;
    const buttonRatio = Math.round(contrastRatio(activePreset.onAccent, activePreset.accent) * 10) / 10;
    const grade = textRatio >= 7 && mutedRatio >= 4.5 ? "AAA" : "AA";
    return { textRatio, mutedRatio, buttonRatio, grade };
  }, [activePreset]);

  const activeEngine = resolveUiEngine(s.uiEngine);

  const resetDefaults = () => {
    runViewTransition(() => {
      patch({
        uiMode: "softhour",
        uiEngine: "bento",
        softhourTheme: "midnight",
        ambientScene: "auto",
        themeMode: "dark",
        accent: DEFAULT_SETTINGS.accent,
        eyeComfort: "standard",
        highContrast: false,
        compactDensity: false,
        fontPair: "inter",
        uiZoom: 100,
        reduceMotion: false,
        tokens: {},
      });
    }, s.reduceMotion);
    toast("Appearance reset to Midnight defaults", "ok");
  };

  return (
    <>
      {section(
        "UI Engine Architecture",
        "Switch live between Kinetic Bento, Aura Spatial, Mono Swiss, and Pulse Neo-Pop without losing any state.",
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          {UI_ENGINES.map((eng) => {
            const Icon = eng.icon;
            const active = activeEngine === eng.id;
            return (
              <button
                key={eng.id}
                type="button"
                aria-pressed={active}
                data-testid={`ui-engine-${eng.id}`}
                onClick={() =>
                  runViewTransition(() => patch({ uiEngine: eng.id }), s.reduceMotion)
                }
                className={cn(
                  "flex flex-col gap-2 rounded-[12px] border p-3.5 text-left transition-colors cursor-pointer",
                  active
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]"
                    : "border-[var(--line)] bg-[var(--bg)] hover:border-[var(--accent)]"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[var(--text)]">
                    <Icon size={14} className="text-[var(--accent)] shrink-0" />
                    {eng.label}
                  </span>
                  <span
                    className={cn(
                      "rounded-[6px] border px-1.5 py-0.5 font-mono text-[10px] font-semibold",
                      active
                        ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                        : "border-[var(--line)] bg-[var(--panel2)] text-[var(--mut)]"
                    )}
                  >
                    {eng.tag}
                  </span>
                </div>
                <p className="text-[11.5px] leading-snug text-[var(--mut)]">{eng.desc}</p>
              </button>
            );
          })}
        </div>,
        true,
        undefined,
        false,
        UI_ENGINES.find((e) => e.id === activeEngine)?.label
      )}

      {section(
        "Atmospheric Theme & Living World",
        "Five WCAG AAA calibrated palettes paired with an optional pure-CSS ambient sky behind Today Room.",
        <div className="flex flex-col gap-4 pt-1">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {ATMOSPHERIC_PRESETS.map((sw) => {
              const active = activePresetId === sw.id;
              return (
                <button
                  key={sw.id}
                  type="button"
                  onClick={() =>
                    runViewTransition(
                      () =>
                        patch({
                          softhourTheme: sw.id,
                          themeMode: sw.light ? "light" : "dark",
                          tokens: {},
                        }),
                      s.reduceMotion
                    )
                  }
                  data-testid={`theme-preset-${sw.id}`}
                  className={cn(
                    "flex flex-col gap-2.5 rounded-[12px] border p-3 text-left cursor-pointer transition-transform active:scale-[0.98]",
                    active ? "ring-2 ring-[var(--accent)]" : "opacity-90 hover:opacity-100"
                  )}
                  style={{
                    background: sw.bg,
                    color: sw.fg,
                    borderColor: active ? sw.accent : sw.line,
                  }}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[12.5px] font-bold">{sw.label}</span>
                    <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: sw.accent }} />
                  </div>
                  <span className="text-[10.5px] opacity-80 leading-tight">{sw.sub}</span>
                  <div className="flex items-center gap-1 pt-0.5">
                    {sw.rings.map((rc, i) => (
                      <span key={i} className="h-2 w-2 rounded-full" style={{ background: rc }} />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5">
            <div>
              <div className="text-xs font-bold text-[var(--text)]">Living World Ambient Scene</div>
              <div className="text-[11px] text-[var(--mut)]">
                Pure-CSS aurora, lanterns, meadow, or campfire behind Today Room
              </div>
            </div>
            <select
              value={activeScene}
              onChange={(e) => patch({ ambientScene: e.target.value as typeof activeScene })}
              className="inp text-xs font-semibold min-h-[38px]"
              aria-label="Living World Ambient Scene"
            >
              {SCENE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>,
        true
      )}

      {section(
        "WCAG AAA Contrast Verification",
        "Real-time legibility telemetry for the active atmospheric palette.",
        <div
          className="rounded-[12px] border p-4 flex flex-col gap-3"
          style={{ background: activePreset.bg, borderColor: activePreset.line, color: activePreset.fg }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className="inline-flex items-center gap-1.5 rounded-[8px] border px-2 py-0.5 text-[11px] font-bold"
                style={{
                  borderColor: activePreset.ok,
                  color: activePreset.ok,
                  background: activePreset.panel,
                }}
              >
                <ShieldCheck size={12} />
                {activePreset.label}: {contrastStats.grade} {contrastStats.textRatio}:1
              </span>
              <span className="text-[11px] font-mono tabular-nums" style={{ color: activePreset.mut }}>
                Muted {contrastStats.mutedRatio}:1 · Button {contrastStats.buttonRatio}:1
              </span>
            </div>
            <span
              className="rounded-[8px] px-2.5 py-1 text-[11px] font-bold font-mono tabular-nums"
              style={{ background: activePreset.accent, color: activePreset.onAccent }}
            >
              24:59 Focus
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div
              className="flex items-center justify-between rounded-[10px] border px-3 py-2"
              style={{ background: activePreset.panel, borderColor: activePreset.line }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-3.5 w-3.5 rounded-full border-2 shrink-0"
                  style={{ borderColor: activePreset.accent }}
                />
                <span className="text-[12.5px] font-semibold truncate">Ship v2.0 Clean-Slate UI</span>
              </div>
              <span className="text-[10.5px] font-mono tabular-nums" style={{ color: activePreset.mut }}>
                30m
              </span>
            </div>
            <div
              className="flex items-center justify-between rounded-[10px] border px-3 py-2"
              style={{ background: activePreset.panel, borderColor: activePreset.line }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: activePreset.ok }} />
                <span className="text-[12.5px] font-semibold truncate">Morning Run · 14d streak</span>
              </div>
              <Check size={13} style={{ color: activePreset.ok }} />
            </div>
          </div>
        </div>,
        true,
        undefined,
        false,
        `${contrastStats.grade} ${contrastStats.textRatio}:1`
      )}

      {section(
        "Typography, Density, Scale & Motion",
        "Keep UI dense for focus or spacious for relaxed reading.",
        <div className="flex flex-col gap-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5">
            <div>
              <div className="text-xs font-bold text-[var(--text)]">Font Stack</div>
              <div className="text-[11px] text-[var(--mut)]">
                Self-hosted Inter, Space Grotesk, Plus Jakarta Sans, Instrument Serif, Syne &amp; JetBrains Mono
              </div>
            </div>
            <PillTabs
              ariaLabel="Font Stack"
              value={s.fontPair === "system" ? "system" : "inter"}
              onChange={(v) => patch({ fontPair: v as FontPair })}
              tabs={[
                { id: "inter", label: FONT_PAIRS.inter.label.split(" ")[0] },
                { id: "system", label: "System Native" },
              ]}
            />
          </div>

          <div className="flex items-center justify-between rounded-[12px] border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5">
            <div>
              <div className="text-xs font-bold text-[var(--text)]">Compact Density</div>
              <div className="text-[11px] text-[var(--mut)]">Tighter spacing for task lists and tables</div>
            </div>
            <Toggle checked={!!s.compactDensity} onChange={(v) => patch({ compactDensity: v })} />
          </div>

          <div className="flex items-center justify-between rounded-[12px] border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5">
            <div>
              <div className="text-xs font-bold text-[var(--text)]">Reduce Motion</div>
              <div className="text-[11px] text-[var(--mut)]">Pause ambient sky movement and route transitions</div>
            </div>
            <Toggle checked={!!s.reduceMotion} onChange={(v) => patch({ reduceMotion: v })} />
          </div>

          <div className="flex items-center justify-between rounded-[12px] border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5">
            <label htmlFor="ui-scale-slider" className="text-xs font-bold text-[var(--text)]">
              UI Scale ({s.uiZoom || 100}%)
            </label>
            <input
              id="ui-scale-slider"
              type="range"
              min={90}
              max={140}
              step={5}
              value={s.uiZoom || 100}
              onChange={(e) => patch({ uiZoom: Number(e.target.value) })}
              className="w-36 accent-[var(--accent)]"
            />
          </div>

          <div className="flex justify-end pt-1">
            <ActionButton size="sm" variant="ghost" onClick={resetDefaults}>
              <RotateCcw size={13} />
              <span>Reset Appearance</span>
            </ActionButton>
          </div>
        </div>,
        true
      )}
    </>
  );
}
