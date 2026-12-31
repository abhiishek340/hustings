import {
  buildArgumentGraph,
  type ArgumentGraph,
  type GraphEdge,
  type GraphNode,
} from '@hustings/core';
import { useMemo, useState } from 'react';
import { plural } from '../lib/format.ts';
import { useMedia, useStored, useWidth } from '../lib/hooks.ts';
import { Button, Empty, SelectField, Tabs, Tag } from '../ui/index.tsx';
import { Swatch } from '../charts/index.tsx';
import { Cites, OptionMark, Prose } from './pieces.tsx';
import { optionColor, sealedName, useView } from './view.ts';

type Kind = GraphNode['kind'];
const H: Record<Kind, number> = {
  option: 92,
  claim: 74,
  evidence: 56,
  issue: 66,
  turn: 74,
  risk: 66,
};
const GAP = 46;
const COLS: Kind[][] = [['evidence'], ['claim'], ['option'], ['issue', 'turn', 'risk']];
const EDGE_TEXT: Record<GraphEdge['kind'], string> = {
  supports: 'supports',
  opposes: 'opposes',
  cites: 'cites',
  disputes: 'argues over',
  answers: 'answers',
  threatens: 'threatens',
  contradicts: 'contradicts',
  'moves-to': 'moved to',
};
const KIND_TEXT: Record<Kind, string> = {
  option: 'Option',
  claim: 'Argument',
  evidence: 'Evidence',
  issue: 'Disagreement',
  turn: 'Debate',
  risk: 'Failure scenario',
};

/** Keeps what bears on one option: its claims and risks, and whatever those cite or answer. */
function focusOn(g: ArgumentGraph, option: string): ArgumentGraph {
  if (!option) return g;
  const keep = new Set([`option:${option}`]);
  for (const e of g.edges) if (e.to === `option:${option}`) keep.add(e.from);
  for (const e of g.edges) if (keep.has(e.from) && e.kind === 'cites') keep.add(e.to);
  for (const n of g.nodes) if (n.kind === 'issue' || n.kind === 'turn') keep.add(n.id);
  for (const e of g.edges) if (e.kind === 'cites' && keep.has(e.from)) keep.add(e.to);
  return {
    nodes: g.nodes.filter((n) => keep.has(n.id)),
    edges: g.edges.filter((e) => keep.has(e.from) && keep.has(e.to)),
  };
}

interface Placed {
  node: GraphNode;
  x: number;
  y: number;
  h: number;
}
function place(
  g: ArgumentGraph,
  W: number,
): { at: Map<string, Placed>; width: number; height: number } {
  const at = new Map<string, Placed>();
  const stance = new Map(
    g.edges.filter((e) => e.kind === 'supports' || e.kind === 'opposes').map((e) => [e.from, e]),
  );
  const optionOrder = g.nodes.filter((n) => n.kind === 'option').map((n) => n.id);
  const heights: number[] = [];
  COLS.forEach((kinds, c) => {
    let list = g.nodes.filter((n) => kinds.includes(n.kind));
    if (c === 1) {
      const key = (n: GraphNode) => {
        const e = stance.get(n.id);
        return e ? optionOrder.indexOf(e.to) * 2 + (e.kind === 'opposes' ? 1 : 0) : 99;
      };
      list = [...list].sort((a, b) => key(a) - key(b));
    }
    let y = 0;
    for (const node of list) {
      at.set(node.id, { node, x: c * (W + GAP), y, h: H[node.kind] });
      y += H[node.kind] + (c === 2 ? 40 : 10);
    }
    heights.push(y);
  });
  const height = Math.max(...heights);
  // Options sit level with their own claims where they can.
  COLS.forEach((kinds, c) => {
    const col = [...at.values()].filter((p) => kinds.includes(p.node.kind));
    if (c !== 2) return;
    let floor = 0;
    col.forEach((p, i) => {
      const mine = [...stance.values()]
        .filter((e) => e.to === p.node.id)
        .map((e) => at.get(e.from)?.y ?? 0);
      const want = mine.length ? mine.reduce((a, b) => a + b, 0) / mine.length : p.y;
      const room = col.slice(i).reduce((a, q) => a + q.h + 24, 0);
      p.y = Math.max(floor, Math.min(want, height - room));
      floor = p.y + p.h + 24;
    });
  });
  return { at, width: 4 * W + 3 * GAP, height };
}

