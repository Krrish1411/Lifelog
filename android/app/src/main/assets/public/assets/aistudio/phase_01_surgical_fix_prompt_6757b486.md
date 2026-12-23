# Phase 01 QA Blocker — Zero-Guesswork Surgical Fix Prompt (Helium)

You are **Helium** executing a surgical **Phase 01 QA Blocker Fix Pass** on `krrish1411/Lifelog`.
Read `AGENTS.md`, `memory/DO_NOT_BREAK.md`, and ONLY the files listed below. Do NOT start Phase 02. Keep every edited `.ts`/`.tsx` file under the 300-line soft / 350-line hard cap (`npm run check:lines`).

---

## Fix 1: Shared Dialog Guard in Platform Adapters

1. Edit `src/platform/webAdapter.ts`:
   - Change signature at line 5 to:
     ```ts
     export function createWebAdapter(sharedDialogs = createDialogGuard()): PlatformBridge
     ```
   - Replace `const dialogs = createDialogGuard();` (line 6) with `const dialogs = sharedDialogs;`.
2. Edit `src/platform/tauriAdapter.ts` (lines 16–17):
   - Create `const dialogs = createDialogGuard();` first, then `const fallback = createWebAdapter(dialogs);`.
3. Edit `src/platform/capacitorAdapter.ts` (lines 6–7):
   - Create `const dialogs = createDialogGuard();` first, then `const fallback = createWebAdapter(dialogs);`.

---

## Fix 2: Recovery Phrase Gate + DEK Re-Wrap Password Upgrade/Downgrade + Safe Lock (`src/stores/useVaultStore.ts`)

Update `src/stores/useVaultStore.ts`:

1. Add to `VaultState`:
   ```ts
   pendingRecoveryPhrase: string | null;
   acknowledgeRecoveryPhrase: () => void;
   setOrChangePassword: (newPassword: string, includeRecovery: boolean) => Promise<string | null>;
   removePassword: () => Promise<void>;
   ```
2. Initialize `pendingRecoveryPhrase: null` in the store.
3. In `createVaultWithPassword(password, includeRecovery)` (line 96):
   - If `recoveryPhrase` is non-null:
     ```ts
     set({ status: 'onboarding', header, dek, pendingRecoveryPhrase: recoveryPhrase, error: null });
     ```
   - Otherwise:
     ```ts
     set({ status: 'unlocked', header, dek, pendingRecoveryPhrase: null, error: null });
     ```
4. Implement `acknowledgeRecoveryPhrase()`:
   ```ts
   acknowledgeRecoveryPhrase() {
     set({ status: 'unlocked', pendingRecoveryPhrase: null, error: null });
   },
   ```
5. Implement `setOrChangePassword(newPassword, includeRecovery)`:
   - Require active `dek` and `header` (throw if null).
   - Derive new KEK via `deriveKekFromPassword(newPassword)` and `wrapDek(dek, kek)`.
   - If `includeRecovery`, generate a new 24-word phrase via `generateRecoveryPhrase24()`, derive recovery KEK on `normalizeRecoveryPhrase(phrase)`, and wrap `dek`; else set `recoveryKdf: undefined` and `recoveryWrappedDek: undefined`.
   - Build updated `VaultHeaderRecord` (`protectionMode: 'password'`, `biometricEnabled: false`, `updatedAt: Date.now()`) and persist via `putVaultHeader(nextHeader)`.
   - Clear keyring and biometric secrets:
     ```ts
     const bridge = await getPlatformBridge();
     await bridge.keyring.deleteDek(header.vaultId);
     await bridge.biometrics.clearBiometricSecret();
     ```
   - Update store `set({ header: nextHeader, error: null })` and return `recoveryPhrase`.
6. Implement `removePassword()`:
   - Require active `dek` and `header` (throw if null).
   - Export `dekB64 = await exportDekBase64(dek)`, save via `bridge.keyring.saveDek(header.vaultId, dekB64)`, and call `bridge.biometrics.clearBiometricSecret()`.
   - Persist `VaultHeaderRecord` with `protectionMode: 'os_keyring'`, `passwordKdf: undefined`, `passwordWrappedDek: undefined`, `recoveryKdf: undefined`, `recoveryWrappedDek: undefined`, `biometricEnabled: false`, `updatedAt: Date.now()`.
   - Update store `set({ header: nextHeader, error: null })`.
7. Guard `lock(reason = 'manual')` (line 172):
   - If `get().header?.protectionMode !== 'password'`, return immediately without locking (prevents trapping `os_keyring` users on `LockScreen`).

---

## Fix 3: Wire Recovery Phrase State in `src/modules/onboarding/OnboardingWizard.tsx`

1. Replace local `recoveryPhrase` state (line 13) with:
   ```ts
   const pendingRecoveryPhrase = useVaultStore((s) => s.pendingRecoveryPhrase);
   const acknowledgeRecovery = useVaultStore((s) => s.acknowledgeRecoveryPhrase);
   ```
