import React, { Suspense, useEffect } from 'react';
import { useCalendarStore } from './stores/useCalendarStore';
import { useFocusStore } from './stores/useFocusStore';
import { useHabitStore } from './stores/useHabitStore';
import { useLifeLogStore } from './stores/useLifeLogStore';
import { useNoteStore } from './stores/useNoteStore';
import { useReviewStore } from './stores/useReviewStore';
import { useSettingsStore } from './stores/useSettingsStore';
import { useTaskStore } from './stores/useTaskStore';
import { useUiStore } from './stores/useUiStore';
import { useVaultStore } from './stores/useVaultStore';
import { applyThemeAttributes } from './ui/themes/themeRegistry';
import { applyAccentTokens } from './ui/accents/accentEngine';
import { applyTypographyTokens } from './ui/typography/typographyEngine';
import { ShellRouter } from './ui/shells/ShellRouter';
import { ToastHost } from './components/common/ToastHost';
import { CommandPaletteModal } from './components/common/CommandPaletteModal';
import { AppRuntimeHooks } from './components/common/AppRuntimeHooks';
import { getPlatformBridge } from './platform/PlatformBridge';
import { initAutoBackupLifecycleHooks } from './core/backup/rollingBackupService';
import { initOrchestrator } from './core/events/orchestrator';
import { ambientSynth } from './core/focus/ambientSynth';
import { undoManager } from './core/undo/undoManager';

const OnboardingWizard = React.lazy(() =>
  import('./modules/onboarding/OnboardingWizard').then((m) => ({
    default: m.OnboardingWizard,
  })),
);
const LockScreen = React.lazy(() =>
  import('./modules/vault/LockScreen').then((m) => ({ default: m.LockScreen })),
);
const LauncherHome = React.lazy(() =>
  import('./modules/launcher/LauncherHome').then((m) => ({ default: m.LauncherHome })),
);
const SettingsModule = React.lazy(() =>
  import('./modules/settings/SettingsModule').then((m) => ({
    default: m.SettingsModule,
  })),
);
const TaskOSModule = React.lazy(() =>
  import('./modules/tasks/TaskOSModule').then((m) => ({
    default: m.TaskOSModule,
  })),
);
const HabitOSModule = React.lazy(() =>
  import('./modules/habits/HabitOSModule').then((m) => ({
    default: m.HabitOSModule,
  })),
);
const FocusOSModule = React.lazy(() =>
  import('./modules/focus/FocusOSModule').then((m) => ({
    default: m.FocusOSModule,
  })),
);
const CalendarOSModule = React.lazy(() =>
  import('./modules/calendar/CalendarOSModule').then((m) => ({
    default: m.CalendarOSModule,
  })),
);
const NotesOSModule = React.lazy(() =>
  import('./modules/notes/NotesOSModule').then((m) => ({
    default: m.NotesOSModule,
  })),
);
const ReviewOSModule = React.lazy(() =>
  import('./modules/review/ReviewOSModule').then((m) => ({
    default: m.ReviewOSModule,
  })),
);
const LifeLogOSModule = React.lazy(() =>
  import('./modules/lifelog/LifeLogOSModule').then((m) => ({
    default: m.LifeLogOSModule,
  })),
);
const ReportsOSModule = React.lazy(() =>
  import('./modules/reports/ReportsOSModule').then((m) => ({
    default: m.ReportsOSModule,
  })),
);

function RouteFallback() {
  return (
    <div className="p-6 text-sm text-[var(--ink-muted)]">Loading module...</div>
  );
}