function Detail({ g, id }: { g: ArgumentGraph; id: string }) {
  const { s } = useView();
  const n = g.nodes.find((x) => x.id === id);
  if (!n) return null;
  const links = g.edges.filter((e) => e.from === id || e.to === id);
  return (
    <div className="stack" style={{ gap: 12 }} aria-live="polite">
      <p className="muted sm">
        {KIND_TEXT[n.kind]}
        {n.advisorId && ` from ${sealedName(s, n.advisorId)}`}
        {n.state && n.state !== 'standing' && `, ${n.state}`}
      </p>
      <p className="lede">
        <Prose text={n.text} />
      </p>
      {n.kind === 'evidence' && (
        <div>
          <Cites ids={[n.id]} />
        </div>
      )}
      {links.length > 0 && (
        <ul className="stack s sm">
          {links.slice(0, 14).map((e, i) => {
            const other = g.nodes.find((x) => x.id === (e.from === id ? e.to : e.from));
            return (
              <li key={i}>
                <span className="muted">
                  {e.from === id
                    ? EDGE_TEXT[e.kind]
                    : `${KIND_TEXT[other?.kind ?? 'claim'].toLowerCase()}${other?.advisorId ? `, ${sealedName(s, other.advisorId)}` : ''}, ${EDGE_TEXT[e.kind]} this`}
                </span>
                <br />
                {other?.text}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function ArgumentMap({ g }: { g: ArgumentGraph }) {
  const { s } = useView();
  const [sel, setSel] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [box, room] = useWidth(1040);
  const W = Math.max(172, Math.min(290, Math.floor((room - 3 * GAP - 4) / 4)));
  const { at, width, height } = useMemo(() => place(g, W), [g, W]);
  const focus = hover ?? sel;
  const near = useMemo(() => {
    if (!focus) return null;
    const x = new Set([focus]);
    for (const e of g.edges) {
      if (e.from === focus) x.add(e.to);
      if (e.to === focus) x.add(e.from);
    }
    return x;
  }, [focus, g]);
  return (
    <div className="graph-split">
      <div className="graph scroll" ref={box} tabIndex={0} role="region" aria-label="Argument map">
        <div className="graph-heads" style={{ width }} aria-hidden="true">
          {['Evidence', 'Arguments', 'Options', 'Debate and risks'].map((t) => (
            <span key={t} style={{ width: W }}>
              {t}
            </span>
          ))}
        </div>
        <div style={{ position: 'relative', width, height }}>
          <svg width={width} height={height} aria-hidden="true">
            {g.edges.map((e, i) => {
              const a = at.get(e.from);
              const b = at.get(e.to);
              if (!a || !b) return null;
              const on = focus !== null && (e.from === focus || e.to === focus);
              // Long-range citations would cross the whole map, so they appear only when asked for.
              if (
                !on &&
                (e.kind === 'contradicts' || (e.kind === 'cites' && a.node.kind === 'turn'))
              )
                return null;
              const same = a.x === b.x;
              const right = b.x > a.x;
              const x1 = same ? a.x + W : right ? a.x + W : a.x;
              const x2 = same ? b.x + W : right ? b.x : b.x + W;
              const y1 = a.y + a.h / 2;
              const y2 = b.y + b.h / 2;
              const d = same
                ? `M${x1} ${y1}C${x1 + 34} ${y1} ${x2 + 34} ${y2} ${x2} ${y2}`
                : `M${x1} ${y1}C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`;
              return (
                <path
                  key={i}
                  d={d}
                  className="edge"
                  data-kind={e.kind}
                  data-on={on || undefined}
                  data-off={(focus !== null && !on) || undefined}
                />
              );
            })}
          </svg>
          {[...at.values()].map(({ node: n, x, y, h }) => (
            <button
              key={n.id}
              type="button"
              className="gnode"
              data-kind={n.kind}
              data-state={n.state}
              aria-pressed={sel === n.id}
              data-off={(near && !near.has(n.id)) || undefined}
              style={{
                left: x,
                top: y,
                width: W,
                height: h,
                ...(n.kind === 'option'
                  ? { ['--opt' as string]: optionColor(s, n.id.slice(7)) }
                  : {}),
              }}
              onClick={() => setSel(sel === n.id ? null : n.id)}
              onPointerEnter={() => setHover(n.id)}
              onPointerLeave={() => setHover(null)}
            >
              {n.kind === 'option' ? (
                <OptionMark s={s} id={n.id.slice(7)} />
              ) : (
                <>
                  <small>
                    {n.kind === 'evidence'
                      ? n.id
                      : n.advisorId
                        ? sealedName(s, n.advisorId)
                        : KIND_TEXT[n.kind]}
                    {n.state && n.state !== 'standing' ? `, ${n.state}` : ''}
                  </small>
                  <span>{n.text}</span>
                </>
              )}
            </button>
          ))}
        </div>
      </div>
      <aside className="graph-side">
        {sel ? (
          <Detail g={g} id={sel} />
        ) : (
          <p className="muted">
            Select anything on the map to read it in full and see what it connects to.
          </p>
        )}
      </aside>
    </div>
  );
}

function Outline({ g }: { g: ArgumentGraph }) {
  const { s } = useView();
  const text = (id: string) => g.nodes.find((n) => n.id === id);
  const cites = (id: string) =>
    g.edges.filter((e) => e.from === id && e.kind === 'cites').map((e) => e.to);
  const claims = (option: string, kind: 'supports' | 'opposes' | 'threatens') =>
    g.edges
      .filter((e) => e.to === option && e.kind === kind)
      .map((e) => text(e.from))
      .filter((n): n is GraphNode => Boolean(n));
  const list = (ns: GraphNode[], none: string) =>
    ns.length ? (
      <ul className="stack s">
        {ns.map((n) => (
          <li key={n.id}>
            {n.text}
            <Cites ids={cites(n.id)} />
            {n.advisorId && <span className="muted sm"> {sealedName(s, n.advisorId)}</span>}
          </li>
        ))}
      </ul>
    ) : (
      <p className="muted">{none}</p>
    );
  return (
    <div className="stack l">
      {g.nodes
        .filter((n) => n.kind === 'option')
        .map((o) => {
          const risks = claims(o.id, 'threatens');
          return (
            <section key={o.id} className="stack">
              <div className="section-head">
                <h2>
                  <OptionMark s={s} id={o.id.slice(7)} />
                </h2>
              </div>
              <div className="grid2 loose">
                <div>
                  <h3 className="side-h good">For</h3>
                  {list(claims(o.id, 'supports'), 'No argument for this option.')}
                </div>
                <div>
                  <h3 className="side-h bad">Against</h3>
                  {list(claims(o.id, 'opposes'), 'No argument against this option.')}
                </div>
              </div>
              {risks.length > 0 && (
                <div>
                  <h3 className="side-h">How it could fail</h3>
                  {list(risks, '')}
                </div>
              )}
            </section>
          );
        })}
      {s.issues && s.issues.length > 0 && (
        <section className="stack">
          <div className="section-head">
            <h2>Disagreements</h2>
          </div>
          {s.issues.map((i) => (
            <div key={i.id} className="stack s">
              <h3>{i.question}</h3>
              <p className="row tight">
                <Tag mood={i.status === 'resolved' ? 'good' : 'warn'}>
                  {i.status === 'pending' ? 'not debated' : i.status}
                </Tag>
                <span className="muted sm">{i.conclusion}</span>
              </p>
              <ul className="stack s">
                {g.nodes
                  .filter((n) => n.kind === 'turn' && n.id.startsWith(`${i.id}.`))
                  .map((n) => (
                    <li key={n.id}>
                      <b>{sealedName(s, n.advisorId)}</b> {n.text}
                      <Cites ids={cites(n.id)} />
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

export default function Arguments() {
  const { s } = useView();
  const graph = useMemo(() => buildArgumentGraph(s), [s]);
  const small = useMedia('(max-width: 900px)');
  const [mode, setMode] = useStored('arguments', 'map');
  const lead = s.verdict?.optionId ?? s.scoreboard?.leader ?? '';
  const [option, setOption] = useState<string | null>(null);
  const focus = option ?? lead;
  const g = useMemo(() => focusOn(graph, focus), [graph, focus]);
  if (!graph.nodes.some((n) => n.kind === 'claim'))
    return (
      <div className="page">
        <Empty title="No arguments yet">
          Arguments appear as each advisor finishes their first answer.
        </Empty>
      </div>
    );
  const view = small ? 'list' : mode;
  return (
    <div className={view === 'map' ? 'page wide' : 'page'}>
      <div className="graph-bar">
        {!small && (
          <Tabs
            label="View"
            value={mode}
            onChange={setMode}
            tabs={
              [
                ['map', 'Map'],
                ['list', 'List'],
              ] as const
            }
          />
        )}
        <SelectField
          label={<span className="sr">Show arguments about</span>}
          value={focus}
          onChange={setOption}
          options={[
            ['', 'All options'],
            ...(s.intake?.options ?? []).map((o) => [o.id, o.label] as const),
          ]}
        />
        <span className="muted sm num">
          {plural(g.nodes.filter((n) => n.kind === 'claim').length, 'argument')},{' '}
          {plural(g.nodes.filter((n) => n.kind === 'evidence').length, 'source')}
        </span>
        {view === 'map' && (
          <span className="legend">
            <Swatch color="var(--good)">supports</Swatch>
            <Swatch color="var(--bad)" dashed>
              opposes or threatens
            </Swatch>
            <Swatch color="var(--line-2)">cites</Swatch>
          </span>
        )}
        {focus !== lead && lead && (
          <Button small look="quiet" onClick={() => setOption(null)}>
            Back to the leading option
          </Button>
        )}
      </div>
      {view === 'map' ? <ArgumentMap g={g} /> : <Outline g={g} />}
    </div>
  );
}
