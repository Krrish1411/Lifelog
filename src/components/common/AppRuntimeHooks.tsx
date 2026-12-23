import { useEffect, useState } from 'react';
import { initAutoBackupLifecycleHooks } from '../../core/backup/rollingBackupService';
import { installShortcutListener } from '../../core/config/shortcutListener';
import {
  checkUpdatesAndNotices,
  type AvailableUpdateInfo,
  type DeveloperNotice,
} from '../../core/updates/updateService';
import { undoManager } from '../../core/undo/undoManager';
import { useFocusStore } from '../../stores/useFocusStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useUiStore, type OsModuleRoute } from '../../stores/useUiStore';
import { useVaultStore } from '../../stores/useVaultStore';
import { ShortcutCheatSheetModal } from './ShortcutCheatSheetModal';
import { UpdateAvailableModal } from './UpdateAvailableModal';
import { DeveloperNoticeModal } from './DeveloperNoticeModal';

const NAV_BY_ACTION: Record<string, OsModuleRoute> = {
  'nav.os_1': 'launcher',
  'nav.os_2': 'tasks',
  'nav.os_3': 'habits',
  'nav.os_4': 'focus',
  'nav.os_5': 'calendar',
  'nav.os_6': 'notes',
  'nav.os_7': 'review',
  'nav.os_8': 'reports',
};

export function AppRuntimeHooks() {
  const dek = useVaultStore((s) => s.dek);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const dismissedNoticeIds = useSettingsStore((s) => s.settings.dismissedNoticeIds);

  const [cheatSheetOpen, setCheatSheetOpen] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<AvailableUpdateInfo | null>(null);
  const [noticeInfo, setNoticeInfo] = useState<DeveloperNotice | null>(null);

  // Rolling auto-backup lifecycle hooks (strict Web anti-download guard inside service)
  useEffect(() => {
    return initAutoBackupLifecycleHooks(() => ({
      dek: useVaultStore.getState().dek,
      settings: useSettingsStore.getState().settings,
      header: useVaultStore.getState().header,
    }));
  }, []);

  // Global customizable keyboard shortcuts dispatcher
  useEffect(() => {
    return installShortcutListener({
      getBindings: () => useSettingsStore.getState().settings.shortcuts,
      onAction: (actionId) => {
        const ui = useUiStore.getState();
        if (actionId === 'global.command_palette') {
          ui.setCommandPaletteOpen(!ui.commandPaletteOpen);
        } else if (actionId === 'global.quick_capture') {
          ui.setActiveRoute('tasks');
          ui.setCommandPaletteOpen(true);
        } else if (actionId === 'global.privacy_blur') {
          ui.togglePrivacyBlurOverride();
        } else if (actionId === 'global.undo') {
          void undoManager.undo();
        } else if (actionId === 'global.redo') {
          void undoManager.redo();
        } else if (actionId === 'shortcuts.cheatsheet') {
          setCheatSheetOpen((v) => !v);
        } else if (actionId === 'notes.daily_note') {
          ui.setActiveRoute('notes');
        } else if (actionId === 'focus.toggle_pause') {
          const focus = useFocusStore.getState();
          if (focus.active?.phase === 'running' || focus.active?.phase === 'overtime') focus.pauseSession();
          else if (focus.active?.phase === 'paused') focus.resumeSession();
        } else if (NAV_BY_ACTION[actionId]) {
          ui.setActiveRoute(NAV_BY_ACTION[actionId]);
        }
      },
    });
  }, []);

  // Non-blocking 4,000ms post-boot update & developer notice check (12h cooldown)
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const s = useSettingsStore.getState().settings;
      if (!s.autoCheckUpdatesAndNotices) return;
      void checkUpdatesAndNotices({
        autoEnabled: s.autoCheckUpdatesAndNotices,
        lastCheckAt: s.lastUpdateCheckAt,
        skippedReleaseTag: s.skippedReleaseTag,
        dismissedNoticeIds: s.dismissedNoticeIds,
      }).then((res) => {
        if (cancelled || res.skippedByCooldown) return;
        void useSettingsStore.getState().updateSettings(
          { lastUpdateCheckAt: res.checkedAt },
          useVaultStore.getState().dek,
        );
        if (res.update) setUpdateInfo(res.update);
        else if (res.notice) setNoticeInfo(res.notice);
      });
    }, 4000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <>
      <ShortcutCheatSheetModal open={cheatSheetOpen} onClose={() => setCheatSheetOpen(false)} />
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
          void updateSettings(
            { dismissedNoticeIds: Array.from(new Set([...dismissedNoticeIds, id])) },
            dek,
          );
          setNoticeInfo(null);
        }}
      />
    </>
  );
}
