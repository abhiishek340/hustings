import { PHASE_LABELS } from './events.ts';
import { BRAND } from './brand.ts';
import { evidenceStrength } from './scoring.ts';
import {
  advisorName,
  analyses,
  debateTurns,
  optionLabel,
  outputOf,
  positions,
  usageTotals,
  type SessionState,
} from './state.ts';
import type { PlanAction } from './schema.ts';

/** Reports are pure functions of session state, so exports are reproducible. */

export const VERDICT_LABELS = {
  recommend: 'Recommendation',
  'experiment-first': 'Run an experiment first',
  'no-clear-winner': 'No clear winner',
  'insufficient-evidence': 'Not enough evidence to decide',
} as const;
export const LABEL_TEXT: Record<string, string> = {
  'verified-fact': 'Verified fact',
  'user-provided': 'You told us',
  inference: 'Inference',
  estimate: 'Estimate',
  assumption: 'Assumption',
  opinion: 'Opinion',
  unverified: 'Unverified',
};
export const VERIFICATION_TEXT: Record<string, string> = {
  'quote-matched': 'Quote found in the retrieved source',
  'user-attested': 'Provided by you, taken as given',
  reported: 'Reported by a researcher; source text not checked here',
  mismatch: 'Quote NOT found in the source',
  unavailable: 'Source could not be retrieved',
};
export const OUTCOME_TEXT: Record<string, string> = {
  'clear-leader': 'Clear leader',
  'narrow-leader': 'Narrow leader',
  'no-clear-winner': 'No clear winner',
  'insufficient-evidence': 'Insufficient evidence',
};

const n1 = (x: number | null) => (x === null ? 'n/a' : x.toFixed(1));
const cite = (ids: readonly string[]) =>
  ids.length ? ` ${ids.map((i) => `[${i}]`).join('')}` : '';
export const addDays = (iso: string, days: number): string =>
  new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10);
export const PLAN_WINDOWS = [
  ['day7', 'First 7 days'],
  ['day30', 'By day 30'],
  ['day60', 'By day 60'],
  ['day90', 'By day 90'],
] as const;

type Block =
  | { t: 'h'; level: 2 | 3; text: string; id?: string }
  | { t: 'p'; text: string }
  | { t: 'quote'; text: string }
  | { t: 'list'; items: string[] }
  | { t: 'table'; head: string[]; rows: string[][]; kind?: 'evidence' | 'plan' }
  | {
      t: 'bars';
      rows: { label: string; value: number; lo: number | null; hi: number | null; note: string }[];
    };

export interface Report {
  title: string;
  statement: string;
  kind: string;
  headline: string;
  confidence: string;
  createdAt: string;
  isExample: boolean;
  facts: [string, string][];
  blocks: Block[];
}

