# LifeLog OS — Visual Design System, Modular UI Engines & Motion Spec

> **Design Philosophy:** *Modern Calm Aesthetic + Zero-Fatigue Daily Driver.*
> LifeLog OS must feel serene, legible, and tactile like a native OS — never cluttered, never sluggish, and never blinding in dark environments.
> **First-Boot Default:** `Clean Minimal` (`light` or `system`), with live 5-theme preview cards during Onboarding Step 3.

---

## 1. Pluggable 4-Folder UI Engine Architecture

To guarantee that Helium can edit one visual layer without regressing another, UI customization is strictly split into **4 decoupled folders**:

```text
src/ui/
├── shells/
│   ├── ShellRouter.tsx            # Picks active shell by viewport + settings.layoutShell
│   ├── LauncherGridShell.tsx      # OS App Grid + Top Live Widgets + Quick Capture + Pinned KPIs
│   ├── SidebarStudioShell.tsx     # Desktop Rail + Breadcrumb + Optional 2-Pane Split View
│   └── CompactMobileShell.tsx     # <= 768px Thumb-Zone Bottom Bar + OS App Drawer (360px safe)
├── themes/
│   ├── themeRegistry.ts           # Applies data-theme & data-mode attributes to <html>
│   ├── cleanMinimal.ts            # First-boot default: calm surfaces, crisp 1px borders
│   ├── liquidGlass.ts             # iOS Liquid Glass: frosted static chrome + 1px specular rim
│   ├── warmPaper.ts               # Low-glare cream/sepia reading & writing theme
│   ├── highContrast.ts            # Crisp 2px borders, zero blur, WCAG AAA, chart patterns
│   └── amoledBlack.ts             # Pure #000000 OLED canvas + subtle luminance borders
├── accents/
│   ├── accentEngine.ts            # Curated presets + Custom Hex/HSL WCAG AA/AAA calculator
│   └── moduleTints.ts             # Optional subtle per-OS accent tint tokens
└── typography/
    ├── typographyEngine.ts        # Inter + JetBrains Mono + System/Serif + Density scale
    └── customFontLoader.ts        # Offline IndexedDB .woff2/.ttf @font-face injector
```

---

## 2. Semantic CSS Token Contract (`src/styles/tokens.css`)

**RULE FOR HELIUM:** Components MUST ONLY use semantic tokens (`bg-[var(--surface-1)]`, `text-[var(--ink-primary)]`, `border-[var(--border-subtle)]`, `bg-[var(--accent)]`, etc.) or mapped Tailwind utility aliases defined in `tokens.css` / `tailwind.config`. NEVER reference raw undefined tokens like `bg-brand-500` or hardcoded `text-gray-900` on cards that break Dark Mode, High Contrast, or AMOLED.

### Core Token Set
```css
:root {
  /* Surfaces */
  --canvas: #f8fafc;
  --surface-1: #ffffff;
  --surface-2: #f1f5f9;
  --surface-elevated: #ffffff;
  --surface-glass: rgba(255, 255, 255, 0.72);
  --glass-rim: rgba(255, 255, 255, 0.55);

  /* Ink / Typography */
  --ink-primary: #0f172a;
  --ink-secondary: #475569;
  --ink-muted: #64748b;

  /* Borders & Rings */
  --border-subtle: rgba(15, 23, 42, 0.08);
  --border-strong: rgba(15, 23, 42, 0.16);
  --focus-ring: color-mix(in srgb, var(--accent) 45%, transparent);

  /* Accent (dynamically computed by accentEngine.ts) */
  --accent: #3b82f6;
  --accent-hover: #2563eb;
  --accent-soft: rgba(59, 130, 246, 0.12);
  --accent-ink: #ffffff;         /* Auto-calculated WCAG >= 4.5:1 against --accent */

  /* Semantic Status */
  --status-success: #10b981;
  --status-warning: #f59e0b;
  --status-danger: #ef4444;
  --status-info: #0ea5e9;

  /* Radii & Geometry */
  --radius-card: 16px;
  --radius-modal: 22px;
  --radius-pill: 9999px;
  --radius-input: 12px;
  --border-width: 1px;

  /* Density Scale (comfortable default) */
  --space-row-y: 10px;
  --space-card-p: 16px;
  --font-size-base: 15px;
}
```

