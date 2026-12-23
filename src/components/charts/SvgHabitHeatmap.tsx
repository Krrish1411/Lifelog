import { useMemo } from 'react';
import type { Habit, HabitLogEntry, VacationWindow } from '../../core/db/types';
import { isDateInVacation } from '../../core/habits/habitMath';
import { addDaysToDateKey } from '../../core/tasks/recurrence';
import { toLocalDateKey } from '../../core/utils/dateKeys';
import { useContainerWidth } from './useContainerWidth';

interface SvgHabitHeatmapProps {
  habit: Habit;
  logs: HabitLogEntry[];
  vacationWindows: VacationWindow[];
  todayKey?: string;
}

const GAP = 3;
const ROWS = 7;

export function SvgHabitHeatmap({
  habit,
  logs,
  vacationWindows,
  todayKey = toLocalDateKey(),
}: SvgHabitHeatmapProps) {
  const { ref, width } = useContainerWidth(260);
  const weeks = width >= 540 ? 26 : 16;
  const totalDays = weeks * ROWS;

  const cellSize = Math.max(8, Math.floor((width - GAP * (weeks - 1)) / weeks));
  const svgWidth = weeks * cellSize + (weeks - 1) * GAP;
  const svgHeight = ROWS * cellSize + (ROWS - 1) * GAP;

  const cells = useMemo(() => {
    const byDate = new Map(logs.filter((l) => l.deletedAt === null && l.habitId === habit.id).map((l) => [l.dateKey, l]));
    const list: { key: string; col: number; row: number; status: string }[] = [];
    for (let i = 0; i < totalDays; i++) {
      const offset = totalDays - 1 - i;
      const dateKey = addDaysToDateKey(todayKey, -offset);
      const log = byDate.get(dateKey);
      let status = 'empty';
      if (isDateInVacation(dateKey, vacationWindows) || log?.status === 'vacation_freeze') {
        status = 'freeze';
      } else if (log?.status === 'skipped_rest') {
        status = 'rest';
      } else if (log?.status === 'completed') {
        status = 'done';
      } else if (log?.status === 'partial') {
        status = 'partial';
      } else if (log?.status === 'relapsed') {
        status = 'relapsed';
      } else if (habit.archetype === 'quit' && dateKey >= toLocalDateKey(new Date(habit.createdAt))) {
        status = 'done';
      }
      list.push({ key: dateKey, col: Math.floor(i / ROWS), row: i % ROWS, status });
    }
    return list;
  }, [habit, logs, vacationWindows, todayKey, totalDays]);

  const fillFor = (status: string) => {
    switch (status) {
      case 'done':
        return habit.colorHex || 'var(--accent)';
      case 'partial':
        return 'color-mix(in srgb, var(--accent) 45%, var(--surface-2))';
      case 'freeze':
      case 'rest':
        return 'var(--status-info, #60A5FA)';
      case 'relapsed':
        return 'var(--status-danger)';
      default:
        return 'var(--surface-2)';
    }
  };

  return (
    <div ref={ref} className="w-full overflow-hidden">
      <svg
        width={svgWidth}
        height={svgHeight}
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        role="img"
        aria-label={`${habit.name} consistency heatmap`}
        className="block max-w-full"
      >
        {cells.map((cell) => (
          <rect
            key={cell.key}
            x={cell.col * (cellSize + GAP)}
            y={cell.row * (cellSize + GAP)}
            width={cellSize}
            height={cellSize}
            rx={3}
            fill={fillFor(cell.status)}
            stroke={cell.status === 'partial' || cell.status === 'rest' ? 'var(--ink-secondary)' : 'none'}
            strokeDasharray={cell.status === 'rest' ? '2 2' : undefined}
            strokeWidth={cell.status === 'partial' || cell.status === 'rest' ? 0.75 : 0}
          >
            <title>{`${cell.key}: ${cell.status}`}</title>
          </rect>
        ))}
      </svg>
    </div>
  );
}
