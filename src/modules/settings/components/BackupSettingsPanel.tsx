import { useState } from 'react';
import { Download, FolderOpen, KeyRound, Lock, ShieldAlert, Upload } from 'lucide-react';
import { useSettingsStore } from '../../../stores/useSettingsStore';
import { useVaultStore } from '../../../stores/useVaultStore';
import { useUiStore } from '../../../stores/useUiStore';
import { detectRuntimePlatform, getPlatformBridge } from '../../../platform/PlatformBridge';
import { clampRetentionCount, MAX_AUTO_BACKUP_LIMIT, MIN_AUTO_BACKUP_LIMIT, formatAutoBackupFilename } from '../../../core/backup/retentionConfig';
import { buildPlaintextSnapshot, encryptBackupEnvelope } from '../../../core/backup/backupCrypto';
import { exportHumanReadableZip } from '../../../core/backup/humanZipExport';
import { getLastBackupMeta, hasSessionBackupPassword, setSessionBackupPassword } from '../../../core/backup/rollingBackupService';
import { inspectBackupFile, type BackupInspectionResult } from '../../../core/backup/restoreEngine';
import { bytesToBase64, deriveKekFromPassword } from '../../../core/crypto/vaultCrypto';
import { putVaultHeader } from '../../../core/db/vaultDb';
import { BackupRestoreModal } from './BackupRestoreModal';

