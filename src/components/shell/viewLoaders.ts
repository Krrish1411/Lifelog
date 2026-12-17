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

export interface NavSection {
  title: string;
  items: { id: ViewId; label: string; icon: typeof Timer }[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    title: "Daily Focus",
    items: [
      { id: "dashboard", label: "Today", icon: LayoutDashboard },
      { id: "tasks", label: "Tasks", icon: ListTodo },
      { id: "focus", label: "Focus", icon: Timer },
      { id: "calendar", label: "Calendar", icon: Calendar },
    ],
  },
  {
    title: "Personal Hub",
    items: [
      { id: "habits", label: "Habits", icon: Flame },
      { id: "notes", label: "Notes", icon: FileText },
      { id: "daylog", label: "Day Log", icon: FileClock },
    ],
  },
  {
    title: "Insights & Config",
    items: [
      { id: "reports", label: "Reports", icon: BarChart3 },
      { id: "review", label: "Review", icon: PenLine },
      { id: "settings", label: "Settings", icon: Settings },
    ],
  },
];

export const ALL_NAV = NAV_SECTIONS.flatMap((s) => s.items);

export const CORE_KEEP_ALIVE_VIEWS: readonly ViewId[] = [
  "dashboard",
  "tasks",
  "calendar",
  "notes",
  "habits",
  "focus",
];

const loadDashboard = () => import("../../views/Dashboard").then((m) => ({ default: m.Dashboard }));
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

export const Dashboard = lazy(loadDashboard);
export const TodayRoom = lazy(() =>
  import("../softhour/TodayRoom").then((m) => ({ default: m.TodayRoom }))
);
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
  dashboard: loadDashboard,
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

const loadTodayRoom = () =>
  import("../softhour/TodayRoom").then((m) => ({ default: m.TodayRoom }));

export function prefetchDashboardModes(): void {
  void loadDashboard().catch(() => {});
  void loadTodayRoom().catch(() => {});
}

const prefetchedViews = new Set<ViewId>();

export function prefetchView(id: ViewId): void {
  if (prefetchedViews.has(id)) return;
  prefetchedViews.add(id);
  const loader = VIEW_LOADER_MAP[id];
  if (loader) {
    void loader().catch(() => {
      prefetchedViews.delete(id);
    });
  }
}

let preloadedCoreOnce = false;

export function preloadCoreViews(): void {
  if (preloadedCoreOnce || typeof window === "undefined") return;
  preloadedCoreOnce = true;

  const schedule = (fn: () => void) => {
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    };
    if (typeof w.requestIdleCallback === "function") {
      w.requestIdleCallback(fn, { timeout: 1500 });
    } else {
      window.setTimeout(fn, 700);
    }
  };

  schedule(() => {
    prefetchDashboardModes();
    const order: ViewId[] = ["dashboard", "tasks", "calendar", "notes", "habits", "focus"];
    order.forEach((id, idx) => {
      window.setTimeout(() => prefetchView(id), idx * 120);
    });
  });
}
