# LifeLog OS — Phase 04 Surgical Fix Prompt (3 QA Blockers)

> **Target Repo:** `krrish1411/Lifelog` (`main` @ `7364dd4`)  
> **Mode:** Surgical Fix Only — touch ONLY the 3 files listed below (`src/modules/focus/FocusOSModule.tsx`, `src/components/common/GlobalMiniTimerPill.tsx`, `src/App.tsx`).  
> **Line-Cap Rule:** `FocusOSModule.tsx` is currently 338 lines (hard cap = 350). Keep edits concise so it stays strictly `<= 345` lines (`npm run check:lines`).

---

## Fix 1 — Fix Stale `ManualFocusLogModal` Trim State, Missing `dek` on Preset Save & Ambient UI Sync (`src/modules/focus/FocusOSModule.tsx`)

**Why:**
1. `ManualFocusLogModal` stays mounted when closed, so its `useState(...)` initializers run only once when `editingSession` is `null` — clicking **Trim** on a 42m session opens the modal stuck at `"25"` with an empty note! Adding a `key` prop resets state cleanly on every open/target change.
2. Line 266 calls `updateSettings({ activeFocusPresetId: e.target.value })` without `dek`, so the chosen Focus preset never persists to encrypted IndexedDB.
3. Lines 55–56 initialize `sound` to `'off'` and `volume` to `0.4` instead of reading `ambientSynth.getSound()` / `ambientSynth.getVolume()`, so navigating away and returning to Focus OS desyncs the mixer UI from playing audio.

**File:** `src/modules/focus/FocusOSModule.tsx`

1. Import `useVaultStore` near line 10:
```ts
import { useVaultStore } from '../../stores/useVaultStore';
```

2. Replace lines 55–56:
```ts
  const [sound, setSound] = useState<AmbientSoundType>(() => ambientSynth.getSound());
  const [volume, setVolume] = useState<number>(() => ambientSynth.getVolume());
```

3. Replace line 266 (`onChange` on the Focus preset `<select>`):
```tsx
                onChange={(e) => void updateSettings({ activeFocusPresetId: e.target.value }, useVaultStore.getState().dek)}
```

4. Replace line 332 (`<ManualFocusLogModal ... />`) to add a reset `key`:
```tsx
      <ManualFocusLogModal key={trimTarget?.id ?? (manualOpen ? 'new' : 'closed')} open={manualOpen} editingSession={trimTarget} onClose={() => { setManualOpen(false); setTrimTarget(null); }} />
```

---

## Fix 2 — Stop Ambient Audio on Mini-Pill Stop & Avoid Duplicate Tick Interval (`src/components/common/GlobalMiniTimerPill.tsx`)

**Why:**
1. Line 23 calls `useLiveFocusMetrics(active)` unconditionally even when `activeRoute === 'focus'` (where the pill returns `null`), running a duplicate 500ms tick + 30s AFK poller alongside `FocusOSModule`.
2. Stopping a session from `GlobalMiniTimerPill` does not stop `ambientSynth`, leaving Brown/Pink/Rain audio playing after the timer finishes.

**File:** `src/components/common/GlobalMiniTimerPill.tsx`

1. Import `ambientSynth` near line 3:
```ts
import { ambientSynth } from '../../core/focus/ambientSynth';
```

2. Replace line 23:
```ts
  const metrics = useLiveFocusMetrics(showPill && activeRoute !== 'focus' ? active : null);
```

3. Inside `handleStop` (lines 41–47), stop ambient audio when the session finishes:
```ts
  const handleStop = async () => {
    const res = await finishSession();
    if (res.needsShortConfirm) {
      setActiveRoute('focus');
    } else if (res.session) {
      ambientSynth.stop();
    }
    setExpanded(false);
  };
```

---

## Fix 3 — Stop Ambient Audio on Vault Lock (`src/App.tsx`)

**Why:** Locking the vault wipes `useFocusStore` RAM, but `ambientSynth` continues playing audio on `LockScreen`.

**File:** `src/App.tsx`

1. Import `ambientSynth` near line 16:
```ts
import { ambientSynth } from './core/focus/ambientSynth';
```

2. Inside the `if (status !== 'unlocked')` block (lines 87–93), add `ambientSynth.stop();`:
```ts
    if (status !== 'unlocked') {
      useTaskStore.getState().resetInMemory();
      useHabitStore.getState().resetInMemory();
      useFocusStore.getState().resetInMemory();
      ambientSynth.stop();
      undoManager.clear();
      return;
    }
```

---

## Mandatory Hard Gate (Run Before Commit)

Run ONLY these 8 GB RAM-safe commands (NEVER `cargo build` or `./gradlew`):

```bash
npm run typecheck
npm run lint
npm run check:lines
npm test
npm run build
```

Commit & push:
```bash
git add -A
git commit -m "fix(focus): resolve Phase 04 QA blockers (trim modal key, preset dek persist, ambient sync & lock stop)"
git push origin main
```
