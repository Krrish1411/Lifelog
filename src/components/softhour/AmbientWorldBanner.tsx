import type { AmbientScene, SofthourTheme } from "../../types";
import type { LifeRingsScore } from "../../utils/lifeRings";
import { fmtDateLong, greetingFor } from "../../utils/core";
import { LifeRingsWidget } from "./LifeRingsWidget";
import { cn } from "../ui";

export const SOFTHOUR_THEME_META: {
  id: SofthourTheme;
  label: string;
  bg: string;
  accent: string;
  body: string;
  mind: string;
  life: string;
  light: boolean;
}[] = [
  { id: "mocha", label: "Mocha", bg: "#f3ebe0", accent: "#7a4f2f", body: "#b5653d", mind: "#7c5e99", life: "#a67f3a", light: true },
  { id: "sage", label: "Sage", bg: "#e9eee4", accent: "#355c3c", body: "#4c7d52", mind: "#536f91", life: "#997436", light: true },
  { id: "blush", label: "Blush", bg: "#f9ebea", accent: "#8f2d4b", body: "#b8516d", mind: "#7b5aa6", life: "#a66c35", light: true },
  { id: "midnight", label: "Midnight", bg: "#0a0b0e", accent: "#8aa6ff", body: "#ff8a8a", mind: "#8aa6ff", life: "#7be0b8", light: false },
  { id: "plum", label: "Plum", bg: "#150c1e", accent: "#c99bff", body: "#ff8fb8", mind: "#b896ff", life: "#7fd6ff", light: false },
];

export function resolveSceneForTheme(
  scene: AmbientScene | undefined,
  theme: SofthourTheme
): Exclude<AmbientScene, "auto"> {
  if (scene && scene !== "auto") return scene;
  switch (theme) {
    case "midnight":
      return "aurora";
    case "plum":
      return "lanterns";
    case "sage":
      return "meadow";
    case "mocha":
      return "campfire";
    case "blush":
      return "fireflies";
  }
}

interface AmbientWorldBannerProps {
  profileName: string;
  theme: SofthourTheme;
  ambientScene: AmbientScene;
  rings: LifeRingsScore;
  onSelectTheme: (theme: SofthourTheme) => void;
  onSelectPillar?: (pillar: "body" | "mind" | "life") => void;
  sundayHighlight?: boolean;
  onOpenSundayReset?: () => void;
  className?: string;
}

