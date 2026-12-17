import { useState } from "react";
import { CheckCircle2, Database, Lock, RefreshCw, ShieldCheck, WifiOff } from "lucide-react";
import { useApp } from "../../store";
import { disableVaultMasterPassword, setVaultMasterPassword } from "../../db/database";
import { isNative } from "../../utils/native";
import { Btn, TextInput, Toggle, cn } from "../../components/ui";
import type { PatchSettingsFn, RenderSectionFn } from "./shared";

export function SecurityTab({
  section,
  patch,
  vaultHasMasterPw,
  setVaultHasMasterPw,
  updateChecking,
  checkForUpdates,
}: {
  section: RenderSectionFn;
  patch: PatchSettingsFn;
  vaultHasMasterPw: boolean;
  setVaultHasMasterPw: (v: boolean) => void;
  updateChecking: boolean;
  checkForUpdates: () => void;
}) {
  const app = useApp();
  const { state, set, toast, confirm } = app;
  const s = state.settings;

  const [masterPw1, setMasterPw1] = useState("");
  const [masterPw2, setMasterPw2] = useState("");
  const [masterPwBusy, setMasterPwBusy] = useState(false);
  const [masterPwErr, setMasterPwErr] = useState("");

  return (
    <>
      {section(
        "Vault Health & Security Status",
        "Zero-cloud verification dashboard — inspect your encryption, storage engine, and network privacy posture.",
        (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="flex items-center justify-between rounded-xl border p-3" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <Lock size={15} style={{ color: vaultHasMasterPw ? "var(--ok)" : "var(--warn)" }} />
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-bold">Master Password</div>
                    <div className="text-[10.5px] font-semibold truncate" style={{ color: "var(--mut)" }}>
                      {vaultHasMasterPw ? "PBKDF2 key required on unlock" : "Device-key auto-unlock"}
                    </div>
                  </div>
                </div>
                <span className="chip !py-0.5 text-[10px] font-bold shrink-0" style={{ color: vaultHasMasterPw ? "var(--ok)" : "var(--warn)" }}>
                  {vaultHasMasterPw ? "Active" : "Not Set"}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border p-3" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <ShieldCheck size={15} style={{ color: "var(--ok)" }} />
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-bold">Vault Encryption</div>
                    <div className="text-[10.5px] font-semibold truncate" style={{ color: "var(--mut)" }}>
                      Web Crypto zero-knowledge cipher
                    </div>
                  </div>
                </div>
                <span className="chip !py-0.5 text-[10px] font-mono font-bold shrink-0" style={{ color: "var(--ok)" }}>
                  AES-256-GCM
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border p-3" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <Database size={15} style={{ color: "var(--accent)" }} />
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-bold">Local Database Engine</div>
                    <div className="text-[10.5px] font-semibold truncate" style={{ color: "var(--mut)" }}>
                      {isNative ? "Android Native SQLite" : "Browser SQLite WASM + OPFS/IDB"}
                    </div>
                  </div>
                </div>
                <span className="chip !py-0.5 text-[10px] font-mono font-bold shrink-0" style={{ color: "var(--accent)" }}>
                  {isNative ? "Native SQLite" : "SQLite WASM"}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border p-3" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <WifiOff size={15} style={{ color: s.autoCheckUpdates ? "var(--warn)" : "var(--ok)" }} />
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-bold">Auto-Update Ping</div>
                    <div className="text-[10.5px] font-semibold truncate" style={{ color: "var(--mut)" }}>
                      {s.autoCheckUpdates ? "Daily GitHub release check enabled" : "Zero-Cloud (No background pings)"}
                    </div>
                  </div>
                </div>
                <span className="chip !py-0.5 text-[10px] font-bold shrink-0" style={{ color: s.autoCheckUpdates ? "var(--warn)" : "var(--ok)" }}>
                  {s.autoCheckUpdates ? "Opt-In On" : "Off"}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3 py-2.5" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 size={14} style={{ color: "var(--ok)" }} className="shrink-0" />
                <span className="text-[12px] font-semibold">
                  Allow opt-in daily update check (GitHub Releases)
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Toggle
                  checked={s.autoCheckUpdates === true}
                  onChange={(v) => patch({ autoCheckUpdates: v })}
                />
                <Btn
                  variant="soft"
                  size="sm"
                  disabled={updateChecking}
                  onClick={checkForUpdates}
                >
                  <RefreshCw size={12} className={cn(updateChecking && "animate-spin")} />
                  {updateChecking ? "Checking..." : "Check for Updates"}
                </Btn>
              </div>
            </div>
          </div>
        ),
        true
      )}

      {section(
        "Master Password & Vault Lock",
        "Protect your encrypted SQLite vault with a password derived via PBKDF2-HMAC-SHA256 (600,000 iterations). Unlocked key stays in RAM only.",
        (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-[13px] font-bold">
                  <Lock size={14} style={{ color: vaultHasMasterPw ? "var(--ok)" : "var(--mut)" }} />
                  <span>{vaultHasMasterPw ? "Master Password Active" : "Device-Key Encryption Only"}</span>
                </div>
                <div className="text-[11px] font-semibold" style={{ color: "var(--mut)" }}>
                  {vaultHasMasterPw
                    ? "Vault requires your Master Password on every fresh reload or unlock."
                    : "Enable a Master Password to require authentication on startup and keep keys out of local storage."}
                </div>
              </div>
              {vaultHasMasterPw && (
                <div className="flex items-center gap-2">
                  <Btn size="sm" variant="primary" onClick={() => app.lockVault()}>
                    <Lock size={12} /> Lock Now
                  </Btn>
                  <Btn
                    size="sm"
                    variant="danger"
                    disabled={masterPwBusy}
                    onClick={async () => {
                      const ok = await confirm({
                        title: "Remove Master Password?",
                        body: "Your vault will be re-encrypted with the local device key so it opens automatically without a password.",
                        confirmLabel: "Remove Password",
                        danger: true,
                      });
                      if (!ok) return;
                      setMasterPwBusy(true);
                      try {
                        const next = await disableVaultMasterPassword(state);
                        if (next) set(() => next);
                        setVaultHasMasterPw(false);
                        toast("Master Password removed", "ok");
                      } catch (e) {
                        toast("Failed removing Master Password: " + String(e), "err");
                      } finally {
                        setMasterPwBusy(false);
                      }
                    }}
                  >
                    Disable
                  </Btn>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <TextInput
                type="password"
                value={masterPw1}
                onChange={(e) => {
                  setMasterPw1(e.target.value);
                  setMasterPwErr("");
                }}
                placeholder={vaultHasMasterPw ? "New master password (min 6 chars)" : "Set master password (min 6 chars)"}
              />
              <TextInput
                type="password"
                value={masterPw2}
                onChange={(e) => {
                  setMasterPw2(e.target.value);
                  setMasterPwErr("");
                }}
                placeholder="Confirm master password"
              />
            </div>
            {masterPwErr && (
              <div className="text-[11.5px] font-bold" style={{ color: "var(--danger)" }}>
                {masterPwErr}
              </div>
            )}
            <div className="flex items-center gap-2">
              <Btn
                variant="primary"
                size="sm"
                disabled={masterPwBusy}
                onClick={async () => {
                  if (masterPw1.length < 6) {
                    setMasterPwErr("Master password must be at least 6 characters.");
                    return;
                  }
                  if (masterPw1 !== masterPw2) {
                    setMasterPwErr("Passwords do not match.");
                    return;
                  }
                  setMasterPwBusy(true);
                  setMasterPwErr("");
                  try {
                    const nextState = await setVaultMasterPassword(masterPw1, state);
                    if (nextState) set(() => nextState);
                    setVaultHasMasterPw(true);
                    setMasterPw1("");
                    setMasterPw2("");
                    toast(
                      vaultHasMasterPw
                        ? "Master Password updated and vault re-encrypted"
                        : "Master Password enabled — required on next reload",
                      "ok"
                    );
                  } catch (e) {
                    setMasterPwErr(String(e));
                  } finally {
                    setMasterPwBusy(false);
                  }
                }}
              >
                <Lock size={12} /> {masterPwBusy ? "Encrypting vault…" : vaultHasMasterPw ? "Change Master Password" : "Enable Master Password"}
              </Btn>
            </div>
          </div>
        ),
        true
      )}

      {section(
        "Network Calls Audit",
        "Complete transparency report of every external URL LifeLog can ever contact.",
        (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-emerald-500 font-bold text-[13px]">
                <ShieldCheck size={16} />
                <span>0 Hidden Cloud Calls</span>
              </div>
              <span className="chip !py-0.5 text-[10.5px] font-mono text-emerald-500 border-emerald-500/30">
                Strict CSP Enforced
              </span>
            </div>

            <div className="grid gap-2">
              <div className="rounded-xl border p-3" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-bold">1. E2EE Device Sync (Optional · Off by default)</span>
                  <span className="font-mono text-[10.5px] text-[var(--mut)]">ntfy.sh / ntfy.envs.net</span>
                </div>
                <p className="mt-1 text-[11.5px] text-[var(--mut)]">
                  Only encrypted payloads &amp; ECDH public keys when Relay Sync mode is selected.{" "}
                  <strong className="text-[var(--text)]">0 calls</strong> in Same-WiFi LAN or Off mode.
                </p>
              </div>

              <div className="rounded-xl border p-3" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[12.5px] font-bold">2. Update Checker (Opt-in · Max 1×/day)</span>
                  <span className="font-mono text-[10.5px] text-[var(--mut)]">
                    raw.githubusercontent.com/Krrish1411/Lifelog-Releases/main/version.json
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] text-[var(--mut)]">
                  &lt; 1 KB JSON check (fallback: <span className="font-mono">krrish1411.github.io/Lifelog-Releases/version.json</span>).
                </p>
              </div>

              <div className="rounded-xl border p-3" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[12.5px] font-bold">3. Developer Notice (Opt-in · Max 1×/day)</span>
                  <span className="font-mono text-[10.5px] text-[var(--mut)]">
                    raw.githubusercontent.com/Krrish1411/Lifelog-Releases/main/notice.json
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] text-[var(--mut)]">
                  &lt; 1 KB announcement JSON (fallback: <span className="font-mono">krrish1411.github.io/Lifelog-Releases/notice.json</span>).
                </p>
              </div>
            </div>

            <div className="text-[11.5px] font-semibold italic text-[var(--mut)]">
              Zero analytics, zero crash reporting, zero remote fonts/CDNs, zero account logins, zero cloud database.
            </div>
          </div>
        ),
        true,
        undefined,
        false,
        "0 Hidden Cloud Calls"
      )}
    </>
  );
}
