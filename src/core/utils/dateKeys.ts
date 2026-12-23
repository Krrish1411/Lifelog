function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Local calendar YYYY-MM-DD key (avoids UTC shift bugs). */
export function toLocalDateKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** Local calendar YYYY-MM key. */
export function toMonthKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

/** Local week key formatted as YYYY-WXX honoring weekStartsOn (1 = Monday, 0 = Sunday). */
export function getIsoWeekKey(date: Date = new Date(), weekStartsOn: 0 | 1 = 1): string {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayNum = d.getDay();
  const diffToStart = weekStartsOn === 1 ? (dayNum === 0 ? -6 : 1 - dayNum) : -dayNum;
  const weekStart = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diffToStart);
  const thursday = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 3);
  const yearStart = new Date(thursday.getFullYear(), 0, 1);
  const weekNo = Math.ceil(((thursday.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${thursday.getFullYear()}-W${pad2(weekNo)}`;
}
