import { useEffect, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from 'react';
import { buildKnowledgeGraph, extractLocalSubgraph, type GraphEntityType, type GraphNode } from '../../../core/graph/graphIndex';
import { useNoteStore } from '../../../stores/useNoteStore';
import { useTaskStore } from '../../../stores/useTaskStore';
import { useHabitStore } from '../../../stores/useHabitStore';

interface KnowledgeGraphCanvasProps {
  centerEntityId?: string | null;
  hops?: 1 | 2;
  height?: number;
  compact?: boolean;
  onJumpToEntity?: (entityType: GraphEntityType, entityId: string) => void;
}

interface SimNode extends GraphNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

const ENTITY_TYPES: { type: GraphEntityType; label: string; color: string }[] = [
  { type: 'note', label: 'Notes', color: '#3b82f6' },
  { type: 'task', label: 'Tasks', color: '#10b981' },
  { type: 'project', label: 'Projects', color: '#8b5cf6' },
  { type: 'habit', label: 'Habits', color: '#f59e0b' },
  { type: 'tag', label: 'Tags', color: '#64748b' },
];

const COLOR_MAP = Object.fromEntries(ENTITY_TYPES.map((e) => [e.type, e.color])) as Record<GraphEntityType, string>;

export function KnowledgeGraphCanvas({
  centerEntityId = null,
  hops = 1,
  height = 420,
  compact = false,
  onJumpToEntity,
}: KnowledgeGraphCanvasProps) {
  const notes = useNoteStore((s) => s.notes);
  const links = useNoteStore((s) => s.links);
  const tasks = useTaskStore((s) => s.tasks);
  const projects = useTaskStore((s) => s.projects);
  const tags = useTaskStore((s) => s.tags);
  const habits = useHabitStore((s) => s.habits);

  const [enabledTypes, setEnabledTypes] = useState<Record<GraphEntityType, boolean>>({
    note: true, task: true, project: true, habit: true, tag: !compact,
  });
  const [selected, setSelected] = useState<GraphNode | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewRef = useRef({ ox: 0, oy: 0, scale: 1, dragging: false, moved: false, lx: 0, ly: 0 });
  const simNodesRef = useRef<SimNode[]>([]);
  const drawRef = useRef<(() => void) | null>(null);

  const graph = useMemo(() => {
    const full = buildKnowledgeGraph({ notes, tasks, projects, habits, tags, links });
    const scoped = centerEntityId ? extractLocalSubgraph(full, centerEntityId, hops) : full;
    const allowedNodes = scoped.nodes.filter((n) => enabledTypes[n.entityType]);
    const allowedIds = new Set(allowedNodes.map((n) => n.id));
    const allowedEdges = scoped.edges.filter((e) => allowedIds.has(e.source) && allowedIds.has(e.target));
    return { nodes: allowedNodes, edges: allowedEdges };
  }, [notes, tasks, projects, habits, tags, links, centerEntityId, hops, enabledTypes]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(240, canvas.clientWidth || 320);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    const nodeCount = Math.max(1, graph.nodes.length);
    const simNodes: SimNode[] = graph.nodes.map((n, i) => {
      const angle = (i / nodeCount) * Math.PI * 2;
      const radius = n.id === centerEntityId ? 0 : Math.min(width, height) * 0.28 + (i % 3) * 14;
      return { ...n, x: width / 2 + Math.cos(angle) * radius, y: height / 2 + Math.sin(angle) * radius, vx: 0, vy: 0 };
    });
    simNodesRef.current = simNodes;
    const byId = new Map(simNodes.map((n) => [n.id, n]));

    const css = getComputedStyle(canvas);
    const inkPrimary = css.getPropertyValue('--ink-primary').trim() || '#111827';
    const borderColor = css.getPropertyValue('--border-subtle').trim() || '#cbd5e1';

    let alpha = 1.0;
    let rafId = 0;

    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const { ox, oy, scale } = viewRef.current;
      ctx.save();
      ctx.translate(ox + width / 2, oy + height / 2);
      ctx.scale(scale, scale);
      ctx.translate(-width / 2, -height / 2);

      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 1;
      for (const e of graph.edges) {
        const a = byId.get(e.source);
        const b = byId.get(e.target);
        if (!a || !b) continue;
        ctx.globalAlpha = e.kind === 'link' ? 0.75 : 0.35;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      for (const n of simNodes) {
        const r = Math.min(13, 5 + n.degree * 1.4) + (n.id === centerEntityId ? 3 : 0);
        const color = COLOR_MAP[n.entityType];
        ctx.fillStyle = color;
        ctx.strokeStyle = n.id === centerEntityId ? inkPrimary : '#ffffff';
        ctx.lineWidth = n.id === centerEntityId ? 2 : 1;
        ctx.beginPath();
        if (n.entityType === 'task') {
          ctx.rect(n.x - r * 0.85, n.y - r * 0.85, r * 1.7, r * 1.7);
        } else if (n.entityType === 'project') {
          ctx.moveTo(n.x, n.y - r);
          ctx.lineTo(n.x + r, n.y);
          ctx.lineTo(n.x, n.y + r);
          ctx.lineTo(n.x - r, n.y);
          ctx.closePath();
        } else if (n.entityType === 'habit') {
          ctx.moveTo(n.x, n.y - r);
          ctx.lineTo(n.x + r, n.y + r * 0.85);
          ctx.lineTo(n.x - r, n.y + r * 0.85);
          ctx.closePath();
        } else {
          ctx.arc(n.x, n.y, n.entityType === 'tag' ? Math.max(4, r * 0.65) : r, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.stroke();

        if (!compact || n.id === centerEntityId || n.degree > 0 || simNodes.length <= 16) {
          ctx.fillStyle = inkPrimary;
          ctx.font = compact ? '10px Inter, system-ui, sans-serif' : '11px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          const text = n.label.length > 20 ? `${n.label.slice(0, 18)}…` : n.label;
          ctx.fillText(text, n.x, n.y + r + 11);
        }
      }
      ctx.restore();
    };
    drawRef.current = draw;

    const tick = () => {
      if (alpha >= 0.015) {
        const repulse = compact ? 750 : 1400;
        for (let i = 0; i < simNodes.length; i++) {
          for (let j = i + 1; j < simNodes.length; j++) {
            const a = simNodes[i];
            const b = simNodes[j];
            const dx = b.x - a.x || 0.5;
            const dy = b.y - a.y || 0.5;
            const d2 = Math.max(80, dx * dx + dy * dy);
            const f = (repulse * alpha) / d2;
            const d = Math.sqrt(d2);
            const fx = (dx / d) * f;
            const fy = (dy / d) * f;
            a.vx -= fx; a.vy -= fy; b.vx += fx; b.vy += fy;
          }
        }
        for (const e of graph.edges) {
          const a = byId.get(e.source);
          const b = byId.get(e.target);
          if (!a || !b) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
          const targetLen = compact ? 58 : 88;
          const f = (d - targetLen) * 0.04 * alpha;
          const fx = (dx / d) * f;
          const fy = (dy / d) * f;
          a.vx += fx; a.vy += fy; b.vx -= fx; b.vy -= fy;
        }
        for (const n of simNodes) {
          if (n.id === centerEntityId) {
            n.x += (width / 2 - n.x) * 0.12;
            n.y += (height / 2 - n.y) * 0.12;
          } else {
            n.vx += (width / 2 - n.x) * 0.008 * alpha;
            n.vy += (height / 2 - n.y) * 0.008 * alpha;
            n.vx *= 0.82;
            n.vy *= 0.82;
            n.x += n.vx;
            n.y += n.vy;
          }
        }
        alpha *= 0.94;
        draw();
        rafId = window.requestAnimationFrame(tick);
      } else {
        draw();
      }
    };

    draw();
    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      drawRef.current = null;
    };
  }, [graph, height, centerEntityId, compact]);

  const hitTest = (clientX: number, clientY: number): SimNode | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const { ox, oy, scale } = viewRef.current;
    const width = rect.width;
    const mx = (clientX - rect.left - (ox + width / 2)) / scale + width / 2;
    const my = (clientY - rect.top - (oy + height / 2)) / scale + height / 2;
    for (const n of simNodesRef.current) {
      const dx = mx - n.x;
      const dy = my - n.y;
      if (dx * dx + dy * dy <= 256) return n;
    }
    return null;
  };

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    viewRef.current.dragging = true;
    viewRef.current.moved = false;
    viewRef.current.lx = e.clientX;
    viewRef.current.ly = e.clientY;
  };
  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!viewRef.current.dragging) return;
    const dx = e.clientX - viewRef.current.lx;
    const dy = e.clientY - viewRef.current.ly;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) viewRef.current.moved = true;
    viewRef.current.ox += dx;
    viewRef.current.oy += dy;
    viewRef.current.lx = e.clientX;
    viewRef.current.ly = e.clientY;
    drawRef.current?.();
  };
  const onPointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    const wasMoved = viewRef.current.moved;
    viewRef.current.dragging = false;
    viewRef.current.moved = false;
    if (wasMoved) return;
    const hit = hitTest(e.clientX, e.clientY);
    if (hit) setSelected(hit);
  };
  const onWheel = (e: WheelEvent<HTMLCanvasElement>) => {
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    viewRef.current.scale = Math.max(0.4, Math.min(2.8, viewRef.current.scale * factor));
    drawRef.current?.();
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
        {ENTITY_TYPES.map((t) => (
          <label key={t.type} className="inline-flex items-center gap-1 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={enabledTypes[t.type]}
              onChange={(e) => setEnabledTypes((s) => ({ ...s, [t.type]: e.target.checked }))}
              className="accent-[var(--accent)]"
            />
            <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: t.color }} />
            <span className="text-[var(--ink-secondary)]">{t.label}</span>
          </label>
        ))}
      </div>
      <div className="relative rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--canvas)] overflow-hidden">
        {graph.nodes.length === 0 ? (
          <div style={{ height }} className="flex items-center justify-center text-xs text-[var(--ink-muted)] p-4 text-center">
            No linked nodes yet. Link notes with [[Title]] or /task(id).
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            style={{ width: '100%', height }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => { viewRef.current.dragging = false; }}
            onDoubleClick={(e) => {
              const hit = hitTest(e.clientX, e.clientY);
              if (hit) onJumpToEntity?.(hit.entityType, hit.id);
            }}
            onWheel={onWheel}
            className="block cursor-grab active:cursor-grabbing touch-none"
          />
        )}
        {selected && (
          <div className="absolute bottom-2 left-2 right-2 sm:right-auto sm:max-w-xs rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-3 py-2 text-xs shadow flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold truncate">{selected.label}</p>
              <p className="text-[10px] text-[var(--ink-muted)] capitalize">{selected.entityType} • {selected.degree} connections</p>
            </div>
            {onJumpToEntity && (
              <button
                type="button"
                onClick={() => onJumpToEntity(selected.entityType, selected.id)}
                className="rounded bg-[var(--accent)] text-[var(--accent-ink)] px-2 py-1 text-[10px] font-medium shrink-0"
              >
                Open
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
