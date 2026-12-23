import { useEffect, useState, type ReactNode } from 'react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { LauncherGridShell } from './LauncherGridShell';
import { SidebarStudioShell } from './SidebarStudioShell';
import { CompactMobileShell } from './CompactMobileShell';

interface ShellRouterProps {
  children: ReactNode;
}

export function ShellRouter({ children }: ShellRouterProps) {
  const layoutShell = useSettingsStore((s) => s.settings.layoutShell);
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.innerWidth <= 768,
  );

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (isMobile || layoutShell === 'compact_mobile') {
    return <CompactMobileShell>{children}</CompactMobileShell>;
  }
  if (layoutShell === 'sidebar_studio') {
    return <SidebarStudioShell>{children}</SidebarStudioShell>;
  }
  return <LauncherGridShell>{children}</LauncherGridShell>;
}
