import { useState } from 'react';
import { Database, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { APP_VERSION } from '../../../core/backup/retentionConfig';
import { checkUpdatesAndNotices, type AvailableUpdateInfo, type DeveloperNotice } from '../../../core/updates/updateService';
import { clearSampleWorkspace, loadSampleWorkspace } from '../../../core/demo/sampleWorkspaceService';
import { useSettingsStore } from '../../../stores/useSettingsStore';
import { useVaultStore } from '../../../stores/useVaultStore';
import { useUiStore } from '../../../stores/useUiStore';
import { useTaskStore } from '../../../stores/useTaskStore';
import { useHabitStore } from '../../../stores/useHabitStore';
import { useFocusStore } from '../../../stores/useFocusStore';
import { useCalendarStore } from '../../../stores/useCalendarStore';
import { useNoteStore } from '../../../stores/useNoteStore';
import { useReviewStore } from '../../../stores/useReviewStore';
import { useLifeLogStore } from '../../../stores/useLifeLogStore';
import { UpdateAvailableModal } from '../../../components/common/UpdateAvailableModal';
import { DeveloperNoticeModal } from '../../../components/common/DeveloperNoticeModal';

async function reloadStores(dek: CryptoKey): Promise<void> {
  await Promise.all([
    useTaskStore.getState().hydrate(dek),
    useHabitStore.getState().hydrate(dek),
    useFocusStore.getState().hydrate(dek),
    useCalendarStore.getState().hydrate(dek),
    useNoteStore.getState().hydrate(dek),
    useReviewStore.getState().hydrate(dek),
    useLifeLogStore.getState().hydrate(dek),
  ]);
}

export function AboutUpdatesPanel() {
  const settings = useSettingsStore((s) => s.settings);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const dek = useVaultStore((s) => s.dek);
  const pushToast = useUiStore((s) => s.pushToast);

  const [checking, setChecking] = useState(false);
  const [busyDemo, setBusyDemo] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<AvailableUpdateInfo | null>(null);
  const [noticeInfo, setNoticeInfo] = useState<DeveloperNotice | null>(null);

  const handleCheckNow = async () => {
    setChecking(true);
    try {
      const res = await checkUpdatesAndNotices({
        autoEnabled: settings.autoCheckUpdatesAndNotices,
        lastCheckAt: settings.lastUpdateCheckAt,
        skippedReleaseTag: null,
        dismissedNoticeIds: settings.dismissedNoticeIds,
        force: true,
      });
      await updateSettings({ lastUpdateCheckAt: res.checkedAt }, dek);
      if (res.update) setUpdateInfo(res.update);
      else if (res.notice) setNoticeInfo(res.notice);
      else pushToast({ message: `You are up to date (v${APP_VERSION}).`, tone: 'success' });
    } finally {
      setChecking(false);
    }
  };

  const handleLoadDemo = async () => {
    if (!dek) return;
    setBusyDemo(true);
    try {
      const count = await loadSampleWorkspace(dek);
      await reloadStores(dek);
      pushToast({ message: `Loaded ${count} sample records across all OS modules.`, tone: 'success' });
    } finally {
      setBusyDemo(false);
    }
  };

  const handleClearDemo = async () => {
    if (!dek) return;
    setBusyDemo(true);
    try {
      const removed = await clearSampleWorkspace(dek);
      await reloadStores(dek);
      pushToast({ message: `Cleared ${removed} sample records. Your personal data is untouched.`, tone: 'info' });
    } finally {
      setBusyDemo(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-4">
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div>
            <h2 className="text-sm font-semibold">LifeLog OS v{APP_VERSION}</h2>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              100% Local-First & Encrypted Personal OS • `krrish1411/Lifelog`
            </p>
          </div>
          <button
            type="button"
            disabled={checking}
            onClick={() => void handleCheckNow()}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-3.5 py-2 text-xs font-semibold disabled:opacity-50 min-h-[38px]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? 'Checking...' : 'Check Now'}</span>
          </button>
        </div>

        <label className="flex items-center justify-between gap-3 rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-xs cursor-pointer">
          <div>
            <div className="font-medium text-[var(--ink-primary)]">Auto-check Updates & Notices (12h cache)</div>
            <div className="text-[var(--ink-muted)]">
              Last checked: {settings.lastUpdateCheckAt ? new Date(settings.lastUpdateCheckAt).toLocaleString() : 'Never'}
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.autoCheckUpdatesAndNotices}
            onChange={(e) => void updateSettings({ autoCheckUpdatesAndNotices: e.target.checked }, dek)}
            className="w-4 h-4 accent-[var(--accent)] shrink-0"
          />
        </label>

        <div className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3.5 flex items-start gap-2.5 text-xs text-[var(--ink-secondary)]">
          <ShieldCheck className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
          <p>
            <strong>* Offline Transparency Disclosure:</strong> LifeLog OS sends zero analytics, zero crash reports, and zero personal data over the internet. The only optional network request is this 12-hour read-only check to GitHub Releases (`api.github.com/repos/krrish1411/Lifelog/releases/latest`) and static notices (`krrish1411.github.io/Lifelog/notice.json`). Turn off the toggle above to run 100% air-gapped.
          </p>
        </div>
      </div>

      <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-3">
        <h3 className="text-sm font-semibold">Sample Workspace</h3>
        <p className="text-xs text-[var(--ink-muted)]">
          Explore 14 days of realistic tasks, habits, focus sessions, notes, reviews, and life logs. Sample items are tagged separately and can be removed in one click without touching your real data.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busyDemo} onClick={() => void handleLoadDemo()} className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3.5 py-2 text-xs font-medium min-h-[40px]">
            <Database className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Load Sample Workspace</span>
          </button>
          <button type="button" disabled={busyDemo} onClick={() => void handleClearDemo()} className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--status-danger)] min-h-[40px]">
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Sample Data</span>
          </button>
        </div>
      </div>

      <UpdateAvailableModal
        update={updateInfo}
        onClose={() => setUpdateInfo(null)}
        onSkipVersion={(tag) => {
          void updateSettings({ skippedReleaseTag: tag }, dek);
          setUpdateInfo(null);
        }}
      />
      <DeveloperNoticeModal
        notice={noticeInfo}
        onDismiss={(id) => {
          void updateSettings({ dismissedNoticeIds: Array.from(new Set([...settings.dismissedNoticeIds, id])) }, dek);
          setNoticeInfo(null);
        }}
      />
    </div>
  );
}
