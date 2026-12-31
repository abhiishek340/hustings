import { analyses, debateTurns, outputOf, type SessionState } from './state.ts';

/** Argument graph, derived entirely from recorded outputs. */
export interface GraphNode {
  id: string;
  kind: 'option' | 'claim' | 'evidence' | 'issue' | 'turn' | 'risk';
  text: string;
  advisorId: string | null;
  state?: 'standing' | 'withdrawn' | 'conceded' | 'resolved' | 'narrowed' | 'open';
}
export interface GraphEdge {
  from: string;
  to: string;
  kind:
    | 'supports'
    | 'opposes'
    | 'cites'
    | 'disputes'
    | 'answers'
    | 'threatens'
    | 'contradicts'
    | 'moves-to';
}
export interface ArgumentGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export function buildArgumentGraph(s: SessionState): ArgumentGraph {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const known = new Set(s.evidence.map((e) => e.id));
  for (const o of s.intake?.options ?? [])
    nodes.push({ id: `option:${o.id}`, kind: 'option', text: o.label, advisorId: null });
  for (const e of s.evidence) {
    nodes.push({ id: e.id, kind: 'evidence', text: e.claim, advisorId: null });
    for (const c of e.contradicts)
      if (known.has(c)) edges.push({ from: e.id, to: c, kind: 'contradicts' });
  }
  for (const a of analyses(s))
    a.output.arguments.forEach((arg, i) => {
      const id = `${a.advisorId}#${i + 1}`;
      nodes.push({ id, kind: 'claim', text: arg.claim, advisorId: a.advisorId, state: 'standing' });
      edges.push({
        from: id,
        to: `option:${arg.optionId}`,
        kind: arg.stance === 'supports' ? 'supports' : 'opposes',
      });
      for (const ev of arg.evidenceIds)
        if (known.has(ev)) edges.push({ from: id, to: ev, kind: 'cites' });
    });
  for (const issue of s.issues ?? []) {
    nodes.push({
      id: issue.id,
      kind: 'issue',
      text: issue.question,
      advisorId: null,
      state: issue.status === 'pending' ? 'open' : issue.status,
    });
    let last: string | null = null;
    for (const t of debateTurns(s, issue.id)) {
      const id = `${issue.id}.r${t.round}.${t.advisorId}`;
      nodes.push({
        id,
        kind: 'turn',
        text: t.output.statement,
        advisorId: t.advisorId,
        state:
          t.output.move === 'withdraw'
            ? 'withdrawn'
            : t.output.concedes.length
              ? 'conceded'
              : 'standing',
      });
      edges.push({ from: id, to: last ?? issue.id, kind: last ? 'answers' : 'disputes' });
      if (t.output.changedBecause && t.output.position)
        edges.push({ from: id, to: `option:${t.output.position}`, kind: 'moves-to' });
      for (const ev of t.output.evidenceIds)
        if (known.has(ev)) edges.push({ from: id, to: ev, kind: 'cites' });
      last = id;
    }
  }
  const red = outputOf(s, 'red-team', 'red-team');
  red?.failureScenarios.forEach((f, i) => {
    nodes.push({
      id: `risk:${i + 1}`,
      kind: 'risk',
      text: `${f.title}. ${f.story}`,
      advisorId: null,
    });
    if (red.target)
      edges.push({ from: `risk:${i + 1}`, to: `option:${red.target}`, kind: 'threatens' });
  });
  const ids = new Set(nodes.map((n) => n.id));
  return { nodes, edges: edges.filter((e) => ids.has(e.from) && ids.has(e.to)) };
}