export function App() {
  const status = useVaultStore((s) => s.status);
  const header = useVaultStore((s) => s.header);
  const initialize = useVaultStore((s) => s.initialize);
  const lock = useVaultStore((s) => s.lock);
  const activeRoute = useUiStore((s) => s.activeRoute);
  const settings = useSettingsStore((s) => s.settings);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useEffect(() => {
    return initAutoBackupLifecycleHooks(() => ({
      dek: useVaultStore.getState().dek,
      settings: useSettingsStore.getState().settings,
      header: useVaultStore.getState().header,
    }));
  }, []);

  useEffect(() => {
    applyThemeAttributes({
      theme: settings.visualTheme,
      colorMode: settings.colorMode,
      motionLevel: settings.motionLevel,
      density: settings.density,
    });
  }, [settings.visualTheme, settings.colorMode, settings.motionLevel, settings.density]);

  useEffect(() => {
    applyAccentTokens(settings.accentHex);
  }, [settings.accentHex]);

  useEffect(() => {
    applyTypographyTokens(settings.fontFamily, settings.fontSizePx, settings.customFontName);
  }, [settings.fontFamily, settings.fontSizePx, settings.customFontName]);

  useEffect(() => {
    if (status !== 'unlocked') {
      useTaskStore.getState().resetInMemory();
      useHabitStore.getState().resetInMemory();
      useFocusStore.getState().resetInMemory();
      useCalendarStore.getState().resetInMemory();
      useNoteStore.getState().resetInMemory();
      useReviewStore.getState().resetInMemory();
      useLifeLogStore.getState().resetInMemory();
      ambientSynth.stop();
      undoManager.clear();
      return;
    }
    const dek = useVaultStore.getState().dek;
    if (dek && !useTaskStore.getState().hydrated) {
      void useTaskStore.getState().hydrate(dek);
    }
    if (dek && !useHabitStore.getState().hydrated) {
      void useHabitStore.getState().hydrate(dek);
    }
    if (dek && !useFocusStore.getState().hydrated) {
      void useFocusStore.getState().hydrate(dek);
    }
    if (dek && !useCalendarStore.getState().hydrated) {
      void useCalendarStore.getState().hydrate(dek);
    }
    if (dek && !useNoteStore.getState().hydrated) {
      void useNoteStore.getState().hydrate(dek);
    }
    if (dek && !useReviewStore.getState().hydrated) {
      void useReviewStore.getState().hydrate(dek);
    }
    if (dek && !useLifeLogStore.getState().hydrated) {
      void useLifeLogStore.getState().hydrate(dek);
    }
    const stopOrchestrator = initOrchestrator(() => useVaultStore.getState().dek);
    return () => {
      stopOrchestrator();
    };
  }, [status]);

  useEffect(() => {
    if (
      status !== 'unlocked' ||
      header?.protectionMode !== 'password' ||
      settings.autoLockMinutes < 0
    ) {
      return;
    }

    let cancelled = false;
    let lastActivity = Date.now();
    const markActive = () => {
      lastActivity = Date.now();
    };

    const passive: AddEventListenerOptions = { passive: true };
    window.addEventListener('pointerdown', markActive, passive);
    window.addEventListener('keydown', markActive, passive);
    window.addEventListener('touchstart', markActive, passive);

    const tryLock = async (reason: 'timeout' | 'background') => {
      const bridge = await getPlatformBridge();
      if (!cancelled && !bridge.dialogs.isSystemDialogOpen()) {
        lock(reason);
      }
    };

    let timer: number | undefined;
    const onVisibilityChange = () => {
      if (document.hidden) {
        void tryLock('background');
      }
    };

    if (settings.autoLockMinutes === 0) {
      document.addEventListener('visibilitychange', onVisibilityChange);
    } else {
      const thresholdMs = settings.autoLockMinutes * 60_000;
      timer = window.setInterval(() => {
        if (Date.now() - lastActivity >= thresholdMs) {
          void tryLock('timeout');
        }
      }, 15_000);
    }

    return () => {
      cancelled = true;
      window.removeEventListener('pointerdown', markActive);
      window.removeEventListener('keydown', markActive);
      window.removeEventListener('touchstart', markActive);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (timer !== undefined) {
        window.clearInterval(timer);
      }
    };
  }, [status, header?.protectionMode, settings.autoLockMinutes, lock]);

  if (status === 'loading') {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[var(--canvas)] text-[var(--ink-muted)] text-sm">
        Opening encrypted vault...
      </main>
    );
  }

  if (status === 'onboarding') {
    return (
      <Suspense fallback={<RouteFallback />}>
        <OnboardingWizard />
        <ToastHost />
      </Suspense>
    );
  }

  if (status === 'locked') {
    return (
      <Suspense fallback={<RouteFallback />}>
        <LockScreen />
        <ToastHost />
      </Suspense>
    );
  }

  const renderRoute = () => {
    switch (activeRoute) {
      case 'launcher':
        return <LauncherHome />;
      case 'settings':
        return <SettingsModule />;
      case 'tasks':
        return <TaskOSModule />;
      case 'habits':
        return <HabitOSModule />;
      case 'focus':
        return <FocusOSModule />;
      case 'calendar':
        return <CalendarOSModule />;
      case 'notes':
        return <NotesOSModule />;
      case 'review':
        return <ReviewOSModule />;
      case 'lifelog':
        return <LifeLogOSModule />;
      case 'reports':
        return <ReportsOSModule />;
    }
  };

  return (
    <ShellRouter>
      <Suspense fallback={<RouteFallback />}>{renderRoute()}</Suspense>
      <CommandPaletteModal />
      <AppRuntimeHooks />
      <ToastHost />
    </ShellRouter>
  );
}

export default App;
