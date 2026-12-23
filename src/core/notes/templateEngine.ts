export interface TemplateContext {
  date?: string;
  day?: string;
  completedTasks?: string[];
  completedHabits?: string[];
  focusSummary?: string;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function formatLocalDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * Expands deterministic dynamic note template variables without runtime eval or HTML injection.
 * Supported tokens: {{date}}, {{day}}, {{completed_tasks}}, {{completed_habits}}, {{focus_summary}}.
 */
export function renderTemplate(md: string, context: TemplateContext = {}): string {
  const now = new Date();
  const dateStr = context.date ?? formatLocalDate(now);
  const dayStr = context.day ?? WEEKDAYS[now.getDay()];
  const tasksText =
    context.completedTasks && context.completedTasks.length > 0
      ? context.completedTasks.map((t) => `- [x] ${t}`).join('\n')
      : '- (none yet)';
  const habitsText =
    context.completedHabits && context.completedHabits.length > 0
      ? context.completedHabits.map((h) => `- ${h}`).join('\n')
      : '- (none yet)';
  const focusText = context.focusSummary?.trim() || '0m deep work';

  return md
    .replaceAll('{{date}}', dateStr)
    .replaceAll('{{day}}', dayStr)
    .replaceAll('{{completed_tasks}}', tasksText)
    .replaceAll('{{completed_habits}}', habitsText)
    .replaceAll('{{focus_summary}}', focusText);
}
