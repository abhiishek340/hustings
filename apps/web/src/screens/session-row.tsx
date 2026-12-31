import { isTerminal, PHASE_LABELS, VERDICT_LABELS, type SessionSummary } from '@hustings/core';
import { Link } from 'react-router';
import { cap, date } from '../lib/format.ts';

export const stateText = (x: SessionSummary): string =>
  x.verdict
    ? `${VERDICT_LABELS[x.verdict.kind as keyof typeof VERDICT_LABELS] ?? 'Verdict'}, ${x.verdict.confidence} confidence`
    : isTerminal(x.phase) || x.phase === 'PAUSED' || x.phase === 'FAILED'
      ? PHASE_LABELS[x.phase]
      : `${PHASE_LABELS[x.phase]}${x.executor === 'claude-code' ? ', in Claude Code' : ''}`;

export function SessionRow({ x }: { x: SessionSummary }) {
  return (
    <li>
      <Link className="rowlink" to={`/s/${x.id}`}>
        <div>
          <h3>{x.title}</h3>
          {(x.verdict || x.question.trim() !== x.title.trim()) && (
            <p className="muted">{x.verdict?.headline ?? x.question.slice(0, 180)}</p>
          )}
        </div>
        <div className="side">
          <p>{stateText(x)}</p>
          <p>
            {date(x.createdAt)}, {cap(x.depth).toLowerCase()}
            {x.parentId && ', branch'}
          </p>
        </div>
      </Link>
    </li>
  );
}