export function buildReport(s: SessionState): Report {
  const v = s.verdict;
  const b: Block[] = [];
  const h = (text: string, level: 2 | 3 = 2) => b.push({ t: 'h', level, text });
  const p = (text: string) => text.trim() && b.push({ t: 'p', text });
  const list = (items: string[], title?: string) => {
    if (!items.length) return;
    if (title) h(title, 3);
    b.push({ t: 'list', items });
  };
  const table = (head: string[], rows: string[][], kind?: 'evidence' | 'plan') =>
    rows.length && b.push({ t: 'table', head, rows, kind });
  const ev = evidenceStrength(s.evidence);
  const board = s.scoreboard;
  const red = outputOf(s, 'red-team', 'red-team');
  const usage = usageTotals(s);

  if (!v) p(`This session has no verdict yet. Current stage: ${PHASE_LABELS[s.phase]}.`);
  else {
    h('Summary');
    p(v.executiveSummary);
    h('Why');
    b.push({
      t: 'list',
      items: v.reasons.map((r) => `${r.text}${cite(r.evidenceIds)} (${LABEL_TEXT[r.label]})`),
    });
    h('Strongest counterargument');
    b.push({ t: 'quote', text: v.strongestCounterargument.text });
    p(`Response: ${v.strongestCounterargument.response}`);
    if (v.experiment) {
      h('Experiment before committing');
      table(
        ['', ''],
        [
          ['What', v.experiment.description],
          ['Cost', v.experiment.cost],
          ['Duration', v.experiment.duration],
          ['Go ahead if', v.experiment.passIf],
          ['Stop if', v.experiment.failIf],
        ],
      );
    }
  }

  if (s.intake) {
    h('The decision');
    p(s.intake.statement);
    p(s.intake.situation);
    table(
      ['Option', 'Description', v ? 'Why not, or why' : ''].filter(Boolean),
      s.intake.options.map((o) => [
        o.label,
        o.description || '-',
        ...(v
          ? [
              o.id === v.optionId
                ? 'Recommended'
                : (v.otherOptions.find((x) => x.optionId === o.id)?.why ?? '-'),
            ]
          : []),
      ]),
    );
    list(
      s.intake.constraints.map((c) => `${c.text} (${c.hard ? 'hard constraint' : 'preference'})`),
      'Constraints',
    );
    list(
      s.intake.clarifyingQuestions.map((q) =>
        q.answer
          ? `${q.question} ${q.answer}`
          : `${q.question} Not answered; assumed: ${q.fallbackAssumption}`,
      ),
      'Clarifications',
    );
  }

  if (board) {
    h('How the options compare');
    p(
      `${OUTCOME_TEXT[board.outcome]}. ${board.outcomeReasons.join(' ')} Scores are council preferences on a 0-10 scale, not probabilities of success.`,
    );
    b.push({
      t: 'bars',
      rows: board.options.map((o) => ({
        label: optionLabel(s, o.optionId),
        value: o.mean ?? 0,
        lo: o.min,
        hi: o.max,
        note: o.eligible
          ? `${n1(o.mean)}, ${o.votes} vote${o.votes === 1 ? '' : 's'}`
          : `Excluded: ${o.violations[0]?.reason ?? 'breaks a hard constraint'}`,
      })),
    });
    table(
      ['Option', 'Mean', 'Median', 'Range', 'Std dev', 'Votes', 'Scored'],
      board.options.map((o) => [
        optionLabel(s, o.optionId),
        n1(o.mean),
        n1(o.median),
        o.min === null ? 'n/a' : `${n1(o.min)} to ${n1(o.max)}`,
        n1(o.stdev),
        String(o.votes),
        `${Math.round(o.coverage * 100)}%`,
      ]),
    );
    const flips = board.sensitivity.perCriterion.filter((c) => c.flipShare !== null);
    list(
      flips.map(
        (c) =>
          `${s.council?.criteria.find((x) => x.id === c.criterionId)?.label ?? c.criterionId}: the leader changes if its weight moves from ${Math.round(c.currentShare * 100)}% to ${Math.round((c.flipShare ?? 0) * 100)}%.`,
      ),
      'What would change the ranking',
    );
    h('How advisors voted', 3);
    table(
      ['Advisor', 'First view', 'Final view', 'What changed'],
      positions(s).map((x) => [
        advisorName(s, x.advisorId),
        optionLabel(s, x.initial),
        optionLabel(s, x.current),
        x.changed ? (x.changeReason ?? 'No reason given') : 'No change',
      ]),
    );
  }

  const rows = analyses(s);
  if (rows.length) {
    h('What each advisor argued');
    p(
      'Advisors are simulated perspectives. Profiles inspired by real people draw on published work and imply no involvement or endorsement.',
    );
    for (const a of rows) {
      h(`${advisorName(s, a.advisorId)}: ${a.output.headline}`, 3);
      p(a.output.summary);
      p(`Would change their mind: ${a.output.wouldChangeMyMind.join(' ')}`);
    }
  }
  if (s.issues?.length) {
    h('Where they disagreed');
    for (const i of s.issues) {
      h(`${i.question} (${i.status === 'pending' ? 'not debated' : i.status})`, 3);
      p(i.whyItMatters);
      b.push({
        t: 'list',
        items: [
          ...i.sides.map(
            (x) => `${x.advisorIds.map((id) => advisorName(s, id)).join(', ')}: ${x.position}`,
          ),
          ...debateTurns(s, i.id).map(
            (t) =>
              `Round ${t.round}, ${advisorName(s, t.advisorId)} (${t.output.move.replaceAll('-', ' ')}): ${t.output.statement}${cite(t.output.evidenceIds)}`,
          ),
        ],
      });
      if (i.conclusion) p(`How it ended: ${i.conclusion}`);
    }
  }
  if (v) {
    list(
      v.minorityOpinions.map((m) => `${advisorName(s, m.advisorId)}: ${m.view}`),
      'Minority opinions',
    );
    h('Risks and failure scenarios');
    table(
      ['Risk', 'Likelihood', 'Impact', 'Early warning', 'Mitigation'],
      v.risks.map((r) => [r.risk, r.likelihood, r.impact, r.earlyWarning, r.mitigation]),
    );
    if (red) {
      list(
        red.failureScenarios.map((f) => `${f.title}: ${f.story}`),
        'How this could fail',
      );
      table(
        ['Stress test', 'Finding'],
        [
          ['If costs double', red.ifCostsDouble],
          ['If revenue falls', red.ifRevenueFalls],
          ['Worst credible outcome', red.worstCredibleOutcome],
          ['Can it be reversed?', red.canBeReversed],
          ['Opportunity cost', red.opportunityCost],
        ],
      );
      list(red.unresolvedConcerns, 'Unresolved concerns');
    }
    list(
      v.assumptions.map((a) => `${a.text} (fragility: ${a.fragility}). Test: ${a.test}`),
      'Key assumptions',
    );
    list(v.missingInformation, 'Missing information');
    if (v.financialImplications) {
      h('Financial implications', 3);
      p(v.financialImplications);
    }
    list(v.reversalConditions, 'Reverse the decision if');
    list(v.stopConditions, 'Stop immediately if');

    h('Action plan');
    const act = (a: PlanAction) => [
      a.action,
      a.owner,
      a.priority,
      a.effort,
      a.doneWhen,
      a.dueDay === null
        ? (a.dependsOn ?? '-')
        : `${addDays(s.createdAt, a.dueDay)}${a.dependsOn ? `; after ${a.dependsOn}` : ''}`,
    ];
    for (const [key, label] of PLAN_WINDOWS)
      if (v.plan[key].length) {
        h(label, 3);
        table(
          ['Action', 'Owner', 'Priority', 'Effort', 'Done when', 'Due / depends on'],
          v.plan[key].map(act),
          'plan',
        );
      }
    h('Success metrics and review', 3);
    table(
      ['Metric', 'Baseline', 'Target', 'Check on'],
      v.successMetrics.map((m) => [
        m.metric,
        m.baseline,
        m.target,
        addDays(s.createdAt, m.checkDay),
      ]),
    );
    p(`Review this decision on ${addDays(s.createdAt, v.reviewInDays)}.`);
  }
  h('Evidence');
  p(`Evidence strength: ${ev.level}. ${ev.reason}`);
  table(
    ['ID', 'Claim', 'Type', 'Source', 'Check'],
    s.evidence.map((e) => [
      e.id,
      `${e.claim}${e.limitations ? ` Limitation: ${e.limitations}` : ''}`,
      LABEL_TEXT[e.label] ?? e.label,
      `${e.sourceTitle}${e.source.kind === 'url' ? ` (${e.source.ref})` : ''}${e.published ? `, ${e.published}` : ''}. Retrieved ${e.retrieved.slice(0, 10)}`,
      VERIFICATION_TEXT[e.verification] ?? e.verification,
    ]),
    'evidence',
  );
  if (v)
    p(
      `Confidence: ${v.confidence}. ${v.confidenceWhy}${s.ceilingReasons.length ? ` Limits applied by the record: ${s.ceilingReasons.join(' ')}` : ''}`,
    );
  list(
    s.warnings.map((w) => w.text),
    'Process notes',
  );
  if (s.memory.length)
    list(
      s.memory.map((m) => `${m.title} (${m.why})`),
      'Workspace memory used',
    );

  h('Usage', 3);
  p(
    s.isExample
      ? 'This is a recorded example. Nothing was sent to a model to show it.'
      : `${usage.requests} model requests, ${usage.retries} retries. ${usage.inputTokens === null ? 'Token counts were not reported by the executor.' : `${usage.inputTokens} input and ${usage.outputTokens ?? 0} output tokens.`} ${usage.reportedCostUsd !== null ? `Reported cost $${usage.reportedCostUsd.toFixed(4)}.` : usage.estimatedCostUsd !== null ? `Estimated cost $${usage.estimatedCostUsd.toFixed(4)}, from prices you entered.` : 'Cost not available.'}`,
  );

  return {
    title: s.title,
    statement: s.intake?.statement ?? s.question,
    kind: v ? VERDICT_LABELS[v.kind] : PHASE_LABELS[s.phase],
    headline: v?.headline ?? 'No verdict yet',
    confidence: v?.confidence ?? 'n/a',
    createdAt: s.createdAt,
    isExample: s.isExample,
    facts: [
      ['Recommended option', v ? (v.optionId ? optionLabel(s, v.optionId) : 'None') : 'Pending'],
      ['Recommendation confidence', v?.confidence ?? 'n/a'],
      ['Evidence strength', ev.level],
      ['Council agreement', board?.consensus.level ?? 'n/a'],
      ['Council', s.council?.name ?? 'n/a'],
      ['Review on', v ? addDays(s.createdAt, v.reviewInDays) : 'n/a'],
    ],
    blocks: b,
  };
}

