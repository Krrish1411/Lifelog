import { Check, Compass, Layers, LayoutDashboard, Palette, RotateCcw, SlidersHorizontal, Smartphone, Sparkles, Upload } from "lucide-react";
import type { LayoutMode, MobileLayoutMode, ThemeMode, TokenKey } from "../../types";
import { DEFAULT_SETTINGS, FONT_PAIRS } from "../../types";
import { useApp } from "../../store";
import { contrast, ensureContrast, normalizeHex } from "../../utils/core";
import { CUSTOM_FONT_FAMILY, readFileAsDataUrl, saveCustomFont } from "../../utils/fonts";
import { DARK_THEMES, LIGHT_THEMES, applyThemePatch, getUniversalResetPatch, toggleThemeModePatch, type DesignerTheme } from "../../utils/themes";
import { isNativeMobile, triggerHaptic } from "../../utils/native";
import { Btn, ColorPicker, Labeled, Seg, Toggle, cn } from "../../components/ui";
import type { PatchSettingsFn, RenderSectionFn } from "./shared";

const ACCENT_PRESETS = [
  { name: "Crimson Red", hex: "#dc2626" },
  { name: "Emerald", hex: "#10b981" },
  { name: "Amber", hex: "#f59e0b" },
  { name: "Indigo", hex: "#6366f1" },
  { name: "Violet", hex: "#8b5cf6" },
  { name: "Rose", hex: "#f43f5e" },
  { name: "Sky", hex: "#0ea5e9" },
  { name: "Cyan", hex: "#06b6d4" },
];

const TOKEN_ROWS: { key: TokenKey; label: string; desc: string }[] = [
  { key: "text", label: "Heading & body text", desc: "All primary text" },
  { key: "mut", label: "Secondary text", desc: "Labels, hints, timestamps" },
  { key: "panel", label: "Card background", desc: "Panels and cards" },
  { key: "panel2", label: "Raised background", desc: "Inputs, chips, hover fills" },
  { key: "line", label: "Borders & lines", desc: "Dividers everywhere" },
  { key: "ok", label: "Success green", desc: "Done states, streaks" },
  { key: "warn", label: "Warning amber", desc: "Pauses, snoozes" },
  { key: "danger", label: "Danger red", desc: "Deletes, overdue, now-line" },
];

