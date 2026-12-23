import { describe, expect, it } from 'vitest';
import { computeWordAndReadStats, extractOutline, parseInlineMarkdown, parseMarkdownAst, sanitizeUrl } from '../safeMarkdown';
import { extractWikiAndEntityLinks } from '../linkExtractor';
import { renderTemplate } from '../templateEngine';

describe('safeMarkdown & linkExtractor & templateEngine', () => {
  it('renders <script> tags strictly as literal text and strips dangerous URLs', () => {
    const blocks = parseMarkdownAst('<script>alert(1)</script>\n\n[Click](javascript:alert(1)) [Good](https://example.com)');
    expect(blocks.length).toBe(2);
    expect(blocks[0].type).toBe('paragraph');
    if (blocks[0].type === 'paragraph') {
      expect(blocks[0].children[0]).toEqual({ type: 'text', value: '<script>alert(1)</script>' });
    }
    expect(sanitizeUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeUrl('data:text/html,<script>1</script>')).toBeNull();
    expect(sanitizeUrl('https://example.com')).toBe('https://example.com');
    const inlines = parseInlineMarkdown('[Bad](javascript:void(0))');
    expect(inlines[0]).toEqual({ type: 'text', value: 'Bad' });
  });

  it('parses headings, callouts, checklists, tables, code blocks, and outline', () => {
    const md = [
      '# Main Title',
      '## Sub Section',
      '> [!tip] Pro Hint',
      '> Keep drafts local.',
      '- [x] Done item',
      '- [ ] Open item',
      '| A | B |',
      '| --- | --- |',
      '| 1 | 2 |',
      '```ts',
      'const x = 1;',
      '```',
    ].join('\n');
    const blocks = parseMarkdownAst(md);
    expect(blocks.map((b) => b.type)).toEqual([
      'heading',
      'heading',
      'callout',
      'checklist',
      'table',
      'code_block',
    ]);
    expect(extractOutline(blocks).map((h) => h.text)).toEqual(['Main Title', 'Sub Section']);
    const stats = computeWordAndReadStats(md);
    expect(stats.wordCount).toBeGreaterThan(5);
    expect(stats.readingTimeMin).toBeGreaterThanOrEqual(1);
  });

  it('extracts resolved [[Wiki-Link]] and embedded /task() /habit() edges', () => {
    const edges = extractWikiAndEntityLinks(
      'Working on [[Project Alpha]] and [[Daily Plan]] with /task(tsk_1) and /habit(hab_1) plus /task(tsk_missing).',
      {
        notes: [{ id: 'not_2', title: 'Daily Plan', deletedAt: null }],
        projects: [{ id: 'prj_1', name: 'Project Alpha', deletedAt: null }],
        tasks: [{ id: 'tsk_1', title: 'Ship v1', deletedAt: null }],
        habits: [{ id: 'hab_1', name: 'Read', deletedAt: null }],
      },
      'not_1',
    );
    expect(edges).toEqual([
      { targetType: 'project', targetId: 'prj_1', relation: 'wiki_link' },
      { targetType: 'note', targetId: 'not_2', relation: 'wiki_link' },
      { targetType: 'task', targetId: 'tsk_1', relation: 'embedded_task' },
      { targetType: 'habit', targetId: 'hab_1', relation: 'embedded_habit' },
    ]);
  });

  it('expands template variables deterministically', () => {
    const rendered = renderTemplate('# {{date}} ({{day}})\n{{completed_tasks}}\n{{completed_habits}}\nFocus: {{focus_summary}}', {
      date: '2026-12-23',
      day: 'Wednesday',
      completedTasks: ['Finish T6.1'],
      completedHabits: ['Walk 20m'],
      focusSummary: '90m deep work',
    });
    expect(rendered).toContain('# 2026-12-23 (Wednesday)');
    expect(rendered).toContain('- [x] Finish T6.1');
    expect(rendered).toContain('- Walk 20m');
    expect(rendered).toContain('Focus: 90m deep work');
  });
});