const EXAMPLE_NOTE =
  'Recorded example. The company, people and figures are fictional, and the advisor responses were written in advance, not generated live.';

export function renderMarkdown(s: SessionState): string {
  const r = buildReport(s);
  const cell = (x: string) => x.replaceAll('|', '\\|').replaceAll('\n', ' ');
  const out = [`# ${r.title}`, '', `**${r.kind}: ${r.headline}**`, ''];
  if (r.isExample) out.push(`> ${EXAMPLE_NOTE}`, '');
  out.push(...r.facts.map(([k, x]) => `- ${k}: ${x}`), '');
  for (const b of r.blocks) {
    if (b.t === 'h') out.push(`${'#'.repeat(b.level)} ${b.text}`, '');
    else if (b.t === 'p') out.push(b.text, '');
    else if (b.t === 'quote') out.push(`> ${b.text.replaceAll('\n', '\n> ')}`, '');
    else if (b.t === 'list') out.push(...b.items.map((i) => `- ${i.replaceAll('\n', ' ')}`), '');
    else if (b.t === 'table')
      out.push(
        `| ${b.head.map(cell).join(' | ')} |`,
        `|${b.head.map(() => ' --- |').join('')}`,
        ...b.rows.map((x) => `| ${x.map(cell).join(' | ')} |`),
        '',
      );
    else out.push(...b.rows.map((x) => `- ${x.label}: ${x.note}`), '');
  }
  out.push(
    '---',
    '',
    `${r.createdAt.slice(0, 10)}. Made with ${BRAND.name}. Decision support, not professional advice.`,
    '',
  );
  return out.join('\n');
}

