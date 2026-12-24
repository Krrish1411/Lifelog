import { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Download, Plus, Upload } from 'lucide-react';
import type { CalendarEvent, Task } from '../../core/db/types';
import { exportEventsToIcs, parseIcsToEvents } from '../../core/calendar/icsCodec';
import { toLocalDateKey } from '../../core/utils/dateKeys';
import { useSlidingPill } from '../../components/common/useSlidingPill';
import { PageHeader } from '../../components/ui/PageHeader';
import { getPlatformBridge } from '../../platform/PlatformBridge';
import { useCalendarStore } from '../../stores/useCalendarStore';
import { useFocusStore } from '../../stores/useFocusStore';
import { useHabitStore } from '../../stores/useHabitStore';
import { useFeatureFlag } from '../../stores/useSettingsStore';
import { useTaskStore } from '../../stores/useTaskStore';
import { useUiStore } from '../../stores/useUiStore';
import { MODULE_TINT_HEX } from '../../ui/accents/moduleTints';
import { TaskDetailDrawer } from '../tasks/components/TaskDetailDrawer';
import { AgendaListView } from './components/AgendaListView';
import { CalendarEventModal } from './components/CalendarEventModal';
import { MonthGridView } from './components/MonthGridView';
import { PlannedVsActualToggle } from './components/PlannedVsActualToggle';
import { TimeBlockGrid } from './components/TimeBlockGrid';
import { UnscheduledTaskDrawer } from './components/UnscheduledTaskDrawer';

type CalendarView = 'day' | '3day' | 'week' | 'month' | 'agenda';

const VIEWS: { id: CalendarView; label: string }[] = [
  { id: 'day', label: 'Day' },
  { id: '3day', label: '3-Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'agenda', label: 'Agenda' },
];

function startOfWeek(date: Date): Date {
  const offset = (date.getDay() + 6) % 7;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - offset);
}

