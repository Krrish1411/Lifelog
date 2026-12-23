import React, { Suspense, useEffect } from 'react';
import { useSettingsStore } from './stores/useSettingsStore';
import { useUiStore } from './stores/useUiStore';
import { useVaultStore } from './stores/useVaultStore';
import { applyThemeAttributes } from './ui/themes/themeRegistry';
import { applyAccentTokens } from './ui/accents/accentEngine';
import { applyTypographyTokens } from './ui/typography/typographyEngine';
import { ShellRouter } from './ui/shells/ShellRouter';
import { ToastHost } from './components/common/ToastHost';
import { ModulePlaceholder } from './modules/placeholder/ModulePlaceholder';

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

function RouteFallback() {
  return (
    <div className="p-6 text-sm text-[var(--ink-muted)]">Loading module...</div>
  );
}

export function App() {
  const status = useVaultStore((s) => s.status);
  const initialize = useVaultStore((s) => s.initialize);
  const activeRoute = useUiStore((s) => s.activeRoute);
  const settings = useSettingsStore((s) => s.settings);

  useEffect(() => {
    void initialize();
  }, [initialize]);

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
        return <ModulePlaceholder title="Task OS" phase="Phase 02" />;
      case 'habits':
        return <ModulePlaceholder title="Habit OS" phase="Phase 03" />;
      case 'focus':
        return <ModulePlaceholder title="Focus OS" phase="Phase 04" />;
      case 'calendar':
        return <ModulePlaceholder title="Calendar OS" phase="Phase 05" />;
      case 'notes':
        return <ModulePlaceholder title="Notes OS" phase="Phase 06" />;
      case 'review':
        return <ModulePlaceholder title="Review OS" phase="Phase 07" />;
      case 'lifelog':
        return <ModulePlaceholder title="LifeLog OS" phase="Phase 07" />;
      case 'reports':
        return <ModulePlaceholder title="Reports & Insights OS" phase="Phase 08" />;
    }
  };

  return (
    <ShellRouter>
      <Suspense fallback={<RouteFallback />}>{renderRoute()}</Suspense>
      <ToastHost />
    </ShellRouter>
  );
}

export default App;
