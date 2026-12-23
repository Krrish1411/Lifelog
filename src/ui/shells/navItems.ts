import {
  Activity,
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckSquare,
  FileText,
  Home,
  Repeat,
  Settings,
  Timer,
  type LucideIcon,
} from 'lucide-react';
import type { FeatureFlagKey } from '../../core/config/featureFlags';
import type { OsModuleRoute } from '../../stores/useUiStore';

export interface NavItemDef {
  route: OsModuleRoute;
  label: string;
  icon: LucideIcon;
  flag?: FeatureFlagKey;
}

export const NAV_ITEMS: NavItemDef[] = [
  { route: 'launcher', label: 'Home', icon: Home },
  { route: 'tasks', label: 'Tasks', icon: CheckSquare, flag: 'module.tasks' },
  { route: 'habits', label: 'Habits', icon: Repeat, flag: 'module.habits' },
  { route: 'focus', label: 'Focus', icon: Timer, flag: 'module.focus' },
  { route: 'calendar', label: 'Calendar', icon: CalendarDays, flag: 'module.calendar' },
  { route: 'notes', label: 'Notes', icon: FileText, flag: 'module.notes' },
  { route: 'review', label: 'Review', icon: BookOpen, flag: 'module.review' },
  { route: 'lifelog', label: 'LifeLog', icon: Activity, flag: 'module.lifelog' },
  { route: 'reports', label: 'Reports', icon: BarChart3, flag: 'module.reports' },
  { route: 'settings', label: 'Settings', icon: Settings },
];