export function AppearanceTab({
  section,
  patch,
}: {
  section: RenderSectionFn;
  patch: PatchSettingsFn;
}) {
  const { state, set, toast, confirm } = useApp();
  const s = state.settings;

  const setToken = (k: TokenKey, hex: string | null) => {
    set((st) => {
      const tokens = { ...st.settings.tokens };
      if (hex === null) delete tokens[k];
      else tokens[k] = hex;
      return { ...st, settings: { ...st.settings, tokens } };
    });
  };

  const dark = s.themeMode === "dark";
  const bgNow = normalizeHex(dark ? s.bgDark : s.bgLight) ?? (dark ? "#000000" : "#ffffff");
  const tokenDefault = (k: TokenKey): string => {
    if (k === "text") return dark ? "#f3f4f6" : "#182019";
    if (k === "mut") return dark ? "#9ca3af" : "#5c6a60";
    if (k === "panel") return dark ? "#080808" : "#ffffff";
    if (k === "panel2") return dark ? "#121212" : "#f7faf7";
    if (k === "line") return dark ? "#1f1f1f" : "#d7ded8";
    if (k === "ok") return dark ? "#6fbf8e" : "#3e8f60";
    if (k === "warn") return dark ? "#e0b457" : "#a67c1f";
    return dark ? "#d66853" : "#b23c28";
  };
  const accentRatio = contrast(ensureContrast(normalizeHex(s.accent) ?? s.accent, bgNow, 4.5), bgNow).toFixed(1);

  const applyDesignerTheme = (th: DesignerTheme) => {
    patch(applyThemePatch(th));
    triggerHaptic("medium");
    if (th.isPro) {
      toast(`Applied “${th.name}” (Pro Theme · Free Beta Preview)`, "ok");
    } else {
      toast(`Applied “${th.name}” (Core Free Theme)`, "ok");
    }
  };

  const handleModeChange = (newMode: ThemeMode) => {
    if (newMode === s.themeMode) return;
    patch(toggleThemeModePatch(s));
    triggerHaptic("light");
    toast(`Switched to ${newMode} mode`, "ok");
  };

  const handleUniversalReset = async () => {
    const ok = await confirm({
      title: "Reset All Themes & Visuals to 0?",
      body: "This will reset all theme palettes, custom hex colors, backgrounds, fonts, zoom scale, and accessibility options back to factory defaults.",
      confirmLabel: "Reset to 0",
      danger: true,
    });
    if (!ok) return;
    patch(getUniversalResetPatch());
    triggerHaptic("medium");
    toast("All theme and visual customizations reset to 0", "ok");
  };

  return (
    <>
      <div className="card engine-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-[var(--line)] bg-[var(--panel)] lg:col-span-2 shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-display text-[14px] font-bold text-[var(--text)]">
            <div className="w-6 h-6 rounded-lg bg-[var(--accent)] text-[var(--on-accent)] flex items-center justify-center shrink-0 shadow-xs">
              <Sparkles size={13} />
            </div>
            <span>Pro Themes · Free Beta Preview</span>
            <span className="px-2 py-0.5 rounded-full text-[9px] font-black tracking-wider uppercase bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/20">
              Unlocked
            </span>
          </div>
          <p className="text-[11.5px] font-medium text-[var(--mut)] leading-relaxed">
            Designer boutique themes (OLED Pure Black, Tokyo Night/Day, Catppuccin, Nord, Dracula) and custom font uploads are completely unlocked during our public beta. 6 core themes (LifeLog Crimson, Warm Sepia, and Sage in both Dark &amp; Light) are permanently free forever.
          </p>
        </div>
      </div>

      <div className="card engine-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-[var(--line)] bg-[var(--bg)] lg:col-span-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 font-display text-[14.5px] font-bold text-[var(--text)]">
            <RotateCcw size={15} className="text-[var(--accent)]" />
            <span>Universal Theme Reset</span>
          </div>
          <p className="text-[11.5px] font-semibold text-[var(--mut)]">
            Revert all custom tokens, accents, wallpapers, fonts, and zoom scale back to factory 0.
          </p>
        </div>
        <Btn
          size="sm"
          variant="outline"
          onClick={handleUniversalReset}
          className="shrink-0 gap-1.5 border-[var(--line)] text-xs font-bold hover:border-[var(--danger)] hover:text-[var(--danger)] cursor-pointer"
        >
          <RotateCcw size={13} /> Reset Everything to 0
        </Btn>
      </div>

      {section(
        "Dark Mode Themes",
        "Curated rich night palettes. Pro themes are unlocked during beta preview; core LifeLog themes are permanently free.",
        (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {DARK_THEMES.map((th) => {
              const isCurrent = s.themeMode === "dark" && s.designerTheme === th.id;
              return (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => applyDesignerTheme(th)}
                  className={cn(
                    "flex flex-col gap-2 rounded-2xl border p-3 text-left transition-all cursor-pointer relative",
                    isCurrent
                      ? "ring-2 ring-[var(--accent)] border-transparent bg-[var(--accent-soft)] shadow-sm"
                      : "border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--panel2)]"
                  )}
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="h-8 w-8 rounded-xl shrink-0 flex items-center justify-center shadow-xs border border-white/10"
                        style={{ background: th.previewBg }}
                      >
                        <span className="h-4 w-4 rounded-full shadow-xs" style={{ background: th.previewAccent }} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-[13px] font-bold tracking-tight truncate text-[var(--text)]">
                          {th.name}
                        </div>
                        <div className="text-[10px] font-bold text-[var(--accent)] truncate">
                          {th.tag}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {th.isPro ? (
                        <span className="px-1.5 py-0.5 rounded text-[8.5px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-500 border border-amber-500/30">
                          PRO
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded text-[8.5px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-500 border border-emerald-500/25">
                          FREE
                        </span>
                      )}
                      {isCurrent && (
                        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)] text-[9px] font-bold shrink-0">
                          <Check size={10} />
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-[11px] font-medium leading-relaxed text-[var(--mut)] line-clamp-2">
                    {th.desc}
                  </div>
                </button>
              );
            })}
          </div>
        ),
        true,
        undefined,
        false,
        s.themeMode === "dark" ? DARK_THEMES.find((t) => t.id === s.designerTheme)?.name : undefined
      )}

      {section(
        "Light Mode Themes",
        "Clean daylight palettes. Pro themes are unlocked during beta preview; core LifeLog themes are permanently free.",
        (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {LIGHT_THEMES.map((th) => {
              const isCurrent = s.themeMode === "light" && s.designerTheme === th.id;
              return (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => applyDesignerTheme(th)}
                  className={cn(
                    "flex flex-col gap-2 rounded-2xl border p-3 text-left transition-all cursor-pointer relative",
                    isCurrent
                      ? "ring-2 ring-[var(--accent)] border-transparent bg-[var(--accent-soft)] shadow-sm"
                      : "border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--panel2)]"
                  )}
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="h-8 w-8 rounded-xl shrink-0 flex items-center justify-center shadow-xs border border-black/10"
                        style={{ background: th.previewBg }}
                      >
                        <span className="h-4 w-4 rounded-full shadow-xs" style={{ background: th.previewAccent }} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-[13px] font-bold tracking-tight truncate text-[var(--text)]">
                          {th.name}
                        </div>
                        <div className="text-[10px] font-bold text-[var(--accent)] truncate">
                          {th.tag}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {th.isPro ? (
                        <span className="px-1.5 py-0.5 rounded text-[8.5px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-500 border border-amber-500/30">
                          PRO
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded text-[8.5px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-500 border border-emerald-500/25">
                          FREE
                        </span>
                      )}
                      {isCurrent && (
                        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)] text-[9px] font-bold shrink-0">
                          <Check size={10} />
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-[11px] font-medium leading-relaxed text-[var(--mut)] line-clamp-2">
                    {th.desc}
                  </div>
                </button>
              );
            })}
          </div>
        ),
        true,
        undefined,
        false,
        s.themeMode === "light" ? LIGHT_THEMES.find((t) => t.id === s.designerTheme)?.name : undefined
      )}

      {section(
        "Theme Mode & Accent Color",
        "Every generated colour is WCAG-checked against the background. (Pro Feature · Free in Beta)",
        (
          <div className="flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <Seg
                options={[
                  { value: "dark", label: "Dark" },
                  { value: "light", label: "Light" },
                ]}
                value={s.themeMode}
                onChange={(v: ThemeMode) => handleModeChange(v)}
              />
              <span
                className="chip text-[10px]"
                style={{ color: parseFloat(accentRatio) >= 4.5 ? "var(--ok)" : "var(--warn)" }}
              >
                <Palette size={10} /> accent contrast {accentRatio}:1
              </span>
            </div>

            <div>
              <div className="mb-2 text-xs font-bold text-[var(--mut)] uppercase tracking-wider">
                Accent Palette Presets
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ACCENT_PRESETS.map((p) => {
                  const active = (s.accent ?? "").toLowerCase() === p.hex.toLowerCase();
                  return (
                    <button
                      key={p.hex}
                      type="button"
                      onClick={() => {
                        patch({ accent: p.hex });
                        triggerHaptic("light");
                        toast(`Accent changed to ${p.name}`, "ok");
                      }}
                      className={cn(
                        "flex items-center gap-2 rounded-xl border p-2.5 text-xs font-bold transition-all cursor-pointer",
                        active
                          ? "ring-2 ring-[var(--accent)] border-transparent bg-[var(--accent-soft)] text-[var(--accent)]"
                          : "border-[var(--line)] bg-[var(--bg)] text-[var(--text)] hover:bg-[var(--panel2)]"
                      )}
                    >
                      <span className="h-4 w-4 rounded-full shrink-0 shadow-xs" style={{ background: p.hex }} />
                      <span className="truncate">{p.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <Labeled label="Custom Accent Hex" hint="Pro Beta · custom hex">
              <div className="flex items-center gap-2">
                <ColorPicker value={s.accent} onChange={(hex) => patch({ accent: hex })} />
                {s.accent.toLowerCase() !== DEFAULT_SETTINGS.accent.toLowerCase() && (
                  <Btn
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      patch({ accent: DEFAULT_SETTINGS.accent });
                      toast("Accent reset to default", "ok");
                    }}
                    title="Reset accent to default"
                  >
                    <RotateCcw size={12} /> Reset
                  </Btn>
                )}
              </div>
            </Labeled>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Labeled label="Background — dark mode" hint="Pro Beta">
                <div className="flex items-center gap-2">
                  <ColorPicker value={s.bgDark} onChange={(hex) => patch({ bgDark: hex })} />
                  {s.bgDark.toLowerCase() !== DEFAULT_SETTINGS.bgDark.toLowerCase() && (
                    <Btn
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        patch({ bgDark: DEFAULT_SETTINGS.bgDark });
                        toast("Dark background reset", "ok");
                      }}
                      title="Reset dark background to default"
                    >
                      <RotateCcw size={12} /> Reset
                    </Btn>
                  )}
                </div>
              </Labeled>
              <Labeled label="Background — light mode" hint="Pro Beta">
                <div className="flex items-center gap-2">
                  <ColorPicker value={s.bgLight} onChange={(hex) => patch({ bgLight: hex })} />
                  {s.bgLight.toLowerCase() !== DEFAULT_SETTINGS.bgLight.toLowerCase() && (
                    <Btn
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        patch({ bgLight: DEFAULT_SETTINGS.bgLight });
                        toast("Light background reset", "ok");
                      }}
                      title="Reset light background to default"
                    >
                      <RotateCcw size={12} /> Reset
                    </Btn>
                  )}
                </div>
              </Labeled>
            </div>
          </div>
        ),
        false,
        undefined,
        true
      )}

      {section(
        "Custom Theme Tokens",
        "Override any token. Contrast guards keep text readable; “Auto” returns to default. (Pro Feature · Free in Beta)",
        (
          <div className="flex flex-col gap-2">
            {TOKEN_ROWS.map((r) => {
              const overridden = !!s.tokens[r.key];
              return (
                <div
                  key={r.key}
                  className="flex flex-wrap items-center gap-2.5 rounded-xl border px-3 py-2"
                  style={{ borderColor: "var(--line)", background: "var(--bg)" }}
                >
                  <span
                    className="h-6 w-6 shrink-0 rounded-lg border"
                    style={{
                      background: s.tokens[r.key] ?? tokenDefault(r.key),
                      borderColor: "var(--line)",
                    }}
                  />
                  <div className="w-[168px] shrink-0">
                    <div className="text-[12.5px] font-bold">{r.label}</div>
                    <div className="text-[10px] font-semibold" style={{ color: "var(--mut)" }}>
                      {r.desc}
                    </div>
                  </div>
                  <ColorPicker
                    value={s.tokens[r.key] ?? tokenDefault(r.key)}
                    onChange={(hex) => setToken(r.key, hex)}
                  />
                  {overridden && (
                    <Btn size="sm" variant="ghost" onClick={() => setToken(r.key, null)} title="Back to auto">
                      <RotateCcw size={11} /> Auto
                    </Btn>
                  )}
                </div>
              );
            })}
            <Btn
              size="sm"
              variant="ghost"
              className="self-start"
              onClick={() => {
                patch({
                  tokens: {},
                  accent: DEFAULT_SETTINGS.accent,
                  bgDark: DEFAULT_SETTINGS.bgDark,
                  bgLight: DEFAULT_SETTINGS.bgLight,
                });
                toast("All colours reset to auto", "ok");
              }}
            >
              <RotateCcw size={12} /> Reset all colours
            </Btn>
          </div>
        ),
        false,
        undefined,
        true
      )}

      {section(
        "Mobile Interface Engine (Phones & Small Screens)",
        "Choose your navigation and shell style on mobile devices. Classic Native is the default engine for maximum battery life and fluid ergonomics.",
        (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              {
                id: "classic",
                name: "Classic Native",
                tag: "Low CPU/GPU · Battery-Optimized",
                desc: "Edge-to-edge grounded bottom dock with elevated action button and native header. High performance & low resource usage.",
                icon: Smartphone,
              },
              {
                id: "liquid",
                name: "Liquid Glass",
                tag: "VisionOS · Higher CPU/GPU",
                desc: "Floating pill dock with frosted multi-tier glass materials, ambient liquid illumination, and spatial depth.",
                icon: Sparkles,
              },
            ].map((eng) => {
              const active = (s.mobileLayout ?? "classic") === eng.id;
              const Icon = eng.icon;
              return (
                <button
                  key={eng.id}
                  type="button"
                  onClick={() => {
                    patch({ mobileLayout: eng.id as MobileLayoutMode });
                    triggerHaptic("medium");
                    toast(`Mobile engine switched to ${eng.name}`, "ok");
                  }}
                  className={cn(
                    "flex flex-col items-start gap-2 rounded-2xl border p-4 text-left transition-all cursor-pointer relative",
                    active
                      ? "ring-2 ring-[var(--accent)] border-transparent bg-[var(--accent-soft)]"
                      : "border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--panel2)]"
                  )}
                >
                  <div className="flex items-center justify-between w-full">
                    <div className="flex items-center gap-2">
                      <div
                        className="flex h-8 w-8 items-center justify-center rounded-xl shrink-0"
                        style={{
                          background: active ? "var(--accent)" : "var(--panel2)",
                          color: active ? "var(--on-accent)" : "var(--text)",
                        }}
                      >
                        <Icon size={16} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-[14px] font-bold tracking-tight truncate">
                          {eng.name}
                        </div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--mut)] truncate">
                          {eng.tag}
                        </div>
                      </div>
                    </div>
                    {active && (
                      <span
                        className="flex h-5 w-5 items-center justify-center rounded-full text-white shrink-0"
                        style={{ background: "var(--accent)" }}
                      >
                        <Check size={12} strokeWidth={3} />
                      </span>
                    )}
                  </div>
                  <p className="text-[12px] leading-relaxed text-[var(--mut)]">{eng.desc}</p>
                </button>
              );
            })}
          </div>
        ),
        true,
        "md:hidden"
      )}

      {!isNativeMobile &&
        section(
          "Desktop Interface Engine (Screens ≥ 768px)",
          "Choose your preferred navigation shell on laptops & desktop displays.",
          (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                {
                  id: "glass",
                  name: "Liquid Glass",
                  tag: "Aesthetic · Higher CPU/GPU",
                  desc: "Floating frosted glass sidebar with dynamic ambient color glow backdrop.",
                  icon: Sparkles,
                },
                {
                  id: "planify",
                  name: "Planify Rail",
                  tag: "Compact · Low Resource",
                  desc: "Ultra-clean vertical icon rail with tooltips, maximizing horizontal canvas space.",
                  icon: Layers,
                },
                {
                  id: "control",
                  name: "Control Bar",
                  tag: "Horizontal · Low Resource",
                  desc: "Top navigation bar with quick search, clock, and full-width view layout.",
                  icon: SlidersHorizontal,
                },
                {
                  id: "desk",
                  name: "Desk Suite",
                  tag: "Pro · Low CPU/GPU (Recommended)",
                  desc: "Fixed full-height workspace sidebar with docked system status bar. Clean, fast, battery-efficient.",
                  icon: LayoutDashboard,
                },
                {
                  id: "zen",
                  name: "Zen Cockpit",
                  tag: "Minimal · Low CPU/GPU",
                  desc: "Distraction-free cockpit with customizable modular panels. Ultra-low battery consumption.",
                  icon: Compass,
                },
              ].map((eng) => {
                const active = (s.layout ?? "glass") === eng.id;
                const Icon = eng.icon;
                return (
                  <button
                    key={eng.id}
                    type="button"
                    onClick={() => {
                      patch({ layout: eng.id as LayoutMode });
                      triggerHaptic("medium");
                      toast(`Interface engine switched to ${eng.name}`, "ok");
                    }}
                    className={cn(
                      "flex flex-col items-start gap-2 rounded-2xl border p-4 text-left transition-all cursor-pointer relative",
                      active
                        ? "ring-2 ring-[var(--accent)] border-transparent bg-[var(--accent-soft)]"
                        : "border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--panel2)]"
                    )}
                  >
                    <div className="flex items-center justify-between w-full">
                      <div className="flex items-center gap-2">
                        <div
                          className="flex h-8 w-8 items-center justify-center rounded-xl shrink-0"
                          style={{
                            background: active ? "var(--accent)" : "var(--panel2)",
                            color: active ? "var(--on-accent)" : "var(--text)",
                          }}
                        >
                          <Icon size={16} />
                        </div>
                        <div className="min-w-0">
                          <div className="font-display text-[14px] font-bold tracking-tight truncate">
                            {eng.name}
                          </div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--mut)] truncate">
                            {eng.tag}
                          </div>
                        </div>
                      </div>
                      {active && (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)] text-[10px] font-bold shrink-0">
                          ✓
                        </span>
                      )}
                    </div>
                    <p className="text-[11.5px] leading-relaxed text-[var(--mut)] mt-1">{eng.desc}</p>
                  </button>
                );
              })}
            </div>
          ),
          true,
          "hidden md:block"
        )}

      {section(
        "Text Size & Typeface",
        "Scale applies to the whole content area — every heading, label, input and note.",
        (
          <div className="flex flex-col gap-4">
            <div>
              <div className="mb-1.5 flex items-baseline justify-between">
                <span className="lbl mb-0">Content scale</span>
                <span className="font-mono text-[15px] font-bold tnum" style={{ color: "var(--accent)" }}>
                  {s.uiZoom}%
                </span>
              </div>
              <input
                type="range"
                min={100}
                max={200}
                step={5}
                value={s.uiZoom}
                onChange={(e) => patch({ uiZoom: parseInt(e.target.value, 10) })}
                className="energy"
              />
              <div className="mt-1 flex justify-between text-[10px] font-bold" style={{ color: "var(--mut)" }}>
                <span>100% compact</span>
                <span>200% large display</span>
              </div>
            </div>

            <Labeled label="Typeface" hint="applies to headings, body and notes">
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(FONT_PAIRS) as (keyof typeof FONT_PAIRS)[]).map((fp) => (
                  <button
                    key={fp}
                    onClick={() => patch({ fontPair: fp, customFontName: null })}
                    className="rounded-lg border px-2.5 py-1.5 text-[12.5px] font-bold transition-all"
                    style={{
                      fontFamily: FONT_PAIRS[fp].family,
                      borderColor: s.fontPair === fp && !s.customFontName ? "var(--accent)" : "var(--line)",
                      color: s.fontPair === fp && !s.customFontName ? "var(--accent)" : "var(--text)",
                      background: s.fontPair === fp && !s.customFontName ? "var(--accent-soft)" : "var(--bg)",
                      cursor: "pointer",
                    }}
                  >
                    {FONT_PAIRS[fp].label.replace(" (default)", "")}
                  </button>
                ))}
                <label
                  className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed px-2.5 py-1.5 text-[12px] font-bold transition-all hover:opacity-80"
                  style={{
                    borderColor: s.customFontName ? "var(--accent)" : "var(--line)",
                    color: s.customFontName ? "var(--accent)" : "var(--mut)",
                  }}
                >
                  <Upload size={12} /> {s.customFontName ? `Custom: ${CUSTOM_FONT_FAMILY}` : "Upload font (.ttf/.otf/.woff2)"}
                  <span className="px-1 py-0.2 rounded text-[8px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-500 border border-amber-500/30 ml-0.5">
                    PRO
                  </span>
                  <input
                    type="file"
                    accept=".ttf,.otf,.woff,.woff2,font/*,application/octet-stream,*/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (!f) return;
                      try {
                        const dataUrl = await readFileAsDataUrl(f);
                        saveCustomFont(f.name, dataUrl);
                        patch({ customFontName: f.name });
                        toast(`“${CUSTOM_FONT_FAMILY}” installed from ${f.name}`, "ok");
                      } catch {
                        toast("Could not read that font file", "err");
                      }
                    }}
                  />
                </label>
              </div>
            </Labeled>
          </div>
        )
      )}

      {section(
        "Accessibility",
        "Make LifeLog comfortable for everyone — motion, transparency and contrast controls.",
        (
          <div className="flex flex-col gap-3">
            <Toggle checked={s.reduceMotion} onChange={(v) => patch({ reduceMotion: v })} label="Reduce motion" />
            <span className="text-[10.5px] font-semibold" style={{ color: "var(--mut)" }}>
              Minimizes animations and transitions throughout the app.
            </span>

            <Toggle checked={s.reduceTransparency} onChange={(v) => patch({ reduceTransparency: v })} label="Reduce transparency" />
            <span className="text-[10.5px] font-semibold" style={{ color: "var(--mut)" }}>
              Removes blur effects and makes panels more opaque.
            </span>

            <Toggle checked={s.highContrast} onChange={(v) => patch({ highContrast: v })} label="High contrast" />
            <span className="text-[10.5px] font-semibold" style={{ color: "var(--mut)" }}>
              Increases border thickness and contrast for better visibility.
            </span>
          </div>
        )
      )}
    </>
  );
}
