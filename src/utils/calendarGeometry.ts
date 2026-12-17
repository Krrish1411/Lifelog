import { addDaysIso } from "./core";

export interface CalendarColumnRect {
  iso: string;
  left: number;
  right: number;
}

export interface CalendarBlockInput {
  id: string;
  date: string;
  time: string;
  durationMin: number;
  label?: string;
}

export interface CalendarSlice<T extends CalendarBlockInput = CalendarBlockInput> {
  item: T;
  id: string;
  date: string;
  startMin: number;
  durationMin: number;
  label?: string;
  isContinuation: boolean;
  originalDate: string;
  originalStartMin: number;
  originalDurationMin: number;
}

export function timeToMin(hm: string): number {
  const [h, m] = hm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minToTime(min: number): string {
  const norm = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * Converts pointer clientY into snapped minutes [h0*60, 1440 - snapMin] (e.g. 0..1425).
 * Never subtracts duration from 1440 so multi-hour blocks can start late at night (overnight split).
 */
export function yToSnappedMinutes(
  clientY: number,
  gridTop: number,
  scrollTop: number,
  hourHeight: number,
  h0: number,
  snapMin = 15
): number {
  const y = clientY - gridTop + scrollTop;
  const rawMin = h0 * 60 + (y / hourHeight) * 60;
  const snapped = Math.floor(rawMin / snapMin) * snapMin;
  return Math.max(h0 * 60, Math.min(1440 - snapMin, snapped));
}

/**
 * Maps pointer clientX to a rendered day column ISO string.
 */
export function columnFromClientX(
  clientX: number,
  columnRects: CalendarColumnRect[]
): string | null {
  if (columnRects.length === 0) return null;
  for (const col of columnRects) {
    if (clientX >= col.left && clientX <= col.right) {
      return col.iso;
    }
  }
  const minLeft = Math.min(...columnRects.map((c) => c.left));
  const maxRight = Math.max(...columnRects.map((c) => c.right));
  if (clientX < minLeft || clientX > maxRight) return null;

  let bestIso: string | null = null;
  let bestDist = Infinity;
  for (const col of columnRects) {
    const mid = (col.left + col.right) / 2;
    const dist = Math.abs(clientX - mid);
    if (dist < bestDist) {
      bestDist = dist;
      bestIso = col.iso;
    }
  }
  return bestIso;
}

/**
 * Splits any calendar block extending past midnight (1440m) into Day 1 + Day 2 `(cont.)` slice
 * while preserving original metadata (`originalDate`, `originalStartMin`, `originalDurationMin`) on both slices.
 */
export function computeOvernightSplit<T extends CalendarBlockInput>(item: T): CalendarSlice<T>[] {
  const startMin = timeToMin(item.time || "09:00");
  const durationMin = Math.max(15, item.durationMin || 60);
  const endMin = startMin + durationMin;

  if (endMin <= 1440) {
    return [
      {
        item,
        id: item.id,
        date: item.date,
        startMin,
        durationMin,
        label: item.label,
        isContinuation: false,
        originalDate: item.date,
        originalStartMin: startMin,
        originalDurationMin: durationMin,
      },
    ];
  }

  const dur1 = Math.max(15, 1440 - startMin);
  const dur2 = endMin - 1440;
  const slices: CalendarSlice<T>[] = [
    {
      item,
      id: item.id,
      date: item.date,
      startMin,
      durationMin: dur1,
      label: item.label,
      isContinuation: false,
      originalDate: item.date,
      originalStartMin: startMin,
      originalDurationMin: durationMin,
    },
  ];

  if (dur2 > 0) {
    slices.push({
      item,
      id: `${item.id}-cont`,
      date: addDaysIso(item.date, 1),
      startMin: 0,
      durationMin: dur2,
      label: item.label ? `${item.label} (cont.)` : "(cont.)",
      isContinuation: true,
      originalDate: item.date,
      originalStartMin: startMin,
      originalDurationMin: durationMin,
    });
  }

  return slices;
}

export interface SliceMutationInput {
  mode: "move" | "resize-top" | "resize-bottom";
  isContinuation: boolean;
  originalDate: string;
  originalStartMin: number;
  originalDurationMin: number;
  targetDate: string;
  targetStartMin: number;
  targetSliceDur: number;
}

export interface SliceMutationResult {
  date: string;
  time: string;
  durationMin: number;
}

/**
 * Resolves a move or resize on either a normal block or a Day-2 `(cont.)` slice
 * without corrupting Day 1 start time or losing total duration.
 */
export function resolveBlockSliceMutation(input: SliceMutationInput): SliceMutationResult {
  if (input.isContinuation) {
    if (input.mode === "move") {
      return {
        date: input.targetDate,
        time: minToTime(input.targetStartMin),
        durationMin: Math.min(1440, Math.max(15, input.originalDurationMin)),
      };
    }
    if (input.mode === "resize-bottom") {
      const totalDur = Math.min(
        1440,
        Math.max(15, 1440 - input.originalStartMin + Math.max(15, input.targetSliceDur))
      );
      return {
        date: input.originalDate,
        time: minToTime(input.originalStartMin),
        durationMin: totalDur,
      };
    }
    // resize-top is intentionally disabled on continuation slices
    return {
      date: input.originalDate,
      time: minToTime(input.originalStartMin),
      durationMin: Math.min(1440, Math.max(15, input.originalDurationMin)),
    };
  }

  if (input.mode === "move") {
    return {
      date: input.targetDate,
      time: minToTime(input.targetStartMin),
      durationMin: Math.min(1440, Math.max(15, input.originalDurationMin)),
    };
  }

  return {
    date: input.originalDate,
    time: minToTime(input.targetStartMin),
    durationMin: Math.min(1440, Math.max(15, input.targetSliceDur)),
  };
}
