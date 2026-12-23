import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { LauncherGridShell } from './LauncherGridShell';
import { SidebarStudioShell } from './SidebarStudioShell';
import { CompactMobileShell } from './CompactMobileShell';
import { GlobalMiniTimerPill } from '../../components/common/GlobalMiniTimerPill';
import { SampleDataBanner } from '../../components/common/SampleDataBanner';

interface ShellRouterProps {
  children: ReactNode;
}

export function ShellRouter({ children }: ShellRouterProps) {
  const layoutShell = useSettingsStore((s) => s.settings.layoutShell);
  const privacyBlurActive = useSettingsStore((s) => s.settings.privacyBlurActive);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const didMount = useRef(false);
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.innerWidth <= 768,
  );

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!didMount.current) {
      didMount.current = true;
      return;
    }
    wrapRef.current?.animate?.(
      [{ filter: 'blur(2px)' }, { filter: 'blur(0px)' }],
      { duration: 160, easing: 'ease-out' },
    );
  }, [privacyBlurActive]);

  const shellContent = (
    <>
      <SampleDataBanner />
      {children}
    </>
  );

  const shell =
    isMobile || layoutShell === 'compact_mobile' ? (
      <CompactMobileShell>{shellContent}</CompactMobileShell>
    ) : layoutShell === 'sidebar_studio' ? (
      <SidebarStudioShell>{shellContent}</SidebarStudioShell>
    ) : (
      <LauncherGridShell>{shellContent}</LauncherGridShell>
    );

  return (
    <div ref={wrapRef}>
      {shell}
      <GlobalMiniTimerPill />
    </div>
  );
}