export function CalendarOSModule() {
  const allowPureEvents = useFeatureFlag('calendar.pureEvents');
  const allowIcs = useFeatureFlag('calendar.icsInterop');
  const allowPlannedActual = useFeatureFlag('calendar.plannedVsActual');
  const showHabitOverlay = useFeatureFlag('habits.calendarOverlay');

  const events = useCalendarStore((s) => s.events);
  const updateEvent = useCalendarStore((s) => s.updateEvent);
  const upsertImportedEvents = useCalendarStore((s) => s.upsertImportedEvents);
  const tasks = useTaskStore((s) => s.tasks);
  const scheduleTask = useTaskStore((s) => s.scheduleTask);
  const focusSessions = useFocusStore((s) => s.sessions);
  const habits = useHabitStore((s) => s.habits);
  const pushToast = useUiStore((s) => s.pushToast);

  const [view, setView] = useState<CalendarView>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? '3day' : 'week',
  );
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [plannedVsActual, setPlannedVsActual] = useState(false);
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [modalDefaultStart, setModalDefaultStart] = useState<number>(() => Date.now());
  const [selectedTaskId, setSelectedTaskId] = useState<`tsk_${string}` | null>(null);

  const { containerRef, registerItem, pillStyle } = useSlidingPill(view);
  const todayKey = toLocalDateKey();

  const visibleDays = useMemo(() => {
    if (view === 'day') return [anchorDate];
    if (view === '3day') {
      return [0, 1, 2].map((i) => new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate() + i));
    }
    const start = startOfWeek(anchorDate);
    return Array.from({ length: 7 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  }, [anchorDate, view]);

  const shiftAnchor = (dir: -1 | 1) => {
    if (view === 'month') {
      setAnchorDate(new Date(anchorDate.getFullYear(), anchorDate.getMonth() + dir, 1));
    } else {
      const step = view === 'day' ? 1 : view === '3day' ? 3 : 7;
      setAnchorDate(new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate() + dir * step));
    }
  };

  const handleQuickSchedule = (task: Task) => {
    const start = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate(), 9, 0, 0, 0);
    const durMs = (task.estimatedMinutes ?? 30) * 60_000;
    void scheduleTask(task.id, start.getTime(), start.getTime() + durMs);
    pushToast({ message: `Scheduled "${task.title}" at 09:00`, tone: 'success' });
  };

  const handleExportIcs = async () => {
    const bridge = await getPlatformBridge();
    const content = exportEventsToIcs(events, tasks);
    const res = await bridge.files.saveManualFile(`lifelog-calendar-${todayKey}.ics`, content, 'text/calendar');
    if (res.ok) pushToast({ message: 'Calendar exported (.ics)', tone: 'success' });
  };

  const handleImportIcs = async () => {
    const bridge = await getPlatformBridge();
    bridge.dialogs.beginSystemDialog();
    try {
      const file = await bridge.files.pickImportFile(['.ics']);
      if (!file) return;
      const parsed = parseIcsToEvents(file.text);
      if (parsed.events.length === 0) {
        pushToast({ message: parsed.errors[0] ?? 'No valid events found in .ics', tone: 'danger' });
        return;
      }
      const { added, updated } = await upsertImportedEvents(parsed.events);
      pushToast({ message: `Imported ${added} new, ${updated} updated`, tone: 'success' });
    } finally {
      bridge.dialogs.endSystemDialog();
    }
  };

  const openNewEvent = (startMs: number) => {
    if (!allowPureEvents) return;
    setEditingEvent(null);
    setModalDefaultStart(startMs);
    setEventModalOpen(true);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Calendar OS"
        subtitle={anchorDate.toLocaleDateString([], { month: 'long', year: 'numeric' })}
        icon={<CalendarDays className="w-5 h-5" />}
        tintHex={MODULE_TINT_HEX.calendar}
        actions={
          <div className="flex items-center flex-wrap gap-2">
            <div className="flex items-center rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-1)]">
              <button type="button" aria-label="Previous period" onClick={() => shiftAnchor(-1)} className="p-1.5 hover:bg-[var(--surface-2)]">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => setAnchorDate(new Date())} className="px-2.5 py-1 text-xs font-medium">
                Today
              </button>
              <button type="button" aria-label="Next period" onClick={() => shiftAnchor(1)} className="p-1.5 hover:bg-[var(--surface-2)]">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <PlannedVsActualToggle enabled={plannedVsActual} onToggle={() => setPlannedVsActual((v) => !v)} />
            {allowIcs && (
              <>
                <button type="button" onClick={() => void handleImportIcs()} className="inline-flex items-center gap-1 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--surface-2)]">
                  <Upload className="w-3.5 h-3.5" /> Import .ics
                </button>
                <button type="button" onClick={() => void handleExportIcs()} className="inline-flex items-center gap-1 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--surface-2)]">
                  <Download className="w-3.5 h-3.5" /> Export .ics
                </button>
              </>
            )}
            {allowPureEvents && (
              <button
                type="button"
                onClick={() => openNewEvent(new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate(), 10, 0).getTime())}
                className="inline-flex items-center gap-1 rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-3.5 py-1.5 text-xs font-semibold tactile-press"
              >
                <Plus className="w-3.5 h-3.5" /> New Event
              </button>
            )}
          </div>
        }
      />

      <div className="flex items-center justify-between flex-wrap gap-2">
        <div ref={containerRef} className="relative inline-flex rounded-[var(--radius-pill)] bg-[var(--surface-2)] p-1 overflow-x-auto max-w-full">
          <div className="absolute top-0 left-0 rounded-[var(--radius-pill)] bg-[var(--surface-1)] shadow-sm pointer-events-none" style={pillStyle} />
          {VIEWS.map((v) => (
            <button
              key={v.id}
              ref={registerItem(v.id)}
              type="button"
              onClick={() => setView(v.id)}
              className={`relative z-10 px-3 py-1 text-xs font-medium rounded-[var(--radius-pill)] ${
                view === v.id ? 'text-[var(--ink-primary)]' : 'text-[var(--ink-muted)]'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
        <span className="text-xs text-[var(--ink-muted)] font-medium">
          {anchorDate.toLocaleDateString([], { month: 'long', year: 'numeric' })}
        </span>
      </div>

      {view === 'month' ? (
        <MonthGridView
          anchorDate={anchorDate}
          todayKey={todayKey}
          events={events}
          tasks={tasks}
          onSelectDay={(d) => { setAnchorDate(d); setView('day'); }}
        />
      ) : view === 'agenda' ? (
        <AgendaListView
          events={events}
          tasks={tasks}
          habits={habits}
          showHabits={showHabitOverlay}
          onEditEvent={(ev) => { setEditingEvent(ev); setModalDefaultStart(ev.startAt); setEventModalOpen(true); }}
          onSelectTask={setSelectedTaskId}
        />
      ) : (
        <div className="flex flex-col lg:flex-row gap-3">
          <UnscheduledTaskDrawer tasks={tasks} onQuickSchedule={handleQuickSchedule} />
          <TimeBlockGrid
            days={visibleDays}
            events={events}
            tasks={tasks}
            focusSessions={focusSessions}
            habits={habits}
            showHabits={showHabitOverlay}
            plannedVsActual={allowPlannedActual && plannedVsActual}
            onMoveTask={(taskId, start, end) => void scheduleTask(taskId, start, end)}
            onMoveEvent={(eventId, start, end) => void updateEvent(eventId, { startAt: start, endAt: end })}
            onEditEvent={(ev) => { setEditingEvent(ev); setModalDefaultStart(ev.startAt); setEventModalOpen(true); }}
            onSelectTask={setSelectedTaskId}
            onDropNewSlot={(day, min) => openNewEvent(new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, min).getTime())}
          />
        </div>
      )}

      <CalendarEventModal
        key={editingEvent?.id ?? (eventModalOpen ? `new_${modalDefaultStart}` : 'closed')}
        open={eventModalOpen}
        event={editingEvent}
        defaultStartMs={modalDefaultStart}
        onClose={() => { setEventModalOpen(false); setEditingEvent(null); }}
      />

      <TaskDetailDrawer taskId={selectedTaskId} onClose={() => setSelectedTaskId(null)} />
    </div>
  );
}
