# LifeLog OS — Feature Flags & Essentials/Pro Control Center

> **Founder's Principle:** *"Jahan bhi user ko control diya ja sakta hai kuch cheezein ON/OFF karne ka, wahan control do — bina fatigue ke."*
> **Implementation Path:** `src/core/config/featureFlags.ts`
> **Non-Destructive Guarantee:** Turning ANY module or feature flag `false` ONLY hides its UI controls and surfaces. Underlying encrypted records in IndexedDB are NEVER deleted and reappear intact if re-enabled.

---

## 1. Mode Architecture (`Essentials` vs `Pro` + Granular Overrides)

* Switching **App Mode** in Settings applies either `ESSENTIALS_PRESET` or `PRO_PRESET`.
* Users can then override ANY individual flag inside **Settings → Module & Feature Controls** (organized in clean collapsible accordions so Settings itself stays calm and fatigue-free).

---

## 2. Complete Feature Flag Registry & Default Matrix

| Flag Key | Category | Essentials Default | Pro Default | What It Controls |
|---|---|:---:|:---:|---|
| `module.tasks` | Modules | `true` | `true` | Task OS visibility (core) |
| `module.focus` | Modules | `true` | `true` | Focus OS visibility (core) |
| `module.notes` | Modules | `true` | `true` | Notes OS visibility (core) |
| `module.review` | Modules | `true` | `true` | Review OS visibility (Daily in Essentials; Daily/Weekly/Monthly in Pro) |
| `module.habits` | Modules | `false` | `true` | Habit OS visibility |
| `module.calendar` | Modules | `false` | `true` | Calendar OS visibility |
| `module.lifelog` | Modules | `false` | `true` | Zero-Fatigue LifeLog OS visibility |
| `module.reports` | Modules | `false` | `true` | Reports & Insights OS visibility |
| `tasks.proStatuses` | Task OS | `false` | `true` | Full 6-status workflow (`inbox/todo/in_progress/waiting/done/cancelled`) vs simple checkbox |
| `tasks.microStepsLevel2` | Task OS | `false` | `true` | Allows 2nd-level Micro-steps under Subtasks (OFF = clean 1-level Subtasks only) |
| `tasks.dependencies` | Task OS | `false` | `true` | `Blocked By` task dependency linking |
| `tasks.energyTags` | Task OS | `false` | `true` | Low/Medium/High Energy level selector on tasks |
| `tasks.eisenhowerAndKanban` | Task OS | `false` | `true` | Kanban Board & Eisenhower 2x2 Matrix views |
| `tasks.wipLimitGuard` | Task OS | `false` | `true` | Soft warning when Today's tasks/hours exceed WIP limit |
| `tasks.autoCompleteParentPrompt` | Task OS | `true` | `true` | Prompt when all subtasks finish or parent closes with open children |
| `tasks.todayHabitStrip` | Task OS | `false` | `true` | Collapsible Today's Habits strip atop Task OS Today view |
| `habits.miniTargets` | Habit OS | `false` | `true` | Partial-credit Mini-Target threshold on habits |
| `habits.quitArchetype` | Habit OS | `false` | `true` | Negative/Quit habit tracking mode |
| `habits.strengthScore` | Habit OS | `true` | `true` | Loop-style 0–100% Rolling Strength Score alongside streak |
| `habits.calendarOverlay` | Habit OS | `false` | `true` | Show scheduled habits as subtle blocks on Calendar OS |
| `focus.countdownAndFlowModes` | Focus OS | `false` | `true` | Countdown (with overtime) + Flow Stopwatch (Essentials = clean Pomodoro) |
| `focus.pauseDistractionChips` | Focus OS | `false` | `true` | 1-tap optional Distraction Reason chips when pausing |
| `focus.pauseLimitAlert` | Focus OS | `true` | `true` | Alert when single pause exceeds threshold (default 10m) |
| `focus.postSessionRating` | Focus OS | `false` | `true` | Non-blocking 5s Flow Quality rating toast on completion |
| `focus.afkIdleDetection` | Focus OS | `false` | `true` | Desktop idle/AFK check while timer runs |
| `focus.ambientSounds` | Focus OS | `true` | `true` | Offline Web Audio Rain / Brown Noise / Pink Noise / Tick |
| `focus.zenModeAndMiniPill` | Focus OS | `true` | `true` | Distraction-free Zen fullscreen & persistent floating timer pill |
| `calendar.plannedVsActual` | Calendar OS | `false` | `true` | Split-column Planned Schedule vs Actual Focus overlay |
| `calendar.pureEvents` | Calendar OS | `false` | `true` | Non-checkable Calendar Events alongside tasks |
| `calendar.icsInterop` | Calendar OS | `false` | `true` | Offline `.ics` file Import & Export |
| `notes.wikiLinksAndBacklinks` | Notes OS | `false` | `true` | `[[Wiki-Links]]`, live embedded task pills, and Backlinks panel |
| `notes.knowledgeGraph` | Notes OS | `false` | `true` | Global Unified Canvas Knowledge Graph & Local 1-hop/2-hop Graph |
| `notes.templates` | Notes OS | `false` | `true` | Custom Note Templates with `{{variable}}` expansion |
| `notes.latexMath` | Notes OS | `false` | `true` | Inline/block LaTeX math rendering |
| `notes.revisionHistory` | Notes OS | `true` | `true` | Last 10 local revision snapshots per note |
| `review.morningStartup` | Review OS | `false` | `true` | Optional 60s Morning MIT lock banner |
| `review.weeklyAndMonthly` | Review OS | `false` | `true` | Weekly Review (Stale Task Detector) & Monthly Review wizards |
| `review.nudgeNotifications` | Review OS | `true` | `true` | Scheduled Daily/Weekly review native nudges |
| `lifelog.sleepTracker` | LifeLog OS | `false` | `true` | 1-tap Sleep & Wake logging |
| `lifelog.moodEnergyTracker` | LifeLog OS | `false` | `true` | 1–5 Mood & Energy check-in chips |
| `lifelog.quickTimelineEvents` | LifeLog OS | `false` | `true` | 1-line manual timeline moments |
| `lifelog.manualContextTags` | LifeLog OS | `false` | `true` | Manual context/place chips (`Home`, `Desk` — zero GPS) |
| `ui.desktopSplitView` | UI & Shell | `false` | `true` | Side-by-side 2-pane OS module view on Desktop |
| `ui.perModuleAccentTint` | UI & Shell | `false` | `true` | Distinct subtle accent tint per OS module |
| `ui.customShortcuts` | UI & Shell | `false` | `true` | Click-to-record custom keyboard shortcuts editor |
| `ui.privacyBlurButton` | UI & Shell | `true` | `true` | Quick 1-tap Privacy Mask / Blur toggle in header |

---

## 3. Helper API Contract (`src/core/config/featureFlags.ts`)

```ts
export type FeatureFlagKey = keyof typeof PRO_PRESET;

export function getPresetFlags(mode: 'essentials' | 'pro'): Record<FeatureFlagKey, boolean>;

export function isFeatureEnabled(
  flags: Record<string, boolean>,
  key: FeatureFlagKey
): boolean;

// React hook selector (zero unnecessary re-renders)
export function useFeatureFlag(key: FeatureFlagKey): boolean;
```

### Guardrail for Helium
* **Never hardcode `appMode === 'pro'`** inside UI components to gate a sub-feature! Always call `useFeatureFlag('tasks.microStepsLevel2')` so a user in Essentials mode can individually turn ON just one Pro feature (or a Pro user can turn OFF a noisy feature).
