# PHASE 04 — Focus OS (Pomodoro, Countdown, Flow State, Pause vs Break Science & Ambient Synth)

> **Project:** LifeLog OS (`krrish1411/Lifelog`)
> **Prerequisite:** Phase 03 committed & green
> **Target Output:** Complete wall-clock crash-proof **Focus OS** with Pomodoro, Countdown (with Overtime-to-Flow transition), and Flow Stopwatch; strict **Pause vs Break** array separation; 1-tap Pause Distraction Chips; Configurable Pause Limit Alert (default 10m); `< 2 min` Aborted Session Guard; Manual Focus Log & Trim; Free-Focus (unlinked); Desktop AFK Idle Detection; 100% offline Web Audio Procedural Ambient Sound Synthesizer; Persistent Dynamic Island Mini-Timer Pill; and Zen Fullscreen Mode.

---

## Strict Guardrails (DO NOT VIOLATE)
1. `pauseEvents[]` (unplanned interruptions) and `breakEvents[]` (planned breaks) MUST NEVER be merged.
2. Timer math MUST be wall-clock timestamp driven (`startedAt`, `pauseEvents`, `breakEvents`) — NEVER drift via `setInterval` counter increments so Android backgrounding and crash recovery stay 100% accurate.
3. All timer numbers MUST use `tabular-nums` (`font-variant-numeric: tabular-nums`) to prevent digit jitter.
4. Ambient Sound Synthesizer MUST generate sound procedurally via Web Audio API (0 KB audio MP3/WAV assets bundled).
5. Completing a session linked to a Task updates `task.actualFocusSeconds`, and completing a session linked to a Habit auto-completes/updates that Habit via `orchestrator.ts`.

---

## Master Sub-Task Checklist
- [ ] **T4.1:** Pure Wall-Clock Focus Engine (`focusEngine.ts`: exact netWorkSec, pauseSec, breakSec, overtimeSec, flow break suggestion, crash recovery serializer) + Comprehensive Unit Tests
- [ ] **T4.2:** Focus Store (`useFocusStore.ts`) + Active Session Crash Recovery + Manual Log/Trim + Orchestrator wiring (`habit:start_focus_requested` → launch timer, `focus:completed` → update Task & Habit)
- [ ] **T4.3:** 100% Offline Web Audio Ambient Sound Synthesizer (`ambientSynth.ts`: Brown Noise, Pink Noise, Soft Rain, Subtle Tick + End-of-Session Soft Chime)
- [ ] **T4.4:** Focus OS UI (`FocusOSModule.tsx`: 3-Mode Sliding Pill switcher, Target Task/Subtask/Habit selector, Pause Distraction Chips, Pause Limit Alert Modal, `< 2m` Discard Prompt, Post-Session 5s Flow Rating Toast, AFK Idle Return Prompt)
- [ ] **T4.5:** Persistent Global **Dynamic Island Mini-Timer Pill** (`GlobalMiniTimerPill.tsx`), Zen Fullscreen Mode, and Tauri Always-on-Top hook

---

## T4.1: Pure Wall-Clock Focus State Machine & Math

### Exact Files to Create
* `src/core/focus/focusEngine.ts`
* `src/core/focus/__tests__/focusEngine.test.ts`

### Exact Implementation Spec
1. Define `ActiveFocusRuntimeState` persisted continuously to `localStorage` (`lifelog_active_focus_v1`) on every state transition (start, pause, resume, startBreak, endBreak, enterOvertime) for zero-loss crash/reload recovery.
2. Pure computation function `computeLiveFocusMetrics(state: ActiveFocusRuntimeState, nowMs: number)`:
   * Returns `{ netWorkSec, totalPauseSec, totalBreakSec, currentPauseSec, remainingSec, overtimeSec, pauseLimitBreached }`.
   * Guarantees invariant: `netWorkSec + totalPauseSec + totalBreakSec === Math.floor((nowMs - state.startedAt) / 1000)` (never double-counts pause inside work or break).
3. `suggestFlowBreakMinutes(netWorkSec: number): number`: returns `Math.max(3, Math.round((netWorkSec / 60) / 5))`.
4. `convertActivePauseToBreak(state, nowMs)`: cleanly moves the current long pause out of `pauseEvents` into `breakEvents` with `breakType: 'converted_pause'` when user accepts the Pause Limit Alert.
5. Unit tests MUST prove:
   * Wall-clock jump of +45 minutes (simulating Android backgrounding/sleep) calculates exact elapsed seconds without losing a single second.
   * Multiple pauses + breaks remain strictly separated in `pauseEvents` and `breakEvents`.
   * Pause Limit Breach triggers precisely at `pauseLimitAlertMinutes * 60` seconds and converts cleanly to `converted_pause` break if requested.
   * Countdown transitions seamlessly into `overtimeSec` when user chooses "Keep going in Flow".

### Hard Task Gate (`T4.1`)
```bash
test -f src/core/focus/focusEngine.ts && test -f src/core/focus/__tests__/focusEngine.test.ts
npm run typecheck && npm run lint && npm test
```

---

## T4.2: `useFocusStore`, Manual Logging & Cross-OS Orchestration

### Exact Files to Create / Edit
* `src/stores/useFocusStore.ts`
* `src/core/events/orchestrator.ts` (listen to `habit:start_focus_requested` and `focus:completed`)