---

## 3. Exact Specifications for All 5 Visual Surface Engines

### 3.1 `clean_minimal` (First-Boot Default — Light & Dark)
* **Light:** `--canvas: #F7F8FA`, `--surface-1: #FFFFFF`, `--surface-2: #F0F2F5`, `--ink-primary: #111827`, `--border-subtle: rgba(17,24,39,0.08)`.
* **Dark:** `--canvas: #0F1115`, `--surface-1: #161920`, `--surface-2: #1E222B`, `--ink-primary: #F3F4F6`, `--border-subtle: rgba(255,255,255,0.08)`.
* **Geometry:** Calm rounded cards (`--radius-card: 16px`), ultra-light diffuse elevation in light mode, pure luminance border separation in dark mode (no muddy dark drop-shadows).

### 3.2 `liquid_glass` (iOS Liquid Glass — Light & Dark)
* **Aesthetic:** Frosted translucent chrome, squircle cards (`--radius-card: 22px`, `--radius-modal: 28px`), crisp `1px` specular inner top highlight (`box-shadow: inset 0 1px 0 var(--glass-rim)`), subtle slow-drifting ambient canvas orbs (`18s` linear drift, disabled under `motionLevel === 'none'` or `prefers-reduced-motion`).
* **Light Glass:** `--surface-glass: rgba(255, 255, 255, 0.68)`, `backdrop-filter: blur(20px) saturate(160%)`.
* **Dark Glass:** `--canvas: #090C12`, `--surface-glass: rgba(24, 28, 38, 0.66)`, `--glass-rim: rgba(255, 255, 255, 0.14)`.
* **CRITICAL PERFORMANCE LAW (Non-Negotiable):**
  * `backdrop-filter: blur(...)` is **STRICTLY ALLOWED ONLY** on static chrome: top header, floating bottom dock, Dynamic Island Mini-Timer pill, command palette, modals, and <= 4 pinned launcher hero widgets.
  * **NEVER** apply `backdrop-filter` or heavy multi-layer shadows to scrolling task rows, habit rows, notes lists, calendar cells, or virtualized tables — use translucent/solid `--surface-1` with crisp `1px` specular borders instead so budget Android and 8 GB Linux stay locked at 60fps.

### 3.3 `warm_paper` (Calm Reading & Study — Light & Warm Dark)
* **Light Paper:** `--canvas: #F6F1E7`, `--surface-1: #FBF8F1`, `--surface-2: #EFE8D8`, `--ink-primary: #2B251F`, `--ink-secondary: #5C5246`, `--border-subtle: rgba(43,37,31,0.10)`.
* **Warm Dark (Ink & Sepia):** `--canvas: #171411`, `--surface-1: #201C18`, `--surface-2: #2A241E`, `--ink-primary: #EDE5D8`.
* Designed for long Notes OS writing, CA/study reading, and low-glare Evening Reviews.

### 3.4 `high_contrast` (WCAG AAA Accessibility — Light & Dark)
* **Light:** `--canvas: #FFFFFF`, `--surface-1: #FFFFFF`, `--ink-primary: #000000`, `--border-subtle: #000000`, `--border-width: 2px`.
* **Dark:** `--canvas: #000000`, `--surface-1: #0A0A0A`, `--ink-primary: #FFFFFF`, `--border-subtle: #FFFFFF`, `--border-width: 2px`.
* **Rules:** `backdrop-filter: none !important`, zero decorative gradients/opacity washes, high-luminance `2px` focus outlines, and distinct SVG hatch/dash patterns + explicit numeric labels on all Reports charts for color-blind safety.

### 3.5 `amoled_black` (True OLED Battery Saver)
* **Canvas & Cards:** `--canvas: #000000`, `--surface-1: #08080A`, `--surface-2: #121216`, `--ink-primary: #F8FAFC`, `--border-subtle: rgba(255,255,255,0.12)`.
* Zero drop shadows; soft border luminance + subtle accent glow only on active/focused controls.

---

## 4. Accent Color Engine & Per-Module Tints (`src/ui/accents/`)

