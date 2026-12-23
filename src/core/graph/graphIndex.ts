import type { EntityLink, GlobalTag, Habit, Note, Project, Task } from '../db/types';

export type GraphEntityType = 'note' | 'task' | 'project' | 'habit' | 'tag';

export interface GraphNode {
  id: string;
  entityType: GraphEntityType;
  label: string;
  degree: number;
}

export interface GraphEdge {
  source: string;
  target: string;
  kind: 'link' | 'project' | 'tag';
}

export interface KnowledgeGraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface GraphBuildInput {
  notes: Note[];
  tasks: Task[];
  projects: Project[];
  habits: Habit[];
  tags: GlobalTag[];
  links: EntityLink[];
}

/**
 * Pure graph builder collecting Notes, Tasks, Projects, Habits, and Tags
 * plus edges from entity_links, project ownership, and shared tags.
 */
export function buildKnowledgeGraph(input: GraphBuildInput): KnowledgeGraphData {
  const nodeMap = new Map<string, GraphNode>();
  const edgeSet = new Set<string>();
  const edges: GraphEdge[] = [];

  const ensureNode = (id: string, entityType: GraphEntityType, label: string) => {
    if (!nodeMap.has(id)) {
      nodeMap.set(id, { id, entityType, label, degree: 0 });
    }
  };

  const addEdge = (a: string, b: string, kind: GraphEdge['kind']) => {
    if (a === b || !nodeMap.has(a) || !nodeMap.has(b)) return;
    const key = a < b ? `${a}|${b}|${kind}` : `${b}|${a}|${kind}`;
    if (edgeSet.has(key)) return;
    edgeSet.add(key);
    edges.push({ source: a, target: b, kind });
    nodeMap.get(a)!.degree++;
    nodeMap.get(b)!.degree++;
  };

  for (const p of input.projects) {
    if (p.deletedAt === null) ensureNode(p.id, 'project', p.name);
  }
  for (const t of input.tags) {
    if (t.deletedAt === null) ensureNode(t.id, 'tag', `#${t.displayName}`);
  }
  for (const n of input.notes) {
    if (n.deletedAt === null) ensureNode(n.id, 'note', n.title);
  }
  for (const t of input.tasks) {
    if (t.deletedAt === null) ensureNode(t.id, 'task', t.title);
  }
  for (const h of input.habits) {
    if (h.deletedAt === null && !h.archived) ensureNode(h.id, 'habit', h.name);
  }

  for (const l of input.links) {
    if (l.deletedAt !== null) continue;
    addEdge(l.sourceId, l.targetId, 'link');
  }

  for (const t of input.tasks) {
    if (t.deletedAt !== null) continue;
    if (t.projectId) addEdge(t.id, t.projectId, 'project');
    for (const tagId of t.tagIds) addEdge(t.id, tagId, 'tag');
  }
  for (const n of input.notes) {
    if (n.deletedAt !== null) continue;
    for (const tagId of n.tagIds) addEdge(n.id, tagId, 'tag');
  }
  for (const h of input.habits) {
    if (h.deletedAt !== null || h.archived) continue;
    for (const tagId of h.tagIds) addEdge(h.id, tagId, 'tag');
  }

  return { nodes: [...nodeMap.values()], edges };
}

/** Extracts a 1-hop or 2-hop ego subgraph centered on centerId. */
export function extractLocalSubgraph(
  graph: KnowledgeGraphData,
  centerId: string,
  hops: 1 | 2,
): KnowledgeGraphData {
  const adjacency = new Map<string, Set<string>>();
  for (const e of graph.edges) {
    if (!adjacency.has(e.source)) adjacency.set(e.source, new Set());
    if (!adjacency.has(e.target)) adjacency.set(e.target, new Set());
    adjacency.get(e.source)!.add(e.target);
    adjacency.get(e.target)!.add(e.source);
  }

  const visited = new Set<string>([centerId]);
  let frontier = new Set<string>([centerId]);
  for (let d = 0; d < hops; d++) {
    const next = new Set<string>();
    for (const id of frontier) {
      for (const nb of adjacency.get(id) ?? []) {
        if (!visited.has(nb)) {
          visited.add(nb);
          next.add(nb);
        }
      }
    }
    frontier = next;
  }

  const nodeMap = new Map<string, GraphNode>();
  for (const n of graph.nodes) {
    if (visited.has(n.id)) nodeMap.set(n.id, { ...n, degree: 0 });
  }
  const edges = graph.edges.filter((e) => nodeMap.has(e.source) && nodeMap.has(e.target));
  for (const e of edges) {
    nodeMap.get(e.source)!.degree++;
    nodeMap.get(e.target)!.degree++;
  }
  return { nodes: [...nodeMap.values()], edges };
}