### Exact Implementation Spec
1. `useFocusStore` actions:
   * `startSession({ mode, linkedTaskId?, linkedHabitId?, targetWorkSec? })` — automatically captures `taskSnapshotTitle`, `projectSnapshotName`, and `tagIds` at start time.
   * `pauseSession()`, `tagCurrentPause(reason: DistractionTag)`, `resumeSession()`, `convertLongPauseToBreak()`, `startBreak(type)`, `endBreak()`, `continueCountdownOvertime()`.
   * `finishSession({ forceSaveShort?: boolean, flowRating?, sessionNote? })` — if `netWorkSec < 120` and `!forceSaveShort`, returns `{ needsShortConfirm: true }` so UI prompts Discard vs Save as Attempt (`aborted: true`).
   * `addManualSession(input)` and `trimSession(sessionId, newNetWorkSec, note?)` (`manualEntry: true`).
   * `attachTargetToFreeSession(sessionId, linkedTaskId?, linkedProjectId?, linkedHabitId?)`.
2. On boot/unlock, check `localStorage` for interrupted `ActiveFocusRuntimeState` and restore cleanly (or show recovery banner if interrupted > 4 hours ago).
3. On Desktop (`runtime === 'tauri'`), poll `bridge.getSystemIdleSeconds()` every 30s while `status === 'running'` when `useFeatureFlag('focus.afkIdleDetection')` is ON; if idle exceeds `settings.afkIdleMinutes * 60`, record idle start timestamp and prompt user upon activity return (*"Keep as offline work"* vs *"Move idle time to Pause"*).

### Hard Task Gate (`T4.2`)
```bash
test -f src/stores/useFocusStore.ts
grep -q "pauseEvents" src/stores/useFocusStore.ts && grep -q "breakEvents" src/stores/useFocusStore.ts
npm run typecheck && npm run lint && npm test
```

---

## T4.3: Offline Web Audio Ambient Sound Synthesizer

### Exact Files to Create
* `src/core/focus/ambientSynth.ts`
* `src/core/focus/__tests__/ambientSynth.test.ts`

### Exact Implementation Spec
1. Implement `AmbientSoundEngine` using browser `AudioContext`:
   * `brown_noise`: Filtered white noise buffer with leaky integrator (`lastOut = (lastOut + 0.02 * white) / 1.02`).
   * `pink_noise`: Paul Kellet 7-stage filter approximation.
   * `soft_rain`: Bandpass-filtered noise + gentle slow LFO amplitude modulation.
   * `tick`: Subtle low-volume percussive 1 Hz oscillator impulse.
   * Master `GainNode` with smooth `linearRampToValueAtTime` fade-in/fade-out (zero audio clicks) + volume slider `0..1`.
2. `playCompletionChime()`: gentle two-note harmonic sine bell (C5 → G5, 600ms exponential decay) when Pomodoro/Countdown completes.
3. Cleanly close/suspend `AudioContext` on stop/unmount to save battery.

### Hard Task Gate (`T4.3`)
```bash
test -f src/core/focus/ambientSynth.ts
npm run typecheck && npm run lint && npm test
```

---

## T4.4: Focus OS UI & Interruption Ergonomics

### Exact Files to Create
* `src/modules/focus/FocusOSModule.tsx` (lazy-loaded root: Mode switcher via `useSlidingPill` gated by `focus.countdownAndFlowModes`, large crisp `tabular-nums` SVG progress ring, Target Task/Subtask/Habit/Free-Focus picker, Preset selector, Ambient Sound mixer)
* `src/modules/focus/components/PauseDistractionBar.tsx` (appears smoothly while paused when `focus.pauseDistractionChips` ON: 1-tap chips `Phone`, `People`, `Fatigue`, `Water/Bio`, `Context Switch`, `Urgent`, `Skip`)
* `src/modules/focus/components/PauseLimitAlertModal.tsx` (triggers when single pause crosses `settings.pauseLimitAlertMinutes`: *Convert to Break* / *Resume Work* / *End Session*)
* `src/modules/focus/components/PostSessionRatingToast.tsx` (5s auto-dismiss non-blocking flow quality bar: `Distracted / Normal / Deep Flow` + optional 1-line note)
* `src/modules/focus/components/ManualFocusLogModal.tsx` (retroactive add or trim session)
* `src/modules/focus/components/RecentFocusList.tsx` (today's sessions with separated Net Work, Pause, and Break badges + quick link-to-task for Free-Focus sessions)

### Hard Task Gate (`T4.4`)
```bash
test -f src/modules/focus/FocusOSModule.tsx && test -f src/modules/focus/components/PauseDistractionBar.tsx
npm run typecheck && npm run lint && npm test
```

---

## T4.5: Persistent Dynamic Island Mini-Timer Pill & Zen Fullscreen Mode

### Exact Files to Create / Edit
* `src/components/common/GlobalMiniTimerPill.tsx` (mounted inside `ShellRouter`: visible on every non-Focus screen whenever a session is running/paused/on-break; morphs smoothly between compact `tabular-nums` pill and expanded Pause/Resume/Stop/Jump actions)
* `src/modules/focus/components/ZenFocusOverlay.tsx` (distraction-free fullscreen focus mode with single minimal ring, Pause/Stop, Ambient toggle, `Esc` to exit)
* `src/ui/shells/ShellRouter.tsx` (mount `<GlobalMiniTimerPill />`)
* `src/modules/tasks/components/TaskRow.tsx` (wire Focus Play button to start Focus OS linked to that exact Task or Subtask UUID!)
* `src/App.tsx` (wire lazy `FocusOSModule`)

### Hard Phase 04 Final Gate (MUST PASS BEFORE COMMIT)
```bash
test -f src/components/common/GlobalMiniTimerPill.tsx && test -f src/modules/focus/components/ZenFocusOverlay.tsx
grep -q "FocusOSModule" src/App.tsx
npm run typecheck && npm run lint && npm test && npm run build
```
