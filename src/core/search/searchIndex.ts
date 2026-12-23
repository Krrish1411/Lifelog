import type { GlobalTag, Habit, Project, Task } from '../db/types';

export interface SearchResultItem {
  id: string;
  kind: 'task' | 'project' | 'tag' | 'habit';
  title: string;
  subtitle?: string;
}

/** Fast in-memory substring search across Tasks, Projects, Tags, and Habits (0ms render). */
export function buildSearchResults(
  query: string,
  tasks: Task[],
  projects: Project[],
  tags: GlobalTag[],
  habits: Habit[] = [],
  limit = 20,
): SearchResultItem[] {
  const q = query.trim().toLowerCase();
  const projectMap = new Map(projects.map((p) => [p.id, p.name]));
  const results: SearchResultItem[] = [];

  for (const task of tasks) {
    if (task.deletedAt !== null) continue;
    const hay = `${task.title} ${task.descriptionMd}`.toLowerCase();
    if (!q || hay.includes(q)) {
      results.push({
        id: task.id,
        kind: 'task',
        title: task.title,
        subtitle: task.projectId ? projectMap.get(task.projectId) ?? task.status : task.status,
      });
    }
    if (results.length >= limit) return results;
  }

  for (const project of projects) {
    if (project.deletedAt !== null) continue;
    if (!q || project.name.toLowerCase().includes(q)) {
      results.push({ id: project.id, kind: 'project', title: project.name, subtitle: 'Project' });
    }
    if (results.length >= limit) return results;
  }

  for (const tag of tags) {
    if (tag.deletedAt !== null) continue;
    if (!q || tag.name.includes(q) || tag.displayName.toLowerCase().includes(q)) {
      results.push({ id: tag.id, kind: 'tag', title: `#${tag.displayName}`, subtitle: 'Tag' });
    }
    if (results.length >= limit) return results;
  }

  for (const habit of habits) {
    if (habit.deletedAt !== null || habit.archived) continue;
    if (!q || habit.name.toLowerCase().includes(q)) {
      results.push({ id: habit.id, kind: 'habit', title: habit.name, subtitle: `Habit • ${habit.routine}` });
    }
    if (results.length >= limit) return results;
  }

  return results;
}