export function BackupSettingsPanel() {
  const settings = useSettingsStore((s) => s.settings);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const dek = useVaultStore((s) => s.dek);
  const header = useVaultStore((s) => s.header);
  const pushToast = useUiStore((s) => s.pushToast);

  const runtime = detectRuntimePlatform();
  const isDesktop = runtime === 'tauri';
  const [lastMeta] = useState(() => getLastBackupMeta());
  const [busy, setBusy] = useState(false);
  const [exportPw, setExportPw] = useState('');
  const [showEncPrompt, setShowEncPrompt] = useState(false);
  const [backupOnlyPw, setBackupOnlyPw] = useState('');
  const [restoreTarget, setRestoreTarget] = useState<{ name: string; inspection: BackupInspectionResult } | null>(null);

  const saveEncryptedExport = async (password: string) => {
    if (!dek) return;
    if (password.length < 4) {
      pushToast({ message: 'Backup password must be at least 4 characters.', tone: 'warning' });
      return;
    }
    setBusy(true);
    try {
      const snap = await buildPlaintextSnapshot(dek, settings, settings.autoBackupIncludeMedia);
      const env = await encryptBackupEnvelope(snap, password);
      const bridge = await getPlatformBridge();
      const name = formatAutoBackupFilename(new Date(), true);
      await bridge.files.saveManualFile(name, JSON.stringify(env, null, 2), 'application/octet-stream');
      setShowEncPrompt(false);
      setExportPw('');
      pushToast({ message: `Exported encrypted backup ${name}`, tone: 'success' });
    } catch (err) {
      pushToast({ message: err instanceof Error ? err.message : 'Encrypted export failed.', tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  const savePlaintextExport = async () => {
    if (!dek) return;
    setBusy(true);
    try {
      const snap = await buildPlaintextSnapshot(dek, settings, settings.autoBackupIncludeMedia);
      const bridge = await getPlatformBridge();
      const name = formatAutoBackupFilename(new Date(), false);
      await bridge.files.saveManualFile(name, JSON.stringify(snap, null, 2), 'application/json');
      pushToast({ message: `Exported unencrypted backup ${name}`, tone: 'warning' });
    } finally {
      setBusy(false);
    }
  };

  const saveHumanZip = async () => {
    if (!dek) return;
    setBusy(true);
    try {
      const name = await exportHumanReadableZip(dek);
      pushToast({ message: `Exported human-readable archive ${name}`, tone: 'success' });
    } finally {
      setBusy(false);
    }
  };

  const handlePickImport = async () => {
    const bridge = await getPlatformBridge();
    bridge.dialogs.beginSystemDialog();
    try {
      const picked = await bridge.files.pickImportFile(['.lifelog', '.json']);
      if (!picked) return;
      const inspection = inspectBackupFile(picked.text);
      if (!inspection.valid) {
        pushToast({ message: inspection.error ?? 'Invalid backup file.', tone: 'danger' });
        return;
      }
      setRestoreTarget({ name: picked.name, inspection });
    } finally {
      bridge.dialogs.endSystemDialog();
    }
  };

  const handlePickFolder = async () => {
    const bridge = await getPlatformBridge();
    bridge.dialogs.beginSystemDialog();
    try {
      const dir = await bridge.files.pickDesktopBackupDirectory();
      if (dir) await updateSettings({ desktopBackupFolderPath: dir }, dek);
    } finally {
      bridge.dialogs.endSystemDialog();
    }
  };

  const handleToggleBackupOnlyPw = async (enable: boolean) => {
    if (!header) return;
    if (!enable) {
      const next = { ...header, backupOnlyPasswordEnabled: false, backupOnlyKdf: undefined, backupOnlyVerifierB64: undefined, updatedAt: Date.now() };
      await putVaultHeader(next);
      useVaultStore.setState({ header: next });
      setSessionBackupPassword(null);
      pushToast({ message: 'Backup-only password removed. Auto-backups will save as plaintext .json.', tone: 'info' });
      return;
    }
    if (backupOnlyPw.length < 4) {
      pushToast({ message: 'Enter at least 4 characters for the backup-only password.', tone: 'warning' });
      return;
    }
    const { kdf } = await deriveKekFromPassword(backupOnlyPw);
    const verifier = bytesToBase64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${kdf.saltB64}:${backupOnlyPw}`))));
    const next = { ...header, backupOnlyPasswordEnabled: true, backupOnlyKdf: kdf, backupOnlyVerifierB64: verifier, updatedAt: Date.now() };
    await putVaultHeader(next);
    useVaultStore.setState({ header: next });
    setSessionBackupPassword(backupOnlyPw);
    setBackupOnlyPw('');
    pushToast({ message: 'Backup-only password enabled for rolling auto-backups.', tone: 'success' });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-sm font-semibold">Rolling Auto-Backup (Offline)</h2>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              Same-day rewrite (`LifeLog-AutoBackup-YYYY-MM-DD`). {runtime === 'web' ? 'On Web, automatic downloads are disabled to prevent popup spam — use Manual Export below.' : 'Automatically saved locally via native storage.'}
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium min-h-[36px]">
            <input type="checkbox" checked={settings.autoBackupEnabled} onChange={(e) => void updateSettings({ autoBackupEnabled: e.target.checked }, dek)} className="w-4 h-4 accent-[var(--accent)]" />
            <span>Enabled</span>
          </label>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 text-xs">
          <div className="space-y-1.5">
            <label className="flex items-center justify-between font-medium text-[var(--ink-secondary)]">
              <span>Retention Window</span>
              <span className="tabular-nums text-[var(--ink-primary)]">{clampRetentionCount(settings.autoBackupRetentionDays)} days</span>
            </label>
            <input
              type="range"
              min={MIN_AUTO_BACKUP_LIMIT}
              max={MAX_AUTO_BACKUP_LIMIT}
              value={clampRetentionCount(settings.autoBackupRetentionDays)}
              onChange={(e) => void updateSettings({ autoBackupRetentionDays: clampRetentionCount(Number(e.target.value)) }, dek)}
              className="w-full accent-[var(--accent)]"
            />
          </div>
          <label className="flex items-center justify-between rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-3 py-2 cursor-pointer">
            <span>Include Note Media Blobs</span>
            <input type="checkbox" checked={settings.autoBackupIncludeMedia} onChange={(e) => void updateSettings({ autoBackupIncludeMedia: e.target.checked }, dek)} className="w-4 h-4 accent-[var(--accent)]" />
          </label>
        </div>

        <div className="text-xs text-[var(--ink-muted)] flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)]">
          <span>
            Last Backup: {lastMeta ? `${lastMeta.filename} (${new Date(lastMeta.timestamp).toLocaleString()})` : 'Not saved yet'}
          </span>
          {hasSessionBackupPassword() && <span className="text-[var(--accent)] font-medium">Encrypted mode active</span>}
        </div>

        {isDesktop && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button type="button" onClick={() => void handlePickFolder()} className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-3 py-2 text-xs font-medium min-h-[40px]">
              <FolderOpen className="w-3.5 h-3.5" />
              <span>{settings.desktopBackupFolderPath ? 'Change Backup Folder' : 'Choose Backup Folder'}</span>
            </button>
            <button type="button" onClick={() => void getPlatformBridge().then((b) => b.files.openBackupFolder(settings.desktopBackupFolderPath))} className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-3 py-2 text-xs font-medium min-h-[40px]">
              <span>Open Backup Folder</span>
            </button>
            {settings.desktopBackupFolderPath && <span className="text-[11px] font-mono text-[var(--ink-muted)] truncate max-w-xs">{settings.desktopBackupFolderPath}</span>}
          </div>
        )}
      </div>

      {header?.protectionMode === 'os_keyring' && (
        <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 space-y-2.5 text-xs">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <KeyRound className="w-4 h-4 text-[var(--accent)]" />
            <span>Optional Backup-Only Password</span>
          </div>
          <p className="text-[var(--ink-muted)]">
            Without a vault password, auto-backups save as plaintext `.json` so you can restore effortlessly on a new device. Enable a backup-only password below to encrypt backups as `.lifelog` instead.
          </p>
          {header.backupOnlyPasswordEnabled ? (
            <button type="button" onClick={() => void handleToggleBackupOnlyPw(false)} className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-3 py-2 font-medium min-h-[38px]">
              Disable Backup-Only Password
            </button>
          ) : (
            <div className="flex flex-wrap gap-2">
              <input type="password" value={backupOnlyPw} onChange={(e) => setBackupOnlyPw(e.target.value)} placeholder="Backup-only password (min 4 chars)" className="flex-1 min-w-[180px] rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 outline-none" />
              <button type="button" onClick={() => void handleToggleBackupOnlyPw(true)} className="rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-3.5 py-2 font-medium min-h-[38px]">
                Enable Encryption
              </button>
            </div>
          )}
        </div>
      )}

      <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-3">
        <h2 className="text-sm font-semibold">Manual Export & Restore</h2>
        <div className="grid sm:grid-cols-3 gap-2">
          <button type="button" disabled={busy} onClick={() => setShowEncPrompt((v) => !v)} className="flex flex-col items-start gap-1 rounded-[var(--radius-input)] border border-[var(--accent)]/40 bg-[var(--accent-soft)] p-3 text-left text-xs tactile-press min-h-[44px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--accent)]"><Lock className="w-3.5 h-3.5" /> Encrypted .lifelog</span>
            <span className="text-[var(--ink-muted)]">AES-256-GCM password locked</span>
          </button>
          <button type="button" disabled={busy} onClick={() => void savePlaintextExport()} className="flex flex-col items-start gap-1 rounded-[var(--radius-input)] border border-[var(--status-warning)]/40 bg-[var(--surface-2)] p-3 text-left text-xs tactile-press min-h-[44px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--status-warning)]"><ShieldAlert className="w-3.5 h-3.5" /> Plaintext .json</span>
            <span className="text-[var(--ink-muted)]">Warning: readable without password</span>
          </button>
          <button type="button" disabled={busy} onClick={() => void saveHumanZip()} className="flex flex-col items-start gap-1 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3 text-left text-xs tactile-press min-h-[44px]">
            <span className="inline-flex items-center gap-1.5 font-semibold"><Download className="w-3.5 h-3.5" /> Portable .zip</span>
            <span className="text-[var(--ink-muted)]">Notes .md + CSV spreadsheets</span>
          </button>
        </div>

        {showEncPrompt && (
          <div className="flex flex-wrap gap-2 pt-1">
            <input type="password" value={exportPw} onChange={(e) => setExportPw(e.target.value)} placeholder="Password for .lifelog export (min 4 chars)" className="flex-1 min-w-[200px] rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 text-xs outline-none" />
            <button type="button" disabled={busy} onClick={() => void saveEncryptedExport(exportPw)} className="rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-4 py-2 text-xs font-semibold min-h-[38px]">
              Export .lifelog
            </button>
          </div>
        )}

        <div className="pt-2 border-t border-[var(--border-subtle)]">
          <button type="button" onClick={() => void handlePickImport()} className="inline-flex items-center gap-2 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-4 py-2.5 text-xs font-semibold tactile-press min-h-[44px]">
            <Upload className="w-4 h-4 text-[var(--accent)]" />
            <span>Import & Restore Backup (.lifelog / .json)</span>
          </button>
        </div>
      </div>

      {restoreTarget && (
        <BackupRestoreModal
          filename={restoreTarget.name}
          inspection={restoreTarget.inspection}
          onClose={() => setRestoreTarget(null)}
        />
      )}
    </div>
  );
}