* **10 Curated Calm Presets:** Ocean Blue (`#3B82F6` default), Pine Emerald (`#10B981`), Calm Indigo (`#6366F1`), Amber Focus (`#D97706`), Rose Slate (`#E11D48`), Teal Mist (`#0D9488`), Violet Ink (`#7C3AED`), Graphite (`#475569`), Terracotta (`#EA580C`), Sky Cyan (`#0284C7`).
* **Custom Hex Picker:** Accepts any valid `#RRGGBB`, computes relative luminance `L` per WCAG 2.1, automatically picks `--accent-ink` (`#FFFFFF` or `#09090B`) guaranteeing `>= 4.5:1` contrast (and automatically lightens/darkens `--accent` in Dark/High-Contrast modes if contrast falls below threshold).
* **Optional Per-Module Accent Tint (`ui.perModuleAccentTint`):** When enabled in Pro Mode, subtly tints active nav indicator and module header badge:
  * Tasks = Blue | Habits = Emerald | Focus = Amber | Calendar = Violet | Notes = Teal | Review = Indigo | LifeLog = Rose | Reports = Cyan.

---

## 5. Typography & Local Font Trimming (`src/styles/fonts.css`)

* **Zero Runtime CDN Calls:** NEVER link `fonts.googleapis.com` in `index.html`.
* **Latin-Only `.woff2` Trimming:** Import ONLY Latin `.woff2` subsets from `@fontsource/inter` and `@fontsource/jetbrains-mono` in `src/styles/fonts.css`, explicitly including `U+20B9` (`₹`) in `unicode-range`. Keep total `dist/assets/*.woff2` budget under **150 KB**.
* **Tabular Numbers (`tabular-nums`):** Mandatory on Focus Timer clock, Pause/Break counters, Habit streaks, KPI cards, and Reports tables so digits never jitter horizontally while ticking.
* **Custom User Font Upload:** Settings → Typography allows uploading a local `.woff2` or `.ttf` (max 2 MB), saved to IndexedDB `custom_fonts`, loaded via `FontFace` API, with 1-click Reset.
* **Density & Size Controls:** `fontSizePx` (`13`–`18px`, default `15px`) + `compact | comfortable | spacious` spacing presets.

---

## 6. Authored Motion & Micro-Interaction System (`src/styles/motion.css`)

Built directly on proven interaction laws — purposeful, GPU-only (`transform`, `opacity`, `clip-path`), interruptible, and respectful of daily speed.

### 6.1 Motion Controls & Global Guards
* **User Setting (`settings.motionLevel`):**
  * `snappy` *(Default)*: Fast daily-driver timing (100ms–200ms).
  * `fluid`: Expressive OS curves (160ms–320ms).
  * `none`: Instant `0ms` transitions for maximum speed / low-RAM.
* **System & Export Overrides:**
  * `@media (prefers-reduced-motion: reduce)` forces instant transitions and disables ambient orbs.
  * `.pdf-capturing *, .pdf-capturing *::before, .pdf-capturing *::after { animation: none !important; transition: none !important; }` ensures crisp zero-blur PDF exports.
  * Wrap desktop hover lifts strictly in `@media (hover: hover) and (pointer: fine)` so Android touch taps never get stuck in hover state.

### 6.2 Authored Timing & Easing Tokens
```css
:root {
  --ease-enter: cubic-bezier(0.23, 1, 0.32, 1);
  --ease-move: cubic-bezier(0.77, 0, 0.175, 1);
  --ease-sheet: cubic-bezier(0.32, 0.72, 0, 1);
  --ease-exit: cubic-bezier(0.4, 0, 1, 1); /* Exits always 25-35% faster than entrances */

  --dur-micro: 120ms;
  --dur-enter: 200ms;
  --dur-exit: 130ms;
  --dur-sheet: 280ms;
}
```

### 6.3 Approved Daily-Driver Pattern Map (Where to Animate vs Where NOT to)