export const escapeHtml = (x: string): string =>
  x.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string,
  );

export function renderHtml(s: SessionState): string {
  const r = buildReport(s);
  const x = escapeHtml;
  const known = new Set(s.evidence.map((e) => e.id));
  const linked = (t: string) =>
    x(t).replace(/\[(E\d{1,3})\]/g, (m, id: string) =>
      known.has(id) ? `<a class="c" href="#${id}">${id}</a>` : m,
    );
  const body = r.blocks
    .map((b) => {
      switch (b.t) {
        case 'h':
          return `<h${b.level}>${x(b.text)}</h${b.level}>`;
        case 'p':
          return `<p>${linked(b.text)}</p>`;
        case 'quote':
          return `<blockquote>${linked(b.text)}</blockquote>`;
        case 'list':
          return `<ul>${b.items.map((i) => `<li>${linked(i)}</li>`).join('')}</ul>`;
        case 'table': {
          const head = b.head.some(Boolean)
            ? `<thead><tr>${b.head.map((c) => `<th scope="col">${x(c)}</th>`).join('')}</tr></thead>`
            : '';
          return `<div class="tw${b.rows.length <= 8 ? ' short' : ''}"><table class="${b.kind ?? 'plain'}">${head}<tbody>${b.rows.map((row) => `<tr${b.kind === 'evidence' ? ` id="${x(row[0] ?? '')}"` : ''}>${row.map((c) => `<td>${linked(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
        }
        case 'bars':
          return `<div class="bars" role="img" aria-label="${x(b.rows.map((q) => `${q.label}: ${q.note}`).join('; '))}">${b.rows.map((q) => `<div class="bl">${x(q.label)}</div><svg viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="6" class="trk"/><rect width="${(q.value * 10).toFixed(1)}" height="6" class="fil"/>${q.lo !== null && q.hi !== null ? `<rect x="${(q.lo * 10).toFixed(1)}" y="2.4" width="${Math.max(0.4, (q.hi - q.lo) * 10).toFixed(1)}" height="1.2" class="rng"/>` : ''}</svg><div class="bn">${x(q.note)}</div>`).join('')}<p class="cap">Bar: mean score out of 10. Dark line: lowest to highest advisor.</p></div>`;
      }
    })
    .join('\n');
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
<title>${x(r.title)}</title><style>
:root{--ink:#1d1f24;--mut:#5c6068;--line:#d9d5cb;--paper:#fffdf8;--acc:#8f4a1c;--fil:#c98a5b}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.6 Charter,"Iowan Old Style",Georgia,serif}
main{max-width:820px;margin:0 auto;padding:48px 24px 72px}
.cover{border-bottom:3px solid var(--ink);padding-bottom:28px;margin-bottom:28px}.k{color:var(--acc);font-weight:600;margin:0 0 8px}
h1{font-size:38px;line-height:1.15;margin:0 0 12px;font-weight:600;text-wrap:balance}.st{color:var(--mut);margin:0}
.ex{border:1px solid var(--acc);padding:10px 14px;margin:0 0 24px;color:var(--acc)}
dl{display:grid;grid-template-columns:repeat(3,1fr);gap:16px 24px;margin:28px 0 0}dt{font-size:13px;color:var(--mut)}dd{margin:0;font-weight:600}dd::first-letter{text-transform:uppercase}
h2{font-size:25px;line-height:1.25;margin:44px 0 12px;font-weight:600}h3{font-size:18px;margin:26px 0 8px;font-weight:600}h2,h3{break-after:avoid}
p{margin:0 0 12px}ul{padding-left:20px;margin:0 0 16px}li{margin-bottom:8px;break-inside:avoid}blockquote{margin:0 0 14px;padding:4px 0 4px 20px;border-left:2px solid var(--acc);font-size:18px}
.tw{overflow-x:auto;margin:0 0 18px}table{border-collapse:collapse;width:100%;font-size:14px;line-height:1.45}th,td{text-align:left;vertical-align:top;padding:8px 12px 8px 0;border-bottom:1px solid var(--line);overflow-wrap:break-word}th{color:var(--mut);font-weight:600}tr{break-inside:avoid}thead{display:table-header-group}
table.plan td:first-child{min-width:180px}a{color:var(--acc)}a.c{font-size:12px;text-decoration:none;border:1px solid var(--line);border-radius:3px;padding:0 4px;margin-left:3px}tr:target{background:#f6e7d8}
.bars{display:grid;grid-template-columns:minmax(120px,1.2fr) 2fr minmax(110px,1fr);gap:10px 14px;align-items:center;margin:8px 0 18px;break-inside:avoid;font-size:14px}.bars svg{width:100%;height:16px}.trk{fill:#ece8de}.fil{fill:var(--fil)}.rng{fill:var(--ink)}.cap{grid-column:1/-1;color:var(--mut);font-size:13px;margin:0}
footer{margin-top:48px;border-top:1px solid var(--line);padding-top:12px;color:var(--mut);font-size:13px}
@media(max-width:600px){h1{font-size:29px}dl{grid-template-columns:1fr 1fr}.bars{grid-template-columns:1fr}.tw table{min-width:560px}}
@page{size:A4;margin:18mm 16mm 20mm;@bottom-right{content:counter(page) ' / ' counter(pages);font:8pt Georgia,serif;color:#6b6b72}}@media print{body{font-size:10.5pt;background:#fff}main{padding:0;max-width:none}h2{margin-top:30px}.tw{overflow:visible}.tw.short,blockquote{break-inside:avoid}p{orphans:3;widows:3}table{font-size:9pt;table-layout:auto}a{text-decoration:none}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body><main>
<header class="cover"><p class="k">${x(r.kind)}</p><h1>${x(r.headline)}</h1><p class="st">${x(r.statement)}</p>
<dl>${r.facts.map(([k, val]) => `<div><dt>${x(k)}</dt><dd>${x(val)}</dd></div>`).join('')}</dl></header>
${r.isExample ? `<p class="ex">${EXAMPLE_NOTE}</p>` : ''}
${body}
<footer>${r.createdAt.slice(0, 10)}. Made with ${BRAND.name}. Decision support, not legal, financial or professional advice.</footer>
</main></body></html>`;
}

export const exportFileName = (s: SessionState, ext: string): string =>
  `${s.createdAt.slice(0, 10)}-${
    s.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'decision'
  }.${ext}`;
