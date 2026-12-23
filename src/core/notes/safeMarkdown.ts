export type MdInlineNode =
  | { type: 'text'; value: string }
  | { type: 'bold'; children: MdInlineNode[] }
  | { type: 'italic'; children: MdInlineNode[] }
  | { type: 'strike'; children: MdInlineNode[] }
  | { type: 'code'; value: string }
  | { type: 'math'; value: string }
  | { type: 'link'; text: string; url: string }
  | { type: 'image'; alt: string; src: string }
  | { type: 'wiki'; target: string; alias?: string }
  | { type: 'entity'; entityType: 'task' | 'habit'; entityId: string };

export type CalloutKind = 'tip' | 'warning' | 'info' | 'note';

export type MdBlockNode =
  | { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; id: string; children: MdInlineNode[] }
  | { type: 'paragraph'; children: MdInlineNode[] }
  | { type: 'code_block'; lang: string; code: string }
  | { type: 'math_block'; value: string }
  | { type: 'callout'; kind: CalloutKind; title: string; lines: MdInlineNode[][] }
  | { type: 'blockquote'; lines: MdInlineNode[][] }
  | { type: 'checklist'; items: { checked: boolean; lineIndex: number; children: MdInlineNode[] }[] }
  | { type: 'list'; ordered: boolean; items: MdInlineNode[][] }
  | { type: 'table'; headers: MdInlineNode[][]; rows: MdInlineNode[][][] }
  | { type: 'hr' };

/** Strip javascript:, data:, vbscript:, and unknown schemes. Allow safe links & internal media/anchors. */
export function sanitizeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('#') || trimmed.startsWith('med_')) return trimmed;
  try {
    const parsed = new URL(trimmed, 'https://lifelog.local');
    const proto = parsed.protocol.toLowerCase();
    if (proto === 'https:' || proto === 'http:' || proto === 'mailto:') {
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
}

export function slugifyHeading(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-') || 'section'
  );
}

export function computeWordAndReadStats(md: string): { wordCount: number; readingTimeMin: number } {
  const stripped = md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#*_`[\]()>|~-]/g, ' ')
    .trim();
  if (!stripped) return { wordCount: 0, readingTimeMin: 0 };
  const words = stripped.split(/\s+/).filter(Boolean).length;
  return { wordCount: words, readingTimeMin: Math.max(1, Math.ceil(words / 220)) };
}