2. In `handleFinish()` (lines 25–30), call `await createWithPassword(password, includeRecovery);` directly (no local `setRecoveryPhrase`).
3. Render the 24-word recovery screen when `pendingRecoveryPhrase` is non-null, and wire the confirm button's `onClick` to `acknowledgeRecovery`.

---

## Fix 4: Inactivity Auto-Lock Timer in `src/App.tsx`

In `src/App.tsx`, add a `useEffect` that runs when `status === 'unlocked'`, `header?.protectionMode === 'password'`, and `settings.autoLockMinutes >= 0`:

- Track `lastActivity` via passive listeners on `pointerdown`, `keydown`, and `touchstart`.
- If `settings.autoLockMinutes === 0`: listen to `document.visibilitychange`; when `document.hidden === true`, check `!(await getPlatformBridge()).dialogs.isSystemDialogOpen()` before calling `lock('background')`.
- If `settings.autoLockMinutes > 0`: run a 15-second `setInterval`; when `Date.now() - lastActivity >= settings.autoLockMinutes * 60_000`, check `!(await getPlatformBridge()).dialogs.isSystemDialogOpen()` before calling `lock('timeout')`.
- Clean up all listeners and timers on unmount/dependency change.

---

## Fix 5: Settings Security Tab (Add/Change/Remove Password) & Safe Lock Buttons

1. Create `src/modules/settings/SecuritySettingsTab.tsx` (<= 160 lines) containing:
   - Protection mode status badge (`Master Password (AES-256)` vs `OS Keyring (No Lock Screen)`).
   - Auto-lock timer `<select>` (disabled with helper note when `protectionMode !== 'password'`).
   - **Add / Change Master Password** form (min 6 chars + confirm field + optional 24-word recovery checkbox; displays newly generated 24-word recovery phrase box when returned).
   - **Remove Password** action using `<HoldToConfirmButton label="Hold to Remove Password" ... />` when `protectionMode === 'password'`.
   - **Lock Vault Now** button rendered ONLY when `header?.protectionMode === 'password'`.
2. Replace the inline `{tab === 'security' && (...)}` block in `src/modules/settings/SettingsModule.tsx` (lines 224–257) with `<SecuritySettingsTab />`.
3. In `src/ui/shells/LauncherGridShell.tsx`, `src/ui/shells/SidebarStudioShell.tsx`, and `src/ui/shells/CompactMobileShell.tsx`: hide the Lock button whenever `header?.protectionMode !== 'password'`.

---

## Fix 6: Mobile Navigation & OS App Drawer (`src/ui/shells/CompactMobileShell.tsx`)

Update `src/ui/shells/CompactMobileShell.tsx` (keep <= 120 lines):

1. Add `const [drawerOpen, setDrawerOpen] = useState(false);`.
2. In the top `<header>`, add a `min-w-[44px] min-h-[44px]` Settings icon button (`onClick={() => setActiveRoute('settings')}`).
3. In the fixed bottom `<nav>`, render `visibleNav.filter((i) => i.route !== 'settings').slice(0, 4)` PLUS a 5th `min-w-[44px] min-h-[44px]` **"Apps"** (`LayoutGrid`) button toggling `drawerOpen`.
4. When `drawerOpen` is true, render a `fixed inset-0 z-40` backdrop + bottom sheet (`max-h-[96%]`, NO `dvh`, NO nested `overflow-y-auto`) listing ALL `visibleNav` items in a 3-column grid (`min-h-[44px]` tiles) that navigate and close the drawer on tap.

---

## Fix 7: Unit Tests & Memory Sync

1. Add `src/stores/__tests__/useVaultStore.test.ts` verifying:
   - `createVaultWithPassword(..., true)` keeps `status === 'onboarding'` with `pendingRecoveryPhrase` until `acknowledgeRecoveryPhrase()` transitions to `'unlocked'`.
   - `setOrChangePassword` and `removePassword` re-wrap ONLY the DEK while a previously encrypted `tasks` record decrypts identically.
   - `lock()` is a no-op when `protectionMode === 'os_keyring'`.
2. Update `memory/PROJECT_MAP.md` with actual Phase 01 `src/` folders (`src/core/utils/`, `src/modules/onboarding/`, `src/modules/vault/`, `src/modules/placeholder/`, `scripts/check-lines.mjs`) and append a concise fix entry to `memory/CHANGELOG.md`.

---

## Hard Gate (MUST PASS BEFORE COMMIT — NO `cargo` or `gradlew`)

```bash
npm run typecheck && npm run lint && npm run check:lines && npm test && npm run build && npm run build:tauri
```

Commit locally as:
```text
fix(phase-01): resolve QA blockers (recovery gate, password re-wrap, auto-lock, mobile drawer, dialog guard)
```
Then **STOP** without running `git push`.