| Interaction | Pattern Used | Spec |
|---|---|---|
| Primary Buttons & Chips | **Tactile Press** | `active:scale-[0.97]` (`110ms`), zero layout shift |
| Feature Control Toggles | **Toggle Squash** | Subtle `2px–4px` thumb stretch on active press |
| Segmented Tabs / Mode Switchers | **2D Sliding Pill (`useSlidingPill`)** | Measures `offsetLeft`, `offsetTop`, `offsetWidth`, `offsetHeight` via `ResizeObserver` + `triggerKey` prop; animates `translate3d(x, y, 0)` |
| Destructive Deletes (Project+Tasks, Vault Reset) | **Hold-to-Confirm** | `1.1s` crimson progress fill sweep + Android haptic on release threshold |
| Task & Habit Completion | **Strikethrough Draw + Check Pulse** | Crisp SVG path draw + single subtle ring pulse (`180ms`) |
| Focus Timer & KPI Totals | **Rolling Odometer / Tabular Nums** | Smooth numeric tick without width jitter |
| Active Focus Across Modules | **Dynamic Island Mini-Timer Pill** | Smooth morph between compact countdown pill and expanded pause/stop controls |
| Icon Swaps (Theme, Privacy Blur, Copy) | **Crossfade with 2px Blur** | `160ms` clean swap |
| Settings Feature Flag Groups | **Pure-CSS Accordion** | `grid-template-rows: 0fr -> 1fr` (`200ms`) |
| Command Palette (`Ctrl+K`) | **Scale-In (Zero Result Stagger)** | Modal scales `0.97 -> 1` in `150ms`; search results render at **0ms** |
| Toasts & Undo Notifications | **Sonner-Style Stacking Toasts** | Slide-up entrance, faster exit, interactive Undo button |
| Mobile Bottom Sheets | **iOS Sheet Slide + Swipe Dismiss** | `--ease-sheet`, swipe-down velocity dismiss |
| **BANNED (Strictly 0ms)** | Typing, Markdown keystrokes, Command Palette arrow nav, rapid checkbox tapping, scrolling list rows | **NEVER animate high-frequency daily actions (50+ times/day)!** |

---

## 7. Custom Responsive SVG Chart Spec (`src/components/charts/`)

* **Zero Heavy Chart Libraries:** Build reusable primitives (`SvgBarLineChart`, `SvgDonutChart`, `SvgHeatmapGrid`, `SvgEstimateComparisonChart`) with zero third-party chart packages.
* **Mandatory `useContainerWidth` Hook:** Measure parent container width via `ResizeObserver` (clamped `>= 260px`) and render `<svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>` — **NEVER use `preserveAspectRatio="none"`** on any `<svg>` containing `<text>` or `<circle>` (prevents squished labels and oval dots on 360px phones).
* **Compact Mobile Rule (`W < 420`):** Automatically thin X-axis labels and reduce left margin.
* **Zero-Value Bar Guard:** `value > 0 ? Math.max(2, barHeight) : 0` so empty days never draw fake stub bars.
* **Privacy Mode Hook:** When `settings.privacyBlurActive` is true, charts mask sensitive labels/exact values gracefully.

---

## 8. Strict 360px Mobile & Android Capacitor 8 Modal Ergonomics

1. **Zero Horizontal Overflow at 360px:** Every header, filter strip, KPI card, and modal footer MUST wrap or scroll cleanly within `360px` width. Use `clamp(...)` font sizing on large KPI counters.
2. **Touch Targets:** Minimum `44px × 44px` hit areas on mobile buttons, checkboxes, and bottom-bar items (`touch-action: manipulation` globally).
3. **Android Keyboard / IME Modal Rules (Capacitor 8):**
   * NEVER nest two `overflow-y-auto` containers inside one modal.
   * NEVER use `max-h-[*dvh]` on modals; use percentage height `max-h-[96%]` inside a `fixed inset-0` overlay so Android `SystemBars` IME padding cleanly shrinks the usable frame.
   * NEVER leave an idle `transform` class on scrollable modal bodies (breaks Android WebView keyboard scroll).
   * Call `element.scrollIntoView({ block: 'nearest', behavior: 'smooth' })` on input focus inside forms.
   * Under `@media (max-height: 500px)` (when soft keyboard is open), automatically collapse verbose modal subtitles/illustrations so form inputs stay visible.