const INLINE_TOKEN_RE =
  /!\[([^\]]*)\]\(([^)]+)\)|\[([^\]]+)\]\(([^)]+)\)|\[\[([^\]|]+)(?:\|([^\]]+))?\]\]|\/(task|habit)\(([a-zA-Z0-9_-]+)\)|`([^`]+)`|\*\*([^*]+)\*\*|~~([^~]+)~~|\*([^*]+)\*|\$([^$\n]+)\$/g;

export function parseInlineMarkdown(text: string): MdInlineNode[] {
  const nodes: MdInlineNode[] = [];
  let lastIndex = 0;
  INLINE_TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = INLINE_TOKEN_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }
    if (match[1] !== undefined && match[2] !== undefined) {
      const safe = sanitizeUrl(match[2]);
      if (safe) {
        nodes.push({ type: 'image', alt: match[1], src: safe });
      } else {
        nodes.push({ type: 'text', value: match[0] });
      }
    } else if (match[3] !== undefined && match[4] !== undefined) {
      const safe = sanitizeUrl(match[4]);
      if (safe) {
        nodes.push({ type: 'link', text: match[3], url: safe });
      } else {
        nodes.push({ type: 'text', value: match[3] });
      }
    } else if (match[5] !== undefined) {
      nodes.push({ type: 'wiki', target: match[5].trim(), alias: match[6]?.trim() });
    } else if (match[7] !== undefined && match[8] !== undefined) {
      nodes.push({ type: 'entity', entityType: match[7] as 'task' | 'habit', entityId: match[8] });
    } else if (match[9] !== undefined) {
      nodes.push({ type: 'code', value: match[9] });
    } else if (match[10] !== undefined) {
      nodes.push({ type: 'bold', children: parseInlineMarkdown(match[10]) });
    } else if (match[11] !== undefined) {
      nodes.push({ type: 'strike', children: parseInlineMarkdown(match[11]) });
    } else if (match[12] !== undefined) {
      nodes.push({ type: 'italic', children: parseInlineMarkdown(match[12]) });
    } else if (match[13] !== undefined) {
      nodes.push({ type: 'math', value: match[13].trim() });
    } else {
      nodes.push({ type: 'text', value: match[0] });
    }
    lastIndex = INLINE_TOKEN_RE.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push({ type: 'text', value: text.slice(lastIndex) });
  }
  return nodes;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  return /^\s*\|?(?:\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?\s*$/.test(line);
}

/**
 * Pure, XSS-safe Markdown AST parser. Produces structured nodes for React rendering.
 * Never outputs raw HTML strings or injects markup into the DOM.
 */
export function parseMarkdownAst(md: string): MdBlockNode[] {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const blocks: MdBlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    const fence = trimmed.match(/^```(\w*)$/);
    if (fence) {
      const lang = fence[1] ?? '';
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      blocks.push({ type: 'code_block', lang, code: codeLines.join('\n') });
      continue;
    }

    // Display LaTeX math block
    if (trimmed === '$$') {
      const mathLines: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== '$$') {
        mathLines.push(lines[i]);
        i++;
      }
      i++;
      blocks.push({ type: 'math_block', value: mathLines.join('\n').trim() });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // Heading
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length as 1 | 2 | 3 | 4 | 5 | 6;
      const rawText = heading[2].trim();
      blocks.push({ type: 'heading', level, id: slugifyHeading(rawText), children: parseInlineMarkdown(rawText) });
      i++;
      continue;
    }

    // Callout or blockquote
    if (trimmed.startsWith('>')) {
      const calloutMatch = trimmed.match(/^>\s*\[!(tip|warning|info|note)\]\s*(.*)$/i);
      if (calloutMatch) {
        const kind = calloutMatch[1].toLowerCase() as CalloutKind;
        const title = calloutMatch[2].trim() || kind.toUpperCase();
        const bodyLines: MdInlineNode[][] = [];
        i++;
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          bodyLines.push(parseInlineMarkdown(lines[i].trim().replace(/^>\s?/, '')));
          i++;
        }
        blocks.push({ type: 'callout', kind, title, lines: bodyLines });
        continue;
      }
      const quoteLines: MdInlineNode[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(parseInlineMarkdown(lines[i].trim().replace(/^>\s?/, '')));
        i++;
      }
      blocks.push({ type: 'blockquote', lines: quoteLines });
      continue;
    }

    // GFM Table
    if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(line).map((cell) => parseInlineMarkdown(cell));
      i += 2;
      const rows: MdInlineNode[][][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        rows.push(splitTableRow(lines[i]).map((cell) => parseInlineMarkdown(cell)));
        i++;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Checklist
    if (/^\s*[-*]\s+\[[ xX]\]\s+/.test(line)) {
      const items: { checked: boolean; lineIndex: number; children: MdInlineNode[] }[] = [];
      while (i < lines.length) {
        const m = lines[i].match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
        if (!m) break;
        items.push({ checked: m[1].toLowerCase() === 'x', lineIndex: i, children: parseInlineMarkdown(m[2]) });
        i++;
      }
      blocks.push({ type: 'checklist', items });
      continue;
    }

    // Unordered list
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: MdInlineNode[][] = [];
      while (i < lines.length) {
        const m = lines[i].match(/^\s*[-*+]\s+(.*)$/);
        if (!m) break;
        items.push(parseInlineMarkdown(m[1]));
        i++;
      }
      blocks.push({ type: 'list', ordered: false, items });
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: MdInlineNode[][] = [];
      while (i < lines.length) {
        const m = lines[i].match(/^\s*\d+\.\s+(.*)$/);
        if (!m) break;
        items.push(parseInlineMarkdown(m[1]));
        i++;
      }
      blocks.push({ type: 'list', ordered: true, items });
      continue;
    }

    // Paragraph (join consecutive plain lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,6}\s|```|\$\$|>|[-*+]\s|\d+\.\s|---+$|\*\*\*+$|___+$)/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', children: parseInlineMarkdown(paraLines.join('\n')) });
    } else {
      blocks.push({ type: 'paragraph', children: parseInlineMarkdown(line) });
      i++;
    }
  }

  return blocks;
}

export interface HeadingOutlineItem {
  level: 1 | 2 | 3;
  id: string;
  text: string;
}

export function extractOutline(blocks: MdBlockNode[]): HeadingOutlineItem[] {
  const outline: HeadingOutlineItem[] = [];
  for (const b of blocks) {
    if (b.type === 'heading' && b.level <= 3) {
      const text = b.children
        .map((c) => ('value' in c ? c.value : 'target' in c ? c.alias ?? c.target : 'text' in c ? c.text : ''))
        .join('')
        .trim();
      outline.push({ level: b.level as 1 | 2 | 3, id: b.id, text });
    }
  }
  return outline;
}
