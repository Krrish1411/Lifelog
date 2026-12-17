import { lazy } from "react";
import {
  BarChart3,
  Calendar,
  FileClock,
  FileText,
  Flame,
  LayoutDashboard,
  ListTodo,
  PenLine,
  Settings,
  Timer,
} from "lucide-react";
import type { ViewId } from "../../types";

export interface NavItem {
  id: ViewId;
  label: string;
  icon: typeof Timer;
}

export const PRIMARY_NAV: NavItem[] = [
  { id: "dashboard", label: "Today", icon: LayoutDashboard },
  { id: "tasks", label: "Tasks", icon: ListTodo },
  { id: "calendar", label: "Calendar", icon: Calendar },
  { id: "focus", label: "Focus", icon: Timer },
  { id: "habits", label: "Habits", icon: Flame },
  { id: "notes", label: "Notes", icon: FileText },
  { id: "daylog", label: "DayLog", icon: FileClock },
  { id: "reports", label: "Reports", icon: BarChart3 },
  { id: "settings", label: "Settings", icon: Settings },
];

export const ALL_NAV: NavItem[] = [
  ...PRIMARY_NAV,
  { id: "review", label: "Review", icon: PenLine },
];

export const MORE_SHEET_NAV: { id: ViewId; label: string; desc: string; icon: typeof Timer }[] = [
  { id: "habits", label: "Habits", desc: "Liquid streaks & routines", icon: Flame },
  { id: "notes", label: "Notes", desc: "AES encrypted Markdown", icon: FileText },
  { id: "daylog", label: "DayLog", desc: "Mood, energy & timeline", icon: FileClock },
  { id: "reports", label: "Reports", desc: "Charts & focus metrics", icon: BarChart3 },
  { id: "review", label: "Review", desc: "Weekly debrief & Sunday Reset", icon: PenLine },
  { id: "settings", label: "Settings", desc: "Themes, sync & vault", icon: Settings },
];

export const CORE_KEEP_ALIVE_VIEWS: readonly ViewId[] = [
  "dashboard",
  "tasks",
  "calendar",
  "notes",
  "habits",
  "focus",
];

const loadTodayRoom = () => import("../../views/TodayRoom").then((m) => ({ default: m.TodayRoom }));
const loadTasks = () => import("../../views/Tasks").then((m) => ({ default: m.TasksView }));
const loadFocus = () => import("../../views/Focus").then((m) => ({ default: m.FocusView }));
const loadCalendar = () => import("../../views/Calendar").then((m) => ({ default: m.CalendarView }));
const loadHabits = () => import("../../views/Habits").then((m) => ({ default: m.HabitsView }));
const loadNotes = () => import("../../views/Notes").then((m) => ({ default: m.NotesView }));
const loadDayLog = () => import("../../views/DayLog").then((m) => ({ default: m.DayLogView }));
const loadReports = () => import("../../views/Reports").then((m) => ({ default: m.ReportsView }));
const loadReview = () => import("../../views/Review").then((m) => ({ default: m.ReviewView }));
const loadSettings = () => import("../../views/Settings").then((m) => ({ default: m.SettingsView }));
const loadWelcome = () => import("../../views/Welcome").then((m) => ({ default: m.WelcomeView }));

export const TodayRoom = lazy(loadTodayRoom);
export const SundayResetDrawer = lazy(() =>
  import("../softhour/SundayResetDrawer").then((m) => ({ default: m.SundayResetDrawer }))
);
export const TasksView = lazy(loadTasks);
export const FocusView = lazy(loadFocus);
export const CalendarView = lazy(loadCalendar);
export const HabitsView = lazy(loadHabits);
export const NotesView = lazy(loadNotes);
export const DayLogView = lazy(loadDayLog);
export const ReportsView = lazy(loadReports);
export const ReviewView = lazy(loadReview);
export const SettingsView = lazy(loadSettings);
export const WelcomeView = lazy(loadWelcome);

export const TaskDialog = lazy(() => import("../TaskDialog").then((m) => ({ default: m.TaskDialog })));
export const SyncDialog = lazy(() => import("../SyncDialog").then((m) => ({ default: m.SyncDialog })));
export const UpdateModal = lazy(() => import("../UpdateModal").then((m) => ({ default: m.UpdateModal })));
export const DeveloperNoticeModal = lazy(() =>
  import("../DeveloperNoticeModal").then((m) => ({ default: m.DeveloperNoticeModal }))
);
export const OnboardingTourModal = lazy(() =>
  import("../OnboardingTourModal").then((m) => ({ default: m.OnboardingTourModal }))
);
export const SupportCoffeeModal = lazy(() =>
  import("../SupportCoffeeModal").then((m) => ({ default: m.SupportCoffeeModal }))
);
export const CommandPalette = lazy(() =>
  import("../CommandPalette").then((m) => ({ default: m.CommandPalette }))
);

const VIEW_LOADER_MAP: Record<ViewId, () => Promise<unknown>> = {
  dashboard: loadTodayRoom,
  tasks: loadTasks,
  focus: loadFocus,
  calendar: loadCalendar,
  habits: loadHabits,
  notes: loadNotes,
  daylog: loadDayLog,
  reports: loadReports,
  review: loadReview,
  settings: loadSettings,
};

export function prefetchView(id: ViewId): void {
  const loader = VIEW_LOADER_MAP[id];
  if (loader) void loader().catch(() => {});
}

let preloadedCoreOnce = false;

export function preloadCoreViews(): void {
  if (preloadedCoreOnce || typeof window === "undefined") return;
  preloadedCoreOnce = true;
  const run = () => {
    const order: ViewId[] = ["dashboard", "tasks", "calendar", "notes", "habits", "focus"];
    order.forEach((id, idx) => window.setTimeout(() => prefetchView(id), idx * 120));
  };
  const w = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number };
  if (typeof w.requestIdleCallback === "function") w.requestIdleCallback(run, { timeout: 1500 });
  else window.setTimeout(run, 700);
}