export function AmbientWorldBanner({
  profileName,
  theme,
  ambientScene,
  rings,
  onSelectTheme,
  onSelectPillar,
  sundayHighlight,
  onOpenSundayReset,
  className,
}: AmbientWorldBannerProps) {
  const hour = new Date().getHours();
  const activeScene = resolveSceneForTheme(ambientScene, theme);
  const name = profileName.trim();
  const greetingLine = `${greetingFor(hour)}${name ? `, ${name}` : ""}`;

  return (
    <section
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const rect = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty("--mx", `${e.clientX - rect.left}px`);
        e.currentTarget.style.setProperty("--my", `${e.clientY - rect.top}px`);
      }}
      className={cn("ll-surface relative overflow-hidden px-4 py-4 sm:px-6 sm:py-5", className)}
      style={{ contain: "layout paint style" }}
      data-testid="ambient-world-banner"
    >
      {/* Pure-CSS Living Scenery Layer (pointer-events-none, 0 WebGL, 0 blocking) */}
      {activeScene !== "off" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden select-none"
        >
          {activeScene === "aurora" && (
            <>
              <div
                className="absolute -top-10 left-[8%] h-40 w-[55%] rounded-full opacity-55"
                style={{
                  background: "radial-gradient(ellipse at center, color-mix(in oklab, var(--ring-mind) 28%, transparent) 0%, transparent 72%)",
                  animation: "11s ease-in-out infinite alternate aurora",
                }}
              />
              <div
                className="absolute -top-8 right-[12%] h-36 w-[42%] rounded-full opacity-45"
                style={{
                  background: "radial-gradient(ellipse at center, color-mix(in oklab, var(--ring-life) 26%, transparent) 0%, transparent 72%)",
                  animation: "14s ease-in-out 1.5s infinite alternate aurora",
                }}
              />
              {[
                { x: "14%", y: "22%", d: "0s" },
                { x: "32%", y: "14%", d: "1.1s" },
                { x: "52%", y: "28%", d: "2.3s" },
                { x: "68%", y: "16%", d: "0.6s" },
                { x: "86%", y: "24%", d: "1.8s" },
              ].map((st, idx) => (
                <span
                  key={idx}
                  className="absolute h-1 w-1 rounded-full"
                  style={{
                    left: st.x,
                    top: st.y,
                    background: "var(--text)",
                    animation: `3.6s ease-in-out ${st.d} infinite alternate twinkle`,
                  }}
                />
              ))}
              <div
                className="absolute right-[18%] top-[18%] h-[1.5px] w-20"
                style={{
                  background: "linear-gradient(90deg, var(--accent), transparent)",
                  animation: "12s linear 2s infinite shoot",
                }}
              />
            </>
          )}

          {activeScene === "lanterns" && (
            <>
              {[
                { x: "18%", delay: "0s", rise: "-130px" },
                { x: "48%", delay: "2.2s", rise: "-150px" },
                { x: "78%", delay: "4.1s", rise: "-120px" },
              ].map((l, idx) => (
                <div
                  key={idx}
                  className="absolute bottom-2 h-4 w-3 rounded-[4px]"
                  style={{
                    left: l.x,
                    background: "var(--warn)",
                    boxShadow: "0 0 12px color-mix(in oklab, var(--warn) 60%, transparent)",
                    ["--rise" as string]: l.rise,
                    animation: `11s ease-in-out ${l.delay} infinite lantern`,
                  }}
                />
              ))}
              {[
                { x: "26%", y: "62%", d: "0.4s" },
                { x: "62%", y: "52%", d: "1.7s" },
                { x: "88%", y: "68%", d: "2.9s" },
              ].map((f, idx) => (
                <span
                  key={idx}
                  className="absolute h-1.5 w-1.5 rounded-full"
                  style={{
                    left: f.x,
                    top: f.y,
                    background: "var(--ring-life)",
                    animation: `7s ease-in-out ${f.d} infinite firefly`,
                  }}
                />
              ))}
              <div
                className="absolute -right-8 -top-8 h-36 w-36 rounded-full opacity-25"
                style={{
                  background: "radial-gradient(circle, var(--accent) 0%, transparent 70%)",
                  animation: "7s ease-in-out infinite alternate halo",
                }}
              />
            </>
          )}

          {activeScene === "meadow" && (
            <>
              <div
                className="absolute top-3 left-0 h-8 w-28 rounded-full opacity-35"
                style={{
                  background: "var(--surface-solid)",
                  ["--span" as string]: "1200px",
                  animation: "42s linear infinite cloud",
                }}
              />
              <div
                className="absolute right-[24%] top-[28%]"
                style={{ animation: "14s ease-in-out infinite flutter" }}
              >
                <div
                  className="flex items-center gap-[1px]"
                  style={{ animation: "0.35s ease-in-out infinite alternate wings" }}
                >
                  <span className="h-2.5 w-2 rounded-l-full" style={{ background: "var(--accent)" }} />
                  <span className="h-2.5 w-2 rounded-r-full" style={{ background: "var(--ring-life)" }} />
                </div>
              </div>
              <svg
                viewBox="0 0 80 40"
                className="absolute bottom-0 right-6 h-12 w-24 opacity-30"
                style={{ animation: "5.5s ease-in-out infinite alternate leaf" }}
              >
                <path d="M12 40 Q20 14 34 8" fill="none" stroke="var(--accent)" strokeWidth="2" />
                <ellipse cx="34" cy="8" rx="6" ry="3" fill="var(--ring-body)" />
                <path d="M52 40 Q56 18 68 12" fill="none" stroke="var(--accent)" strokeWidth="1.8" />
                <ellipse cx="68" cy="12" rx="5" ry="2.5" fill="var(--ring-life)" />
              </svg>
              {[
                { x: "30%", y: "70%", dx: "36px", dy: "-48px", d: "0s" },
                { x: "66%", y: "75%", dx: "24px", dy: "-38px", d: "2.4s" },
              ].map((sd, idx) => (
                <span
                  key={idx}
                  className="absolute h-1.5 w-1.5 rounded-full opacity-60"
                  style={{
                    left: sd.x,
                    top: sd.y,
                    background: "var(--mut)",
                    ["--dx" as string]: sd.dx,
                    ["--dy" as string]: sd.dy,
                    animation: `6.5s ease-out ${sd.d} infinite seed`,
                  }}
                />
              ))}
            </>
          )}

          {activeScene === "campfire" && (
            <>
              <div
                className="absolute bottom-0 inset-x-0 h-10 opacity-20"
                style={{
                  background: "linear-gradient(180deg, transparent, color-mix(in oklab, var(--accent) 28%, transparent))",
                  animation: "12s ease-in-out infinite alternate drift-slow",
                }}
              />
              <div className="absolute bottom-3 right-12 flex flex-col items-center opacity-50">
                <span
                  className="h-2.5 w-2.5 rounded-full mb-1"
                  style={{ background: "var(--mut)", animation: "3.2s ease-out infinite smoke" }}
                />
                <span
                  className="h-4 w-3 rounded-t-full rounded-b-sm"
                  style={{ background: "var(--warn)", animation: "1.4s ease-in-out infinite alternate flame" }}
                />
              </div>
              <svg
                viewBox="0 0 32 16"
                className="absolute bottom-2 left-[52%] h-4 w-8 opacity-35"
                style={{ animation: "18s linear infinite boat" }}
              >
                <path d="M2 11 L30 11 L25 15 L7 15 Z" fill="var(--accent)" />
                <path d="M15 2 L15 10 L23 10 Z" fill="var(--ring-life)" />
              </svg>
            </>
          )}

          {activeScene === "fireflies" && (
            <>
              <div
                className="absolute right-[18%] top-3 opacity-40"
                style={{ animation: "14s ease-in-out infinite alternate balloon" }}
              >
                <div className="h-5 w-4 rounded-full" style={{ background: "var(--accent)" }} />
                <div className="mx-auto h-1.5 w-2 rounded-b" style={{ background: "var(--mut)" }} />
              </div>
              {[
                { x: "20%", y: "34%", d: "0s" },
                { x: "55%", y: "64%", d: "1.5s" },
                { x: "78%", y: "30%", d: "3s" },
              ].map((p, idx) => (
                <span
                  key={idx}
                  className="absolute h-2 w-2 rounded-full opacity-45"
                  style={{
                    left: p.x,
                    top: p.y,
                    background: "var(--ring-body)",
                    animation: `9s linear ${p.d} infinite petals`,
                  }}
                />
              ))}
              <div
                className="absolute left-[40%] top-4 h-1 w-10 rounded-full opacity-35"
                style={{
                  background: "var(--ring-life)",
                  animation: "4s ease-in-out infinite alternate glint",
                }}
              />
            </>
          )}
        </div>
      )}

      {/* Foreground Content Layer */}
      <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-[var(--mut)] font-medium">
            <span>{fmtDateLong(new Date())}</span>
            <span aria-hidden="true">·</span>
            <span>{rings.focusMinutesToday}m focused today</span>
          </div>

          <h1 className="ll-page-title text-[32px] sm:text-[42px] [text-wrap:pretty]">
            {greetingLine}.
          </h1>

          <p className="text-[13px] text-[var(--mut)] max-w-[56ch]">
            One small honest step a day is enough.
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {/* 5 Quick Atmospheric Theme Dots */}
            <div
              className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-1"
              role="group"
              aria-label="Softhour atmosphere theme"
            >
              {SOFTHOUR_THEME_META.map((item) => {
                const active = theme === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTheme(item.id)}
                    aria-label={`Switch theme to ${item.label}`}
                    aria-pressed={active}
                    title={item.label}
                    className={cn(
                      "h-6 w-6 rounded-full border transition-transform cursor-pointer flex items-center justify-center",
                      active ? "scale-110 ring-2 ring-[var(--accent)]" : "opacity-80 hover:opacity-100"
                    )}
                    style={{
                      background: item.bg,
                      borderColor: item.accent,
                    }}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ background: item.accent }}
                    />
                  </button>
                );
              })}
            </div>

            {onOpenSundayReset && (
              <button
                type="button"
                onClick={onOpenSundayReset}
                className={cn(
                  "ll-btn inline-flex items-center gap-1.5 border px-3 py-1.5 text-[12px] font-semibold whitespace-nowrap shrink-0 min-h-[36px] transition-colors cursor-pointer",
                  sundayHighlight
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text)]"
                    : "border-[var(--line)] bg-[var(--panel2)] text-[var(--text)] hover:border-[var(--accent)]"
                )}
              >
                <span>Sunday Reset</span>
              </button>
            )}
          </div>
        </div>

        <div className="shrink-0 w-full lg:w-auto">
          <LifeRingsWidget
            score={rings}
            compact
            onSelectPillar={onSelectPillar}
          />
        </div>
      </div>
    </section>
  );
}
